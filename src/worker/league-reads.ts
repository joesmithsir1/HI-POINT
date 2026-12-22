import type { Fetcher } from './ai-providers';

export interface GameRead {
  key: string;
  onDate: string;
  atTime: string | null;
  opponent: string;
  home: boolean;
  teamScore: number | null;
  opponentScore: number | null;
}

export interface ScheduleRead {
  seasonKeys: string[];
  season: string;
  games: GameRead[];
}

export interface StandingRead {
  club: string;
  isTeam: boolean;
  wins: number;
  losses: number;
  extra: number | null;
  points: number | null;
}

export interface StandingsRead {
  seasonKey: string;
  seasonName: string;
  rows: StandingRead[];
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);
const words = (value: unknown): string => (typeof value === 'string' ? value : '');
const whole = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) ? value : null);
const field = (value: unknown, key: string): unknown => (isObject(value) ? value[key] : undefined);
const named = (value: unknown): string => words(field(value, 'default'));

const CENTRAL = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function central(iso: string): { date: string; time: string } | null {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  const parts = new Map(CENTRAL.formatToParts(new Date(at)).map((part) => [part.type, part.value]));
  return { date: `${parts.get('year')}-${parts.get('month')}-${parts.get('day')}`, time: `${parts.get('hour')}:${parts.get('minute')}` };
}

export class ReadFailure extends Error {}

