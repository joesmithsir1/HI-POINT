import type { Fetcher } from './ai-providers';
import { longDate } from '../shared/dates';
import { EVENT_PAGES, EVENT_RETRY_SECONDS, readEventPage } from './city-events';
import { MENU_HOUR, readMarket, readMenu, readStores, type MenuFeed } from './menu-reads';
import { readLicenses, readRulesPage } from './state-checks';
import {
  MLB_TEAM,
  MLS_BASE,
  MLS_COMPETITION,
  mlbSchedule,
  mlbSeason,
  mlbStandings,
  mlsGames,
  mlsMatchesUrl,
  mlsSeasonName,
  mlsSeasons,
  mlsStandings,
  nhlSchedule,
  nhlSeason,
  nhlStandings,
  NHL_TEAM,
  played,
  readJson,
  ReadFailure,
  westernClubs,
  type MlsSeason,
  type ScheduleRead,
  type StandingsRead,
} from './league-reads';

export const READ_HOUR = 4;
export const RETRY_SECONDS = 50 * 60;
const ROWS_PER_INSERT = 12;
const MLS_PAGES = 10;

const CENTRAL_DAY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });

export function centralDay(now: number): { date: string; hour: number } {
  const parts = new Map(CENTRAL_DAY.formatToParts(new Date(now * 1000)).map((part) => [part.type, part.value]));
  return { date: `${parts.get('year')}-${parts.get('month')}-${parts.get('day')}`, hour: Number(parts.get('hour')) };
}

interface Context {
  db: D1Database;
  fetcher: Fetcher;
  today: string;
  now: number;
}

interface Job {
  name: string;
  team?: string;
  retrySeconds?: number;
  run: (context: Context) => Promise<void>;
}

interface TeamRow {
  id: number;
  league: string;
  season: string;
  seasonKeys: string;
}

async function teamRow(db: D1Database, key: string): Promise<TeamRow> {
  const row = await db.prepare('SELECT id, league, season, season_keys AS seasonKeys FROM teams WHERE key = ?1').bind(key).first<TeamRow>();
  if (row === null) throw new ReadFailure(`no team ${key}`);
  return row;
}

async function keepSchedule(db: D1Database, key: string, read: ScheduleRead, today: string): Promise<void> {
  if (read.games.length === 0) throw new ReadFailure('the schedule had no games');
  const team = await teamRow(db, key);
  const statements = [db.prepare('DELETE FROM team_games WHERE team_id = ?1').bind(team.id)];
  for (let start = 0; start < read.games.length; start += ROWS_PER_INSERT) {
    const part = read.games.slice(start, start + ROWS_PER_INSERT);
    statements.push(
      db
        .prepare(`INSERT INTO team_games (team_id, game_key, on_date, at_time, opponent, home, team_score, opponent_score) VALUES ${part.map(() => '(?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`)
        .bind(...part.flatMap((game) => [team.id, game.key, game.onDate, game.atTime, game.opponent, game.home ? 1 : 0, game.teamScore, game.opponentScore])),
    );
  }
  statements.push(
    db
      .prepare('UPDATE teams SET season = ?2, season_keys = ?3, schedule_basis = ?4 WHERE id = ?1')
      .bind(team.id, read.season, read.seasonKeys.join(','), `Schedule and scores read from the ${team.league}, ${longDate(today)}.`),
  );
  await db.batch(statements);
}

async function keepStandings(db: D1Database, key: string, read: StandingsRead, today: string, title: string, rules: string): Promise<void> {
  if (read.rows.length < 2 || !read.rows.some((row) => row.isTeam)) throw new ReadFailure('the standings did not include the team');
  const team = await teamRow(db, key);
  const current = team.seasonKeys.split(',').includes(read.seasonKey);
  let basis = `${team.league} standings${current ? '' : ` for the finished ${read.seasonName} season`}.${rules === '' ? '' : ` ${rules}`}`;
  if (!current) {
    const first = await db.prepare('SELECT MIN(on_date) AS first FROM team_games WHERE team_id = ?1').bind(team.id).first<{ first: string | null }>();
    if (first?.first != null && first.first > today) basis += ` The ${team.season} opens ${longDate(first.first)}.`;
  }
  const inserts: D1PreparedStatement[] = [];
  for (let start = 0; start < read.rows.length; start += ROWS_PER_INSERT) {
    const part = read.rows.slice(start, start + ROWS_PER_INSERT);
    inserts.push(
      db
        .prepare(`INSERT INTO team_standings (team_id, position, club, is_team, wins, losses, extra, points) VALUES ${part.map(() => '(?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`)
        .bind(...part.flatMap((row, index) => [team.id, start + index + 1, row.club, row.isTeam ? 1 : 0, row.wins, row.losses, row.extra, row.points])),
    );
  }
  await db.batch([
    db.prepare('DELETE FROM team_standings WHERE team_id = ?1').bind(team.id),
    ...inserts,
    db
      .prepare('UPDATE teams SET standings_title = ?2, standings_read_on = ?3, standings_basis = ?4 WHERE id = ?1')
      .bind(team.id, current ? title : `${title}, final ${read.seasonName} standings`, today, basis),
  ]);
}

