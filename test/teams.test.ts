import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Team, TeamGame } from '../src/shared/api';
import {
  barShare,
  firstInSeason,
  gameLine,
  gameResult,
  gamesByDate,
  gameTime,
  gameTitle,
  gameWhen,
  nextGame,
  nextHomeGame,
  opponentLine,
  ordinal,
  ourStanding,
  placeText,
  seasonMonths,
  standingText,
  standingValue,
  tally,
  upcoming,
} from '../web/app/teams';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let teams: Team[];
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const team = (key: string): Team => teams.find((candidate) => candidate.key === key)!;
const game = (key: string, date: string): TeamGame => team(key).games.find((candidate) => candidate.onDate === date)!;
const TODAY = '2026-12-21';

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  const response = await site.signedIn(sessionToken(await site.signIn('gm', 'correct-horse-battery')), '/api/teams');
  expect(response.status).toBe(200);
  teams = await response.json();
});

afterAll(async () => {
  await database.close();
});

describe('the team schedules as loaded', () => {
  it('holds the Blues, the Cardinals and CITY SC, each with every game in date order', () => {
    expect(teams.map((entry) => [entry.key, entry.sport, entry.venue, entry.games.length, entry.games.filter((entry) => entry.home).length])).toEqual([
      ['blues', 'hockey', 'Enterprise Center', 84, 42],
      ['cardinals', 'baseball', 'Busch Stadium', 162, 81],
      ['city-sc', 'soccer', 'Energizer Park', 14, 7],
    ]);
    for (const entry of teams) {
      const dates = entry.games.map((played) => played.onDate);
      expect(dates, entry.key).toEqual([...dates].sort());
      expect(new Set(dates).size, entry.key).toBe(dates.length);
      expect(entry.scheduleUrl).toMatch(/^https:\/\//);
    }
  });

  it('carries the games as the teams published them, with Central start times', () => {
    expect(game('cardinals', '2027-03-25')).toMatchObject({ opponent: 'Cincinnati Reds', home: false, atTime: null });
    expect(game('cardinals', '2027-04-01')).toMatchObject({ opponent: 'Kansas City Royals', home: true });
    expect(game('cardinals', '2027-09-26')).toMatchObject({ opponent: 'Pittsburgh Pirates', home: true });
    expect(team('cardinals').games.every((entry) => entry.atTime === null && entry.teamScore === null)).toBe(true);
    expect(game('blues', '2026-10-02')).toMatchObject({ opponent: 'Dallas Stars', home: false, atTime: '20:00', teamScore: 4, opponentScore: 0 });
    expect(game('blues', '2026-10-31')).toMatchObject({ opponent: 'Detroit Red Wings', atTime: '12:00' });
    expect(game('blues', '2026-12-21')).toMatchObject({ opponent: 'Florida Panthers', home: false, atTime: '18:00', teamScore: null });
    expect(game('blues', '2027-03-15')).toMatchObject({ opponent: 'Seattle Kraken', atTime: '20:40' });
    expect(game('blues', '2027-04-10')).toMatchObject({ opponent: 'Utah Mammoth', home: true, atTime: '18:00' });
    expect(game('city-sc', '2027-02-20')).toMatchObject({ opponent: 'LA Galaxy', home: false, atTime: '21:00' });
    expect(game('city-sc', '2027-02-27')).toMatchObject({ opponent: 'Austin FC', home: true, atTime: '15:00' });
    expect(game('city-sc', '2027-05-08')).toMatchObject({ opponent: 'Seattle Sounders FC', home: true, atTime: '19:00' });
  });

  it('has a score for each Blues game played and none for a game still to come', () => {
    const played = team('blues').games.filter((entry) => entry.teamScore !== null);
    expect(played).toHaveLength(37);
    expect(played.every((entry) => entry.onDate < TODAY && entry.opponentScore !== null)).toBe(true);
    expect(played.filter((entry) => entry.teamScore! > entry.opponentScore!)).toHaveLength(19);
    expect(ourStanding(team('blues'))).toMatchObject({ wins: 19, losses: 14, extra: 4, points: 42, position: 6 });
  });

  it('carries the standings in order, one row marked as the team, with points that add up', () => {
    expect(teams.map((entry) => [entry.standingsTitle, entry.standings.length, entry.standingsReadOn, entry.rankedBy])).toEqual([
      ['Central Division', 8, '2026-12-21', 'points'],
      ['National League Central, final 2026 standings', 5, '2026-12-21', 'wins'],
      ['Western Conference, final 2026 standings', 15, '2026-12-21', 'points'],
    ]);
    for (const entry of teams) {
      expect(entry.standings.map((row) => row.position)).toEqual(entry.standings.map((_, index) => index + 1));
      expect(entry.standings.filter((row) => row.isTeam).map((row) => row.club)).toEqual([entry.name]);
      const values = entry.standings.map((row) => standingValue(entry, row));
      expect(values, entry.key).toEqual([...values].sort((a, b) => b - a));
    }
    for (const row of team('blues').standings) expect(row.points, row.club).toBe(row.wins * 2 + row.extra!);
    for (const row of team('city-sc').standings) expect(row.points, row.club).toBe(row.wins * 3 + row.extra!);
    expect(team('cardinals').standings.map((row) => [row.club, row.wins, row.losses, row.extra, row.points])).toEqual([
      ['Milwaukee Brewers', 103, 59, null, null],
      ['Chicago Cubs', 89, 73, null, null],
      ['Pittsburgh Pirates', 82, 80, null, null],
      ['St. Louis Cardinals', 77, 85, null, null],
      ['Cincinnati Reds', 75, 87, null, null],
    ]);
  });
});

describe('reading a schedule', () => {
  it('names a game by who is at home, with its time, its result and its day', () => {
    const away = game('blues', '2026-12-21');
    const home = game('blues', '2026-12-27');
    expect(gameTitle(team('blues'), away)).toBe('St. Louis Blues at Florida Panthers');
    expect(gameTitle(team('blues'), home)).toBe('St. Louis Blues vs. New York Rangers');
    expect(opponentLine(away)).toBe('at Florida Panthers');
    expect(opponentLine(home)).toBe('vs. New York Rangers');
    expect(gameTime(away)).toBe('6:00 PM Central');
    expect(gameTime(game('blues', '2027-03-15'))).toBe('8:40 PM Central');
    expect(gameTime(game('cardinals', '2027-04-01'))).toBe('Time not announced');
    expect(gameWhen(away)).toBe('Monday, December 21, 2026');
    expect(gameResult(away)).toBeNull();
    expect(gameResult(game('blues', '2026-10-02'))).toBe('Won 4 to 0');
    expect(gameResult(game('blues', '2026-10-03'))).toBe('Lost 1 to 6');
    expect(gameResult({ ...away, teamScore: 2, opponentScore: 2 })).toBe('Drew 2 to 2');
    expect(gameLine(team('blues'), game('blues', '2026-10-02'))).toBe('St. Louis Blues at Dallas Stars, Won 4 to 0');
    expect(gameLine(team('blues'), away)).toBe('St. Louis Blues at Florida Panthers, 6:00 PM Central');
  });

  it('finds the next game and the next home game from today on', () => {
    expect(nextGame(team('blues'), TODAY)!.onDate).toBe('2026-12-21');
    expect(nextHomeGame(team('blues'), TODAY)!.onDate).toBe('2026-12-27');
    expect(nextGame(team('blues'), '2026-12-22')!.opponent).toBe('Tampa Bay Lightning');
    expect(nextGame(team('cardinals'), TODAY)!.onDate).toBe('2027-03-25');
    expect(nextHomeGame(team('cardinals'), TODAY)!.onDate).toBe('2027-04-01');
    expect(nextGame(team('city-sc'), '2027-05-09')).toBeNull();
    expect(nextHomeGame(team('city-sc'), '2027-05-09')).toBeNull();
    expect(upcoming(team('blues'), TODAY)).toHaveLength(47);
    expect(upcoming({ ...team('blues'), games: [{ ...game('blues', '2026-12-21'), teamScore: 3, opponentScore: 1 }] }, TODAY)).toEqual([]);
  });

  it('counts the home and away games left', () => {
    expect(tally(team('blues'), TODAY)).toEqual({ games: 84, home: 42, away: 42, homeLeft: 22, awayLeft: 25 });
    expect(tally(team('cardinals'), TODAY)).toEqual({ games: 162, home: 81, away: 81, homeLeft: 81, awayLeft: 81 });
    expect(tally(team('city-sc'), '2027-03-01')).toEqual({ games: 14, home: 7, away: 7, homeLeft: 6, awayLeft: 6 });
  });

  it('lays a season out month by month, first game to last', () => {
    expect(seasonMonths(team('blues'))).toEqual([
      { year: 2026, month: 9 },
      { year: 2026, month: 10 },
      { year: 2026, month: 11 },
      { year: 2027, month: 0 },
      { year: 2027, month: 1 },
      { year: 2027, month: 2 },
      { year: 2027, month: 3 },
    ]);
    expect(seasonMonths(team('cardinals')).map((entry) => entry.month)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(seasonMonths(team('city-sc')).map((entry) => entry.month)).toEqual([1, 2, 3, 4]);
    expect(seasonMonths({ ...team('blues'), games: [] })).toEqual([]);
  });

  it('opens on the team that plays next', () => {
    expect(firstInSeason(teams, TODAY)!.key).toBe('blues');
    expect(firstInSeason(teams, '2027-04-11')!.key).toBe('cardinals');
    expect(firstInSeason(teams, '2027-02-20')!.key).toBe('city-sc');
    expect(firstInSeason(teams, '2027-02-21')!.key).toBe('blues');
    expect(firstInSeason(teams, '2028-01-01')!.key).toBe('blues');
    expect(firstInSeason([], TODAY)).toBeNull();
  });

  it('puts every team’s game on its day, in team order', () => {
    const days = gamesByDate(teams);
    expect(days.get('2027-03-20')!.map(({ team: playing, game: played }) => [playing.key, played.opponent, played.home])).toEqual([
      ['blues', 'Vancouver Canucks', false],
      ['city-sc', 'LAFC', true],
    ]);
    expect(days.get('2027-04-01')!.map(({ team: playing }) => playing.key)).toEqual(['blues', 'cardinals']);
    expect(days.get('2026-12-24')).toBeUndefined();
    expect([...days.values()].reduce((total, list) => total + list.length, 0)).toBe(260);
  });

  it('states a place in the standings and what the bar measures', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
    expect(placeText(team('blues'))).toBe('6th of 8, Central Division');
    expect(placeText(team('city-sc'))).toBe('3rd of 15, Western Conference, final 2026 standings');
    expect(placeText({ ...team('blues'), standings: [] })).toBe('');
    expect(standingText(team('blues'), ourStanding(team('blues'))!)).toBe('42 points: 19 wins, 14 losses, 4 overtime losses');
    expect(standingText(team('city-sc'), ourStanding(team('city-sc'))!)).toBe('54 points: 15 wins, 10 losses, 9 draws');
    expect(standingText(team('cardinals'), ourStanding(team('cardinals'))!)).toBe('77 wins, 85 losses');
    expect(standingValue(team('cardinals'), ourStanding(team('cardinals'))!)).toBe(77);
    expect(barShare(team('blues'), team('blues').standings[0]!)).toBe(100);
    expect(barShare(team('blues'), ourStanding(team('blues'))!)).toBeCloseTo((42 / 55) * 100, 6);
    expect(barShare(team('cardinals'), ourStanding(team('cardinals'))!)).toBeCloseTo((77 / 103) * 100, 6);
  });
});

describe('where the games show', () => {
  it('is a section of St. Louis events, after the events', () => {
    const page = read('web/app/pages/ReferencePages.tsx');
    expect(page).toMatch(/<AreaEvents \/>\s*<TeamSchedules path=\{path\} \/>/);
    expect(read('web/app/pages/SectionPage.tsx')).toContain("section.id === 'st-louis-events' && <EventsPage path={path} />");
    const part = read('web/app/parts/TeamSchedules.tsx');
    expect(part.indexOf('<Season team={team} today={today} />')).toBeLessThan(part.indexOf('<Standings team={team} />'));
    expect(part.indexOf('<Standings team={team} />')).toBeLessThan(part.indexOf('<table class="data-table">'));
    expect(part).toContain('Read {longDate(team.standingsReadOn)}.');
    expect(part).toContain('Times are Central.');
    expect(part.match(/\busers?\b/gi)).toBeNull();
  });

  it('draws a symbol for each sport itself and uses no picture of a team’s mark', () => {
    const symbol = read('web/app/parts/TeamSymbol.tsx');
    expect(symbol).toMatch(/baseball: \[/);
    expect(symbol).toMatch(/hockey: \[/);
    expect(symbol).toMatch(/soccer: \[/);
    expect(symbol).toContain('aria-hidden="true"');
    for (const file of ['web/app/parts/TeamSymbol.tsx', 'web/app/parts/TeamSchedules.tsx', 'web/app/styles/teams.css']) expect(read(file)).not.toMatch(/<img|url\(|\.png|\.webp|logo/i);
  });

  it('colors a home game magenta and filled, an away game cerulean and open', () => {
    const css = read('web/app/styles/teams.css');
    expect(css).toMatch(/\.team-symbol\.is-home \{\s*background: var\(--magenta\);/);
    expect(css).toMatch(/\.team-symbol\.is-away \{\s*color: var\(--cerulean\);/);
    expect(css).toMatch(/\.season-day\.is-home \{\s*background: var\(--magenta\);/);
    expect(css).toMatch(/\.season-day\.is-away \{\s*background: transparent;\s*box-shadow: inset 0 0 0 2px var\(--cerulean\);/);
    expect(css).toMatch(/\.game-side\.is-home \{\s*border-color: var\(--magenta\);\s*background: var\(--magenta\);/);
    expect(read('web/app/styles/index.css')).toContain("@import './teams.css';");
  });

  it('marks each game on the calendar with its symbol, lists it for the day, and can be switched off', () => {
    const calendar = read('web/app/parts/Calendar.tsx');
    expect(calendar).toContain('<TeamSymbol key={team.key} sport={team.sport} home={game.home} />');
    expect(calendar).toContain("const gameDays = showGames && teams !== null ? gamesByDate(teams) : new Map<string, TeamGameOn[]>();");
    expect(calendar).toContain("localStorage.setItem(GAMES_KEY, next ? 'on' : 'off');");
    expect(calendar).toContain('Show Cardinals, Blues and CITY SC games');
    expect(calendar).toContain('{gameResult(game) ?? gameTime(game)}');
    expect(calendar).toContain('aria-label={dayLabel(cell.iso, items, games, due)}');
    expect(calendar.indexOf('class="day-game-list"')).toBeLessThan(calendar.indexOf('<ul class="items">'));
  });
});
