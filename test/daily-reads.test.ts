import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Team } from '../src/shared/api';
import { longDate } from '../src/shared/dates';
import { centralDay, dueJob, EVENT_JOBS, JOBS, READ_HOUR, RETRY_SECONDS, runJob, STATE_JOBS } from '../src/worker/daily-reads';
import { central, mlbSchedule, mlbSeason, mlbStandings, mlsGames, mlsSeasonName, mlsSeasons, mlsStandings, nhlSchedule, nhlSeason, nhlStandings, played, westernClubs } from '../src/worker/league-reads';
import { runScheduled } from '../src/worker/scheduled';
import { openLocalDatabase, type LocalDatabase } from './support/local-database';
import { readTeams } from '../src/worker/teams';

const fixture = (name: string): Record<string, unknown> => JSON.parse(readFileSync(join(ROOT, 'test/fixtures/leagues', `${name}.json`), 'utf8')) as Record<string, unknown>;

const DEC_22_6AM = Date.parse('2026-12-22T12:00:00Z') / 1000;
const OFF_NEWS = DEC_22_6AM + 600;

function leagues(overrides: Record<string, () => Response> = {}): { calls: string[]; fetch: (url: string, init: RequestInit) => Promise<Response> } {
  const calls: string[] = [];
  const send = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  return {
    calls,
    fetch: async (url) => {
      calls.push(url);
      for (const [part, reply] of Object.entries(overrides)) if (url.includes(part)) return reply();
      if (url.includes('club-schedule-season/STL/20262027')) return send(fixture('nhl-schedule'));
      if (url.endsWith('/v1/standings/now')) return send(fixture('nhl-standings'));
      if (url.includes('statsapi.mlb.com/api/v1/schedule') && url.includes('season=2027')) return send(fixture('mlb-schedule'));
      if (url.includes('statsapi.mlb.com/api/v1/standings') && url.includes('season=2027')) return send({ records: [] });
      if (url.includes('statsapi.mlb.com/api/v1/standings') && url.includes('season=2026')) return send(fixture('mlb-standings'));
      if (url.endsWith('/competitions/MLS-COM-000001/seasons')) return send(fixture('mls-seasons'));
      if (url.includes('/seasons/MLS-SEA-0002KB/standings')) return send({ error_code: 'MLS-002-ERR' }, 404);
      if (url.includes('/seasons/MLS-SEA-0001KA/standings')) return send(fixture('mls-standings-2026'));
      if (url.includes('/matches/seasons/MLS-SEA-0002KB')) return send(fixture(url.includes('page_token=page-3') ? 'mls-2027-page3' : url.includes('page_token=page-2') ? 'mls-2027-page2' : 'mls-2027-page1'));
      if (url.includes('/matches/seasons/MLS-SEA-0001KA') && url.includes('match_date%5Bgte%5D=2026-12-22')) return send({ error_code: 'MLS-002-ERR', message: 'Requested resource does not exist' }, 404);
      if (url.includes('/matches/seasons/MLS-SEA-0001KA')) return send(url.includes('page_token=') ? { schedule: [] } : fixture('mls-2026-page1'));
      return send({ message: 'not found' }, 404);
    },
  };
}