async function mlsSeasonList(fetcher: Fetcher): Promise<MlsSeason[]> {
  const seasons = mlsSeasons((await readJson(fetcher, `${MLS_BASE}/competitions/${MLS_COMPETITION}/seasons`))!);
  if (seasons.length === 0) throw new ReadFailure('the league listed no seasons');
  return seasons;
}

async function mlsMatches(fetcher: Fetcher, season: MlsSeason, firstPageOnly: boolean): Promise<Record<string, unknown>[]> {
  const matches: Record<string, unknown>[] = [];
  let token = '';
  for (let page = 0; page < MLS_PAGES; page += 1) {
    const body = await readJson(fetcher, mlsMatchesUrl(season, token), token === '');
    if (body === null) return matches;
    matches.push(...(Array.isArray(body.schedule) ? (body.schedule as Record<string, unknown>[]) : []));
    token = typeof body.next_page_token === 'string' ? body.next_page_token : '';
    if (token === '' || firstPageOnly) return matches;
  }
  throw new ReadFailure('the season had more matches than expected');
}

const NHL_RULES = 'A win is 2 points and an overtime or shootout loss is 1.';
const MLS_RULES = 'A win is 3 points and a draw is 1.';

export const JOBS: Job[] = [
  {
    name: 'blues-schedule',
    team: 'blues',
    run: async ({ db, fetcher, today }) => {
      const season = nhlSeason(today);
      await keepSchedule(db, 'blues', nhlSchedule((await readJson(fetcher, `https://api-web.nhle.com/v1/club-schedule-season/${NHL_TEAM}/${season}`))!, season), today);
    },
  },
  {
    name: 'blues-standings',
    team: 'blues',
    run: async ({ db, fetcher, today }) => {
      const season = nhlSeason(today);
      let read = nhlStandings((await readJson(fetcher, 'https://api-web.nhle.com/v1/standings/now'))!, season);
      if (!played(read)) {
        const previous = `${Number(season.slice(0, 4)) - 1}${season.slice(0, 4)}`;
        const seasons = (await readJson(fetcher, 'https://api-web.nhle.com/v1/standings-season'))!;
        const entry = (Array.isArray(seasons.seasons) ? (seasons.seasons as Array<Record<string, unknown>>) : []).find((each) => String(each.id) === previous);
        if (typeof entry?.standingsEnd !== 'string') throw new ReadFailure('the last season has no end date');
        read = nhlStandings((await readJson(fetcher, `https://api-web.nhle.com/v1/standings/${entry.standingsEnd}`))!, previous);
      }
      await keepStandings(db, 'blues', read, today, 'Central Division', NHL_RULES);
    },
  },
  {
    name: 'cardinals-schedule',
    team: 'cardinals',
    run: async ({ db, fetcher, today }) => {
      const year = mlbSeason(today);
      const fields = 'dates,games,gamePk,gameDate,officialDate,status,abstractGameState,startTimeTBD,teams,away,home,team,name,id,score';
      await keepSchedule(db, 'cardinals', mlbSchedule((await readJson(fetcher, `https://statsapi.mlb.com/api/v1/schedule?sportId=1&teamId=${MLB_TEAM}&season=${year}&gameType=R&fields=${fields}`))!, year), today);
    },
  },
  {
    name: 'cardinals-standings',
    team: 'cardinals',
    run: async ({ db, fetcher, today }) => {
      const url = (year: number): string => `https://statsapi.mlb.com/api/v1/standings?leagueId=104&season=${year}&standingsTypes=regularSeason&hydrate=team`;
      const year = mlbSeason(today);
      let read = mlbStandings((await readJson(fetcher, url(year)))!, year);
      if (!played(read)) read = mlbStandings((await readJson(fetcher, url(year - 1)))!, year - 1);
      await keepStandings(db, 'cardinals', read, today, 'National League Central', '');
    },
  },
  {
    name: 'city-sc-schedule',
    team: 'city-sc',
    run: async ({ db, fetcher, today }) => {
      const seasons = await mlsSeasonList(fetcher);
      const used: Array<{ season: MlsSeason; games: ReturnType<typeof mlsGames> }> = [];
      const [newest, older] = seasons;
      const newestGames = mlsGames(await mlsMatches(fetcher, newest!, false));
      if (newestGames.length > 0) used.push({ season: newest!, games: newestGames });
      if (older !== undefined) {
        const ahead = await readJson(fetcher, mlsMatchesUrl(older, '', today), true);
        const stillPlaying = ahead !== null && (mlsGames(Array.isArray(ahead.schedule) ? (ahead.schedule as Record<string, unknown>[]) : []).length > 0 || typeof ahead.next_page_token === 'string');
        if (stillPlaying || used.length === 0) used.push({ season: older, games: mlsGames(await mlsMatches(fetcher, older, false)) });
      }
      const games = used.flatMap((entry) => entry.games).sort((a, b) => a.onDate.localeCompare(b.onDate) || (a.atTime ?? '').localeCompare(b.atTime ?? ''));
      await keepSchedule(db, 'city-sc', { seasonKeys: used.map((entry) => entry.season.id), season: mlsSeasonName(used.map((entry) => entry.season.year)), games }, today);
    },
  },
  {
    name: 'city-sc-standings',
    team: 'city-sc',
    run: async ({ db, fetcher, today }) => {
      const seasons = await mlsSeasonList(fetcher);
      const year = Number(today.slice(0, 4));
      for (const season of seasons.filter((each) => each.year <= year + 1).slice(0, 3)) {
        const body = await readJson(fetcher, `${MLS_BASE}/competitions/${MLS_COMPETITION}/seasons/${season.id}/standings`, true);
        if (body === null) continue;
        const read = mlsStandings(body, season, westernClubs(await mlsMatches(fetcher, season, true)));
        if (!played(read)) continue;
        await keepStandings(db, 'city-sc', read, today, 'Western Conference', MLS_RULES);
        return;
      }
      throw new ReadFailure('no season had standings');
    },
  },
];

