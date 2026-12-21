import type { Team, TeamGame, TeamStanding } from '../../src/shared/api';
import { clockLabel, longDate, monthOf, shiftMonth, weekdayName } from './dates';

export interface TeamGameOn {
  team: Team;
  game: TeamGame;
}

export const HOME_LABEL = 'Home';
export const AWAY_LABEL = 'Away';

export function gameTitle(team: Team, game: TeamGame): string {
  return `${team.name} ${game.home ? 'vs.' : 'at'} ${game.opponent}`;
}

export function opponentLine(game: TeamGame): string {
  return `${game.home ? 'vs.' : 'at'} ${game.opponent}`;
}

export function gameTime(game: TeamGame): string {
  return game.atTime === null ? 'Time not announced' : `${clockLabel(game.atTime)} Central`;
}

export function gameResult(game: TeamGame): string | null {
  if (game.teamScore === null || game.opponentScore === null) return null;
  const word = game.teamScore > game.opponentScore ? 'Won' : game.teamScore < game.opponentScore ? 'Lost' : 'Drew';
  return `${word} ${game.teamScore} to ${game.opponentScore}`;
}

export function gameLine(team: Team, game: TeamGame): string {
  return `${gameTitle(team, game)}, ${gameResult(game) ?? gameTime(game)}`;
}

export function gameWhen(game: TeamGame): string {
  return `${weekdayName(game.onDate)}, ${longDate(game.onDate)}`;
}

export function upcoming(team: Team, today: string): TeamGame[] {
  return team.games.filter((game) => game.onDate >= today && game.teamScore === null);
}

export function nextGame(team: Team, today: string): TeamGame | null {
  return upcoming(team, today)[0] ?? null;
}

export function nextHomeGame(team: Team, today: string): TeamGame | null {
  return upcoming(team, today).find((game) => game.home) ?? null;
}

export function gamesByDate(teams: Team[]): Map<string, TeamGameOn[]> {
  const byDate = new Map<string, TeamGameOn[]>();
  for (const team of teams) for (const game of team.games) byDate.set(game.onDate, [...(byDate.get(game.onDate) ?? []), { team, game }]);
  return byDate;
}

export interface Tally {
  games: number;
  home: number;
  away: number;
  homeLeft: number;
  awayLeft: number;
}

export function tally(team: Team, today: string): Tally {
  const left = upcoming(team, today);
  const home = team.games.filter((game) => game.home).length;
  const homeLeft = left.filter((game) => game.home).length;
  return { games: team.games.length, home, away: team.games.length - home, homeLeft, awayLeft: left.length - homeLeft };
}

export function seasonMonths(team: Team): Array<{ year: number; month: number }> {
  if (team.games.length === 0) return [];
  const last = monthOf(team.games.at(-1)!.onDate);
  const months = [monthOf(team.games[0]!.onDate)];
  while (months.at(-1)!.year !== last.year || months.at(-1)!.month !== last.month) months.push(shiftMonth(months.at(-1)!.year, months.at(-1)!.month, 1));
  return months;
}

export function firstInSeason(teams: Team[], today: string): Team | null {
  const dated = teams.map((team) => ({ team, next: nextGame(team, today) })).filter((entry) => entry.next !== null);
  dated.sort((a, b) => a.next!.onDate.localeCompare(b.next!.onDate));
  return dated[0]?.team ?? teams[0] ?? null;
}

export function ordinal(place: number): string {
  const tens = place % 100;
  if (tens >= 11 && tens <= 13) return `${place}th`;
  return `${place}${['th', 'st', 'nd', 'rd'][place % 10] ?? 'th'}`;
}

export function standingValue(team: Team, row: TeamStanding): number {
  return team.rankedBy === 'points' ? (row.points ?? 0) : row.wins;
}

export function standingRecord(team: Team, row: TeamStanding): string {
  const parts = [`${row.wins} wins`, `${row.losses} losses`];
  if (row.extra !== null && team.extraLabel !== '') parts.push(`${row.extra} ${team.extraLabel.toLowerCase()}`);
  return parts.join(', ');
}

export function standingText(team: Team, row: TeamStanding): string {
  return team.rankedBy === 'points' ? `${row.points ?? 0} points: ${standingRecord(team, row)}` : standingRecord(team, row);
}

export function ourStanding(team: Team): TeamStanding | null {
  return team.standings.find((row) => row.isTeam) ?? null;
}

export function placeText(team: Team): string {
  const ours = ourStanding(team);
  return ours === null ? '' : `${ordinal(ours.position)} of ${team.standings.length}, ${team.standingsTitle}`;
}

export function barShare(team: Team, row: TeamStanding): number {
  const most = Math.max(...team.standings.map((entry) => standingValue(team, entry)));
  return most <= 0 ? 0 : (standingValue(team, row) / most) * 100;
}