describe('reading the leagues', () => {
  it('turns league times into Central dates and times, across daylight saving', () => {
    expect(central('2026-10-03T01:00:00Z')).toEqual({ date: '2026-10-02', time: '20:00' });
    expect(central('2027-01-15T01:00:00Z')).toEqual({ date: '2027-01-14', time: '19:00' });
    expect(central('not a time')).toBeNull();
    expect(centralDay(DEC_22_6AM)).toEqual({ date: '2026-12-22', hour: 6 });
    expect(longDate('2027-03-25')).toBe('March 25, 2027');
  });

  it('picks the season a date belongs to', () => {
    expect(['2026-12-21', '2027-03-01', '2027-06-30', '2027-07-01'].map(nhlSeason)).toEqual(['20262027', '20262027', '20262027', '20272028']);
    expect(['2026-10-31', '2026-11-01', '2027-05-01'].map(mlbSeason)).toEqual([2026, 2027, 2027]);
  });

  it('reads the Blues schedule, scores and Central Division', () => {
    const read = nhlSchedule(fixture('nhl-schedule'), '20262027');
    expect(read).toMatchObject({ seasonKeys: ['20262027'], season: '2026 to 2027 regular season' });
    expect(read.games).toHaveLength(84);
    expect(read.games[0]).toEqual({ key: 'nhl-2026-10-03T01:00:00Z', onDate: '2026-10-02', atTime: '20:00', opponent: 'Dallas Stars', home: false, teamScore: 4, opponentScore: 0 });
    expect(read.games.filter((game) => game.teamScore !== null).length).toBeGreaterThanOrEqual(37);
    expect(read.games.at(-1)!.teamScore).toBeNull();
    const standings = nhlStandings(fixture('nhl-standings'), '20262027');
    expect(standings.rows.map((row) => row.club)).toEqual(['Minnesota Wild', 'Colorado Avalanche', 'Nashville Predators', 'Utah Mammoth', 'Dallas Stars', 'St. Louis Blues', 'Winnipeg Jets', 'Chicago Blackhawks']);
    expect(standings.rows[5]).toEqual({ club: 'St. Louis Blues', isTeam: true, wins: 20, losses: 14, extra: 4, points: 44 });
    expect(played(standings)).toBe(true);
  });

  it('reads the Cardinals schedule with announced times, and the National League Central', () => {
    const read = mlbSchedule(fixture('mlb-schedule'), 2027);
    expect(read.games).toHaveLength(162);
    expect(read.games[0]).toEqual({ key: 'mlb-853965', onDate: '2027-03-25', atTime: '15:10', opponent: 'Cincinnati Reds', home: false, teamScore: null, opponentScore: null });
    expect(read.games.filter((game) => game.atTime === null)).toHaveLength(21);
    expect(new Set(read.games.map((game) => game.key)).size).toBe(162);
    const standings = mlbStandings(fixture('mlb-standings'), 2026);
    expect(standings.rows.map((row) => [row.club, row.wins, row.losses, row.isTeam])).toEqual([
      ['Milwaukee Brewers', 103, 59, false],
      ['Chicago Cubs', 89, 73, false],
      ['Pittsburgh Pirates', 82, 80, false],
      ['St. Louis Cardinals', 77, 85, true],
      ['Cincinnati Reds', 75, 87, false],
    ]);
    expect(played(mlbStandings({ records: [] }, 2027))).toBe(false);
  });

  it('gives a hockey score only once the game is over, reads only league matches for soccer, and orders the division', () => {
    const live = { gameType: 2, startTimeUTC: '2027-01-02T01:00:00Z', gameState: 'LIVE', homeTeam: { abbrev: 'STL', placeName: { default: 'St. Louis' }, commonName: { default: 'Blues' }, score: 1 }, awayTeam: { abbrev: 'CHI', placeName: { default: 'Chicago' }, commonName: { default: 'Blackhawks' }, score: 0 } };
    expect(nhlSchedule({ games: [live] }, '20262027').games[0]).toMatchObject({ home: true, opponent: 'Chicago Blackhawks', teamScore: null, opponentScore: null });
    expect(nhlSchedule({ games: [{ ...live, gameState: 'FINAL' }] }, '20262027').games[0]).toMatchObject({ teamScore: 1, opponentScore: 0 });
    const cup = { competition_id: 'MLS-COM-000002', home_team_id: 'MLS-CLU-00001L', away_team_id: 'X', home_team_name: 'St. Louis CITY SC', away_team_name: 'Cup side', planned_kickoff_time: '2026-10-30T00:00:00Z', match_status: 'finalWhistle', home_team_goals: 1, away_team_goals: 0, match_id: 'cup' };
    expect(mlsGames([cup])).toEqual([]);
    const shuffled = { standings: [...(fixture('nhl-standings').standings as unknown[])].reverse() };
    expect(nhlStandings(shuffled, '20262027').rows[0]!.club).toBe('Minnesota Wild');
  });

  it('keeps both games of a doubleheader, and the score only once a game is final', () => {
    const game = (pk: number, state: string, at: string) => ({ gamePk: pk, gameDate: at, officialDate: '2027-06-01', status: { abstractGameState: state, startTimeTBD: false }, teams: { away: { team: { id: 112, name: 'Chicago Cubs' }, score: 2 }, home: { team: { id: 138, name: 'St. Louis Cardinals' }, score: 5 } } });
    const read = mlbSchedule({ dates: [{ games: [game(1, 'Final', '2027-06-01T17:15:00Z'), game(2, 'Live', '2027-06-01T23:15:00Z')] }] }, 2027);
    expect(read.games.map((entry) => [entry.key, entry.atTime, entry.home, entry.teamScore, entry.opponentScore])).toEqual([
      ['mlb-1', '12:15', true, 5, 2],
      ['mlb-2', '18:15', true, null, null],
    ]);
  });

  it('reads St. Louis CITY SC matches and the Western Conference', () => {
    expect(mlsSeasons(fixture('mls-seasons')).map((season) => season.year)).toEqual([2027, 2026, 2025, 2024]);
    const matches = ['mls-2027-page1', 'mls-2027-page2', 'mls-2027-page3'].flatMap((name) => fixture(name).schedule as Array<Record<string, unknown>>);
    const games = mlsGames(matches);
    expect(games).toHaveLength(14);
    expect(games[0]).toMatchObject({ onDate: '2027-02-20', atTime: '21:00', opponent: 'LA Galaxy', home: false, teamScore: null });
    expect(games.map((game) => game.onDate)).toEqual([...games.map((game) => game.onDate)].sort());
    expect(mlsSeasonName([2028, 2027])).toBe('2027 and 2028 regular seasons');
    expect(mlsSeasonName([2027])).toBe('2027 regular season');
    const west = westernClubs(fixture('mls-2026-page1').schedule as Array<Record<string, unknown>>);
    expect(west.size).toBe(15);
    const standings = mlsStandings(fixture('mls-standings-2026'), { id: 'MLS-SEA-0001KA', year: 2026 }, west);
    expect(standings.rows).toHaveLength(15);
    expect(standings.rows.slice(0, 3)).toEqual([
      { club: 'Vancouver Whitecaps FC', isTeam: false, wins: 19, losses: 8, extra: 7, points: 64 },
      { club: 'FC Dallas', isTeam: false, wins: 16, losses: 8, extra: 10, points: 58 },
      { club: 'St. Louis CITY SC', isTeam: true, wins: 15, losses: 10, extra: 9, points: 54 },
    ]);
  });
});