export const EVENT_JOBS: Job[] = EVENT_PAGES.map((page) => ({
  name: page.job,
  retrySeconds: EVENT_RETRY_SECONDS,
  run: ({ db, fetcher, today, now }) => readEventPage(db, fetcher, page, today, now),
}));

export const STATE_JOBS: Job[] = [
  { name: 'state-licenses', retrySeconds: EVENT_RETRY_SECONDS, run: ({ db, fetcher, today }) => readLicenses(db, fetcher, today) },
  { name: 'state-rules', retrySeconds: EVENT_RETRY_SECONDS, run: ({ db, fetcher, today }) => readRulesPage(db, fetcher, today) },
];

interface ReadRow {
  job: string;
  lastOkOn: string | null;
  lastTriedAt: number | null;
}

function menuJobs(feed: MenuFeed, keys: string[]): Job[] {
  return [
    ...keys.map((key) => ({ name: `menu-${key}`, run: ({ db, fetcher, today }: Context) => readMenu(db, fetcher, feed, key, today) })),
    { name: 'menu-stores', run: ({ db, fetcher, today }) => readStores(db, fetcher, feed, today) },
    { name: 'menu-market', run: ({ db, fetcher, today }) => readMarket(db, fetcher, feed, today) },
  ];
}

export async function dueJob(db: D1Database, now: number, feed: MenuFeed | null = null): Promise<Job | null> {
  const { date, hour } = centralDay(now);
  if (hour < READ_HOUR) return null;
  const [readRows, storeRows] = await db.batch([
    db.prepare('SELECT job, last_ok_on AS lastOkOn, last_tried_at AS lastTriedAt FROM scheduled_reads'),
    db.prepare('SELECT feed_key AS key FROM stores WHERE feed_key IS NOT NULL ORDER BY is_hi_pointe DESC, miles_from_hi_pointe, id'),
  ]);
  const reads = new Map(((readRows?.results ?? []) as unknown as ReadRow[]).map((row) => [row.job, row]));
  const menus = feed === null || hour < MENU_HOUR ? [] : menuJobs(feed, ((storeRows?.results ?? []) as Array<{ key: string }>).map((row) => row.key));
  const triedToday = (job: Job): number => {
    const at = reads.get(job.name)?.lastTriedAt ?? null;
    return at !== null && centralDay(at).date === date ? at : 0;
  };
  const due = [...JOBS, ...menus, ...EVENT_JOBS, ...STATE_JOBS].filter((job) => reads.get(job.name)?.lastOkOn !== date && now - triedToday(job) >= (job.retrySeconds ?? RETRY_SECONDS));
  return due.sort((a, b) => triedToday(a) - triedToday(b))[0] ?? null;
}

export async function runJob(db: D1Database, job: Job, now: number, fetcher: Fetcher): Promise<boolean> {
  const today = centralDay(now).date;
  await db
    .prepare("INSERT INTO scheduled_reads (job, last_tried_at, last_error) VALUES (?1, ?2, 'did not finish') ON CONFLICT (job) DO UPDATE SET last_tried_at = ?2, last_error = 'did not finish'")
    .bind(job.name, now)
    .run();
  try {
    await job.run({ db, fetcher, today, now });
  } catch (error) {
    const message = error instanceof ReadFailure ? error.message : error instanceof Error ? `failed: ${error.message}` : 'failed';
    await db
      .prepare('INSERT INTO scheduled_reads (job, last_tried_at, last_error) VALUES (?1, ?2, ?3) ON CONFLICT (job) DO UPDATE SET last_tried_at = ?2, last_error = ?3')
      .bind(job.name, now, message.slice(0, 300))
      .run();
    return false;
  }
  await db
    .prepare("INSERT INTO scheduled_reads (job, last_ok_on, last_ok_at, last_tried_at, last_error) VALUES (?1, ?2, ?3, ?3, '') ON CONFLICT (job) DO UPDATE SET last_ok_on = ?2, last_ok_at = ?3, last_tried_at = ?3, last_error = ''")
    .bind(job.name, today, now)
    .run();
  return true;
}