export async function readJson(fetcher: Fetcher, url: string, missingIsEmpty = false): Promise<Json | null> {
  let response: Response;
  try {
    response = await fetcher(url, { method: 'GET', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new ReadFailure(`${new URL(url).hostname} could not be reached`);
  }
  if (missingIsEmpty && response.status === 404) return null;
  if (!response.ok) throw new ReadFailure(`${new URL(url).hostname} answered ${response.status}`);
  const body: unknown = await response.json().catch(() => null);
  if (!isObject(body)) throw new ReadFailure(`${new URL(url).hostname} sent something that is not JSON`);
  return body;
}

function scored(ours: unknown, theirs: unknown, finished: boolean): Pick<GameRead, 'teamScore' | 'opponentScore'> {
  const team = finished ? whole(ours) : null;
  const opponent = finished ? whole(theirs) : null;
  return team === null || opponent === null ? { teamScore: null, opponentScore: null } : { teamScore: team, opponentScore: opponent };
}

export const NHL_TEAM = 'STL';

export function nhlSeason(today: string): string {
  const year = Number(today.slice(0, 4));
  return Number(today.slice(5, 7)) >= 7 ? `${year}${year + 1}` : `${year - 1}${year}`;
}

export function nhlSchedule(body: Json, season: string): ScheduleRead {
  const games: GameRead[] = [];
  for (const game of list(body.games)) {
    if (game.gameType !== 2) continue;
    const start = central(words(game.startTimeUTC));
    if (start === null) continue;
    const home = field(game.homeTeam, 'abbrev') === NHL_TEAM;
    const other = home ? game.awayTeam : game.homeTeam;
    const finished = game.gameState === 'OFF' || game.gameState === 'FINAL';
    games.push({
      key: `nhl-${words(game.startTimeUTC)}`,
      onDate: start.date,
      atTime: start.time,
      opponent: `${named(field(other, 'placeName'))} ${named(field(other, 'commonName'))}`.trim(),
      home,
      ...scored(field(home ? game.homeTeam : game.awayTeam, 'score'), field(other, 'score'), finished),
    });
  }
  return { seasonKeys: [season], season: `${season.slice(0, 4)} to ${season.slice(4)} regular season`, games };
}

export function nhlStandings(body: Json, season: string): StandingsRead {
  const rows = list(body.standings)
    .filter((row) => row.divisionName === 'Central')
    .sort((a, b) => (whole(a.divisionSequence) ?? 99) - (whole(b.divisionSequence) ?? 99))
    .map(
      (row): StandingRead => ({
        club: named(row.teamName),
        isTeam: named(row.teamAbbrev) === NHL_TEAM,
        wins: whole(row.wins) ?? 0,
        losses: whole(row.losses) ?? 0,
        extra: whole(row.otLosses),
        points: whole(row.points),
      }),
    );
  return { seasonKey: season, seasonName: `${season.slice(0, 4)} to ${season.slice(4)}`, rows };
}

export const MLB_TEAM = 138;
export const MLB_DIVISION = 205;

export function mlbSeason(today: string): number {
  const year = Number(today.slice(0, 4));
  return Number(today.slice(5, 7)) >= 11 ? year + 1 : year;
}

export function mlbSchedule(body: Json, year: number): ScheduleRead {
  const games: GameRead[] = [];
  for (const date of list(body.dates)) {
    for (const game of list(date.games)) {
      const away = field(game.teams, 'away');
      const homeSide = field(game.teams, 'home');
      const home = field(field(homeSide, 'team'), 'id') === MLB_TEAM;
      const other = home ? away : homeSide;
      const status = field(game, 'status');
      const start = central(words(game.gameDate));
      const tbd = field(status, 'startTimeTBD') === true;
      const onDate = words(game.officialDate) || start?.date || '';
      if (onDate === '') continue;
      games.push({
        key: `mlb-${String(game.gamePk)}`,
        onDate,
        atTime: tbd || start === null ? null : start.time,
        opponent: words(field(field(other, 'team'), 'name')),
        home,
        ...scored(field(home ? homeSide : away, 'score'), field(other, 'score'), field(status, 'abstractGameState') === 'Final'),
      });
    }
  }
  return { seasonKeys: [String(year)], season: `${year} regular season`, games };
}

export function mlbStandings(body: Json, year: number): StandingsRead {
  const division = list(body.records).find((record) => field(record.division, 'id') === MLB_DIVISION);
  const rows = list(division?.teamRecords)
    .sort((a, b) => Number(words(a.divisionRank)) - Number(words(b.divisionRank)))
    .map(
      (row): StandingRead => ({
        club: words(field(row.team, 'name')),
        isTeam: field(row.team, 'id') === MLB_TEAM,
        wins: whole(row.wins) ?? 0,
        losses: whole(row.losses) ?? 0,
        extra: null,
        points: null,
      }),
    );
  return { seasonKey: String(year), seasonName: String(year), rows };
}

export const MLS_TEAM = 'MLS-CLU-00001L';
export const MLS_COMPETITION = 'MLS-COM-000001';
export const MLS_BASE = 'https://stats-api.mlssoccer.com';

export interface MlsSeason {
  id: string;
  year: number;
}

export function mlsSeasons(body: Json): MlsSeason[] {
  return list(body.seasons)
    .map((season) => ({ id: words(season.season_id), year: whole(season.season) ?? 0 }))
    .filter((season) => season.id !== '' && season.year > 0)
    .sort((a, b) => b.year - a.year);
}

export function mlsMatchesUrl(season: MlsSeason, pageToken = '', from = `${season.year - 1}-07-01`): string {
  const query = `match_date%5Bgte%5D=${from}&match_date%5Blte%5D=${season.year + 1}-12-31&competition_id=${MLS_COMPETITION}&per_page=100`;
  return `${MLS_BASE}/matches/seasons/${season.id}?${query}${pageToken === '' ? '' : `&page_token=${encodeURIComponent(pageToken)}`}`;
}

export function mlsGames(matches: Json[]): GameRead[] {
  const games: GameRead[] = [];
  for (const match of matches) {
    if (match.competition_id !== MLS_COMPETITION) continue;
    const home = match.home_team_id === MLS_TEAM;
    if (!home && match.away_team_id !== MLS_TEAM) continue;
    const start = central(words(match.planned_kickoff_time));
    if (start === null) continue;
    games.push({
      key: `mls-${words(match.match_id)}`,
      onDate: start.date,
      atTime: start.time,
      opponent: words(home ? match.away_team_name : match.home_team_name),
      home,
      ...scored(home ? match.home_team_goals : match.away_team_goals, home ? match.away_team_goals : match.home_team_goals, match.match_status === 'finalWhistle'),
    });
  }
  return games.sort((a, b) => a.onDate.localeCompare(b.onDate) || (a.atTime ?? '').localeCompare(b.atTime ?? ''));
}

export function mlsSeasonName(years: number[]): string {
  const sorted = [...years].sort((a, b) => a - b);
  return sorted.length === 1 ? `${sorted[0]} regular season` : `${sorted.join(' and ')} regular seasons`;
}

export function westernClubs(matches: Json[]): Set<string> {
  const west = new Set<string>();
  for (const match of matches) {
    if (match.competition_id !== MLS_COMPETITION || match.sub_league !== 'WESTERN CONFERENCE') continue;
    west.add(words(match.home_team_id));
    west.add(words(match.away_team_id));
  }
  return west;
}

export function mlsStandings(body: Json, season: MlsSeason, west: Set<string>): StandingsRead {
  const entries = list(list(body.tables)[0]?.entries).sort((a, b) => (whole(a.position) ?? 99) - (whole(b.position) ?? 99));
  const rows = entries
    .filter((entry) => west.has(words(entry.club_id)))
    .map(
      (entry): StandingRead => ({
        club: words(entry.club),
        isTeam: entry.club_id === MLS_TEAM,
        wins: whole(entry.wins) ?? 0,
        losses: whole(entry.losses) ?? 0,
        extra: whole(entry.draws),
        points: whole(entry.points),
      }),
    );
  return { seasonKey: season.id, seasonName: String(season.year), rows };
}

export function played(read: StandingsRead): boolean {
  return read.rows.some((row) => row.wins + row.losses + (row.extra ?? 0) > 0);
}