describe('the daily reads', () => {
  let database: LocalDatabase;

  beforeAll(async () => {
    database = await openLocalDatabase();
  });

  afterAll(async () => {
    await database.close();
  });

  beforeEach(async () => {
    await database.db.prepare('DELETE FROM scheduled_reads').run();
  });

  const eventsRead = (day: string): Promise<unknown> => database.db.batch([...EVENT_JOBS, ...STATE_JOBS].map((job) => database.db.prepare('INSERT INTO scheduled_reads (job, last_ok_on, last_ok_at, last_tried_at) VALUES (?1, ?2, ?3, ?3)').bind(job.name, day, DEC_22_6AM - 600)));

  const teams = async (): Promise<Team[]> => (await readTeams(database.db)).json();

  it('runs nothing before 4 AM Central, then one league read per run, each once a day', async () => {
    const early = Date.parse('2026-12-22T09:30:00Z') / 1000;
    expect(centralDay(early).hour).toBe(READ_HOUR - 1);
    expect(await dueJob(database.db, early)).toBeNull();
    await eventsRead('2026-12-22');
    const fake = leagues();
    const order: string[] = [];
    for (let run = 0; run < JOBS.length + 1; run += 1) order.push(await runScheduled(database.db, OFF_NEWS + run * 1800, fake.fetch));
    expect(order).toEqual([...JOBS.map((job) => job.name), 'nothing']);
    expect(await runScheduled(database.db, DEC_22_6AM, fake.fetch)).toBe('news');
    expect(await dueJob(database.db, DEC_22_6AM + 6 * 3600)).toBeNull();
    expect((await dueJob(database.db, DEC_22_6AM + 24 * 3600))?.name).toBe('blues-schedule');
    const { results } = await database.db.prepare("SELECT job, last_ok_on AS day, last_error AS error FROM scheduled_reads WHERE job NOT LIKE 'events-%' AND job NOT LIKE 'state-%' ORDER BY job").all();
    expect(results).toEqual(JOBS.map((job) => ({ job: job.name, day: '2026-12-22', error: '' })).sort((a, b) => a.job.localeCompare(b.job)));
  });

  it("replaces each team's games, standings and wording with what the league says", async () => {
    const fake = leagues();
    const first = await runJob(database.db, JOBS[0]!, DEC_22_6AM, fake.fetch);
    expect([first, await database.db.prepare('SELECT last_error AS error FROM scheduled_reads').first('error')]).toEqual([true, '']);
    for (const job of JOBS) expect([job.name, await runJob(database.db, job, DEC_22_6AM, fake.fetch)]).toEqual([job.name, true]);
    const [blues, cardinals, city] = await teams();
    expect(blues).toMatchObject({
      season: '2026 to 2027 regular season',
      scheduleBasis: 'Schedule and scores read from the National Hockey League, December 22, 2026.',
      standingsTitle: 'Central Division',
      standingsReadOn: '2026-12-22',
      standingsBasis: 'National Hockey League standings. A win is 2 points and an overtime or shootout loss is 1.',
    });
    expect(blues!.games).toHaveLength(84);
    expect(blues!.standings.find((row) => row.isTeam)).toMatchObject({ position: 6, wins: 20, points: 44 });
    expect(cardinals).toMatchObject({
      season: '2027 regular season',
      standingsTitle: 'National League Central, final 2026 standings',
      standingsBasis: 'Major League Baseball standings for the finished 2026 season. The 2027 regular season opens March 25, 2027.',
    });
    expect(cardinals!.games.filter((game) => game.atTime !== null)).toHaveLength(141);
    expect(city).toMatchObject({
      season: '2027 regular season',
      standingsTitle: 'Western Conference, final 2026 standings',
      standingsBasis: 'Major League Soccer standings for the finished 2026 season. A win is 3 points and a draw is 1. The 2027 regular season opens February 20, 2027.',
    });
    expect(city!.games).toHaveLength(14);
    expect(city!.standings).toHaveLength(15);
    const olderSeason = fake.calls.filter((url) => url.includes('/matches/seasons/MLS-SEA-0001KA?'));
    expect(olderSeason.filter((url) => url.includes('match_date%5Bgte%5D=2026-12-22'))).toHaveLength(1);
    expect(olderSeason.filter((url) => url.includes('page_token'))).toHaveLength(0);
  });

  it('adds the older soccer season while it still has games to play, and reads an empty new season as no games', async () => {
    const ahead = fixture('mls-2026-page1');
    const stillPlaying = leagues({ 'MLS-SEA-0001KA?match_date%5Bgte%5D=2026-12-22': () => Response.json({ schedule: (ahead.schedule as Array<Record<string, unknown>>).filter((match) => match.home_team_id === 'MLS-CLU-00001L').slice(0, 1) }) });
    expect(await runJob(database.db, JOBS[4]!, DEC_22_6AM, stillPlaying.fetch)).toBe(true);
    expect((await teams())[2]).toMatchObject({ season: '2026 and 2027 regular seasons' });
    expect((await teams())[2]!.games.length).toBeGreaterThan(14);
    const emptyNewest = leagues({ '/matches/seasons/MLS-SEA-0002KB': () => Response.json({ error_code: 'MLS-002-ERR' }, { status: 404 }) });
    expect(await runJob(database.db, JOBS[4]!, DEC_22_6AM, emptyNewest.fetch)).toBe(true);
    expect((await teams())[2]).toMatchObject({ season: '2026 regular season' });
    await runJob(database.db, JOBS[4]!, DEC_22_6AM, leagues().fetch);
    expect((await teams())[2]).toMatchObject({ season: '2027 regular season' });
  });

  it('keeps the last good data and tries again after 50 minutes when a league fails', async () => {
    await eventsRead('2026-12-22');
    const before = await teams();
    const failing = leagues({ 'club-schedule-season': () => new Response('down', { status: 503 }) });
    expect((await dueJob(database.db, DEC_22_6AM))?.name).toBe('blues-schedule');
    expect(await runJob(database.db, JOBS[0]!, DEC_22_6AM, failing.fetch)).toBe(false);
    expect(await database.db.prepare("SELECT last_error AS error, last_ok_on AS day FROM scheduled_reads WHERE job = 'blues-schedule'").first()).toEqual({ error: 'api-web.nhle.com answered 503', day: null });
    expect((await teams())[0]!.games).toEqual(before[0]!.games);
    expect((await dueJob(database.db, DEC_22_6AM + 60))?.name).toBe('blues-standings');
    await runJob(database.db, JOBS[1]!, DEC_22_6AM + 60, leagues().fetch);
    expect((await dueJob(database.db, DEC_22_6AM + 120))?.name).toBe('cardinals-schedule');
    for (const job of JOBS.slice(2)) await runJob(database.db, job, DEC_22_6AM + 120, leagues().fetch);
    expect(await dueJob(database.db, DEC_22_6AM + RETRY_SECONDS - 1)).toBeNull();
    expect((await dueJob(database.db, DEC_22_6AM + RETRY_SECONDS))?.name).toBe('blues-schedule');
  });

  it('never replaces data with an empty read or standings without the team', async () => {
    const before = await teams();
    const other = (name: string, abbrev: string, at: number) => ({ divisionName: 'Central', teamName: { default: name }, teamAbbrev: { default: abbrev }, wins: 3, losses: 1, otLosses: 0, points: 6, divisionSequence: at });
    const empty = leagues({ 'club-schedule-season': () => Response.json({ games: [] }), '/v1/standings/now': () => Response.json({ standings: [other('Minnesota Wild', 'MIN', 1), other('Dallas Stars', 'DAL', 2)] }) });
    expect(await runJob(database.db, JOBS[0]!, DEC_22_6AM, empty.fetch)).toBe(false);
    expect(await runJob(database.db, JOBS[1]!, DEC_22_6AM, empty.fetch)).toBe(false);
    expect(await database.db.prepare("SELECT last_error AS error FROM scheduled_reads WHERE job = 'blues-standings'").first('error')).toBe('the standings did not include the team');
    const after = await teams();
    expect(after[0]!.games).toEqual(before[0]!.games);
    expect(after[0]!.standings).toEqual(before[0]!.standings);
  });

  it('adds the opening date only while the season is still to come, and skips a soccer table with no games played', async () => {
    const april = Date.parse('2027-04-01T12:00:00Z') / 1000;
    for (const job of JOBS) await runJob(database.db, job, DEC_22_6AM, leagues().fetch);
    expect(await runJob(database.db, JOBS[3]!, april, leagues().fetch)).toBe(true);
    expect((await teams())[1]).toMatchObject({ standingsBasis: 'Major League Baseball standings for the finished 2026 season.' });
    const table = fixture('mls-standings-2026');
    const zeros = { tables: [{ entries: (table.tables as Array<{ entries: Array<Record<string, unknown>> }>)[0]!.entries.map((entry) => ({ ...entry, wins: 0, losses: 0, draws: 0, points: 0 })) }] };
    const unplayed = leagues({ '/seasons/MLS-SEA-0002KB/standings': () => Response.json(zeros) });
    expect(await runJob(database.db, JOBS[5]!, DEC_22_6AM, unplayed.fetch)).toBe(true);
    expect((await teams())[2]).toMatchObject({ standingsTitle: 'Western Conference, final 2026 standings' });
    expect(unplayed.calls.some((url) => url.includes('/seasons/MLS-SEA-0001KA/standings'))).toBe(true);
  });

  it('stores two games against the same team on the same day', async () => {
    const double = (pk: number, at: string) => ({ gamePk: pk, gameDate: at, officialDate: '2027-06-01', status: { abstractGameState: 'Preview', startTimeTBD: false }, teams: { away: { team: { id: 112, name: 'Chicago Cubs' } }, home: { team: { id: 138, name: 'St. Louis Cardinals' } } } });
    const fake = leagues({ 'statsapi.mlb.com/api/v1/schedule': () => Response.json({ dates: [{ games: [double(1, '2027-06-01T17:15:00Z'), double(2, '2027-06-01T23:15:00Z')] }] }) });
    expect(await runJob(database.db, JOBS[2]!, DEC_22_6AM, fake.fetch)).toBe(true);
    expect((await teams())[1]!.games.map((game) => [game.onDate, game.atTime, game.opponent])).toEqual([
      ['2027-06-01', '12:15', 'Chicago Cubs'],
      ['2027-06-01', '18:15', 'Chicago Cubs'],
    ]);
  });

  it("uses last season's final table before a season has started", async () => {
    const zero = fixture('nhl-standings');
    const unplayed = { standings: (zero.standings as Array<Record<string, unknown>>).map((row) => ({ ...row, wins: 0, losses: 0, otLosses: 0, points: 0 })) };
    const fake = leagues({ '/v1/standings/now': () => Response.json(unplayed), '/v1/standings-season': () => Response.json(fixture('nhl-standings-season')), '/v1/standings/2026-04-17': () => Response.json(fixture('nhl-standings')) });
    await database.db.prepare("UPDATE teams SET season_keys = '20262027' WHERE key = 'blues'").run();
    expect(await runJob(database.db, JOBS[1]!, Date.parse('2026-09-20T12:00:00Z') / 1000, fake.fetch)).toBe(true);
    expect(fake.calls).toContain('https://api-web.nhle.com/v1/standings/2026-04-17');
    expect((await teams())[0]).toMatchObject({ standingsTitle: 'Central Division, final 2025 to 2026 standings' });
  });
});
