import type { Team, TeamGame, TeamStanding } from '../shared/api';
import { json } from './http';

type TeamRow = Omit<Team, 'games' | 'standings'>;
type GameRow = Omit<TeamGame, 'home'> & { teamId: number; home: number };
type StandingRow = Omit<TeamStanding, 'isTeam'> & { teamId: number; isTeam: number };

export async function readTeams(db: D1Database): Promise<Response> {
  const [teams, games, standings] = await db.batch([
    db.prepare(
      `SELECT id, key, name, sport, league, venue, season, schedule_basis AS scheduleBasis, schedule_url AS scheduleUrl, standings_title AS standingsTitle,
              standings_read_on AS standingsReadOn, standings_basis AS standingsBasis, ranked_by AS rankedBy, extra_label AS extraLabel
       FROM teams ORDER BY id`,
    ),
    db.prepare('SELECT id, team_id AS teamId, on_date AS onDate, at_time AS atTime, opponent, home, team_score AS teamScore, opponent_score AS opponentScore FROM team_games ORDER BY on_date, at_time IS NULL, at_time, id'),
    db.prepare('SELECT team_id AS teamId, position, club, is_team AS isTeam, wins, losses, extra, points FROM team_standings ORDER BY team_id, position'),
  ]);
  const result: Team[] = (teams!.results as unknown as TeamRow[]).map((team) => ({
    ...team,
    games: (games!.results as unknown as GameRow[]).filter((game) => game.teamId === team.id).map(({ teamId: _, home, ...game }) => ({ ...game, home: home === 1 })),
    standings: (standings!.results as unknown as StandingRow[]).filter((row) => row.teamId === team.id).map(({ teamId: _, isTeam, ...row }) => ({ ...row, isTeam: isTeam === 1 })),
  }));
  return json(result);
}
