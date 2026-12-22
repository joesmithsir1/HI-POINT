import { useState } from 'preact/hooks';
import type { Team, TeamGame } from '../../../src/shared/api';
import { centralIsoDate } from '../../shared/central-time';
import { longDate, monthGrid, monthTitle } from '../dates';
import { AWAY_LABEL, barShare, firstInSeason, gameLine, gameResult, gameTime, gameTitle, gameWhen, HOME_LABEL, nextGame, nextHomeGame, opponentLine, ourStanding, placeText, seasonMonths, standingText, standingValue, tally } from '../teams';
import { usePhone } from '../phone';
import { useTeams } from '../teams-store';
import { slugOf } from '../trail';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';
import { Screen, Screens } from './Screens';
import { TeamSymbol } from './TeamSymbol';

function Side({ home }: { home: boolean }) {
  return <span class={`game-side ${home ? 'is-home' : 'is-away'}`}>{home ? HOME_LABEL : AWAY_LABEL}</span>;
}

function Next({ label, team, game }: { label: string; team: Team; game: TeamGame | null }) {
  return (
    <div class="team-next">
      <p class="team-next-label">{label}</p>
      {game === null ? (
        <p class="team-next-none">None left on the schedule.</p>
      ) : (
        <>
          <p class="team-next-game">
            <TeamSymbol sport={team.sport} home={game.home} />
            {opponentLine(game)}
          </p>
          <p class="team-next-when">
            {gameWhen(game)}. {gameTime(game)}. <Side home={game.home} />
          </p>
        </>
      )}
    </div>
  );
}

function TeamCard({ team, today, chosen, onChoose }: { team: Team; today: string; chosen: boolean; onChoose: (() => void) | null }) {
  const next = nextGame(team, today);
  const home = nextHomeGame(team, today);
  const counts = tally(team, today);
  return (
    <div class={`team-card${chosen ? ' is-chosen' : ''}`}>
      <header class="team-card-head">
        <TeamSymbol sport={team.sport} size="large" />
        <div>
          <h3 class="team-name">{team.name}</h3>
          <p class="team-season">
            {team.season}. {team.venue}.
          </p>
        </div>
      </header>
      <Next label="Next game" team={team} game={next} />
      {home !== null && home !== next && <Next label="Next home game" team={team} game={home} />}
      <p class="team-place">{placeText(team)}</p>
      <div class="team-split" title={`${counts.homeLeft} home games and ${counts.awayLeft} away games left of ${counts.games}`}>
        <span class="team-split-home" style={{ flexGrow: counts.homeLeft }} />
        <span class="team-split-away" style={{ flexGrow: counts.awayLeft }} />
      </div>
      <p class="team-split-text">
        {counts.homeLeft} home and {counts.awayLeft} away games left of {counts.games}
      </p>
      {onChoose !== null && (
        <button
          data-hint={chosen ? 'This team’s full schedule and standings are shown below' : 'Shows this team’s full schedule and standings below'}
          class="button button-small"
          type="button"
          aria-pressed={chosen}
          onClick={onChoose}
        >
          Schedule and standings
        </button>
      )}
    </div>
  );
}

function Season({ team, today }: { team: Team; today: string }) {
  const byDate = new Map(team.games.map((game) => [game.onDate, game]));
  return (
    <div class="season">
      {seasonMonths(team).map(({ year, month }) => (
        <div class="season-month" key={`${year}-${month}`}>
          <p class="season-month-title">{monthTitle(year, month)}</p>
          <div class="season-grid">
            {monthGrid(year, month)
              .flat()
              .map((cell) => {
                const game = cell.inMonth ? byDate.get(cell.iso) : undefined;
                if (game === undefined) {
                  return (
                    <span key={cell.iso} class={`season-day${cell.inMonth ? '' : ' is-outside'}${cell.iso === today ? ' is-today' : ''}`}>
                      {cell.inMonth ? cell.day : ''}
                    </span>
                  );
                }
                return (
                  <span
                    key={cell.iso}
                    class={`season-day is-game ${game.home ? 'is-home' : 'is-away'}${game.onDate < today ? ' is-played' : ''}${cell.iso === today ? ' is-today' : ''}`}
                    title={`${longDate(game.onDate)}: ${gameLine(team, game)}`}
                  >
                    {cell.day}
                  </span>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );
}

function Standings({ team }: { team: Team }) {
  return (
    <div class="standings">
      <ol class="standing-list">
        {team.standings.map((row) => (
          <li key={row.club} class={`standing${row.isTeam ? ' is-team' : ''}`} title={`${row.club}: ${standingText(team, row)}`}>
            <span class="standing-place">{row.position}</span>
            <span class="standing-club">{row.club}</span>
            <span class="standing-value">{standingValue(team, row)}</span>
            <span class="standing-track">
              <span class="standing-fill" style={{ width: `${barShare(team, row)}%` }} />
            </span>
          </li>
        ))}
      </ol>
      <p class="basis">
        Bars show {team.rankedBy === 'points' ? 'points' : 'wins'}. {team.standingsBasis} Read {longDate(team.standingsReadOn)}.
      </p>
    </div>
  );
}

function Full({ team, today, path }: { team: Team; today: string; path: string }) {
  const ours = ourStanding(team);
  return (
    <div class="team-full">
      <header class="section-plate-head">
        <div>
          <h3 class="team-full-title">
            <TeamSymbol sport={team.sport} size="large" />
            {team.name}, {team.season}
          </h3>
          <p class="basis">
            {team.scheduleBasis} Times are Central.{' '}
            <a href={team.scheduleUrl} target="_blank" rel="noreferrer">
              Open the team’s schedule
            </a>
          </p>
        </div>
        <PinButton item={{ itemKey: `team:${team.key}`, title: `${team.name}: ${placeText(team)}`, detail: ours === null ? team.season : standingText(team, ours), path }} />
      </header>
      <div class="team-full-body">
        <div>
          <h4 class="team-part-title">Every game</h4>
          <p class="season-key">
            <span class="season-day is-game is-home" aria-hidden="true" /> {HOME_LABEL}
            <span class="season-day is-game is-away" aria-hidden="true" /> {AWAY_LABEL}
            <span class="season-day is-game is-home is-played" aria-hidden="true" /> Played
          </p>
          <Season team={team} today={today} />
        </div>
        <div>
          <h4 class="team-part-title">{team.standingsTitle}</h4>
          <Standings team={team} />
        </div>
      </div>
      <details class="company-more">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          The schedule as a list, {team.games.length} games
        </summary>
        <div class="company-more-body">
          <Exportable title={`${team.name}, ${team.season}, every game`} note={`${team.scheduleBasis} Times are Central.`}>
            <table class="data-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Game</th>
                  <th scope="col">Home or away</th>
                  <th scope="col">Start time or result</th>
                </tr>
              </thead>
              <tbody>
                {team.games.map((game) => (
                  <tr key={game.id}>
                    <th scope="row">{gameWhen(game)}</th>
                    <td>{gameTitle(team, game)}</td>
                    <td>{game.home ? HOME_LABEL : AWAY_LABEL}</td>
                    <td>{gameResult(game) ?? gameTime(game)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Exportable>
        </div>
      </details>
    </div>
  );
}

export function TeamSchedules({ path }: { path: string }) {
  const { teams, failed } = useTeams();
  const [key, setKey] = useState<string | null>(null);
  const phone = usePhone();
  const today = centralIsoDate(Math.floor(Date.now() / 1000));
  if (failed) return <p class="notice">The team schedules did not load. Reload this page.</p>;
  if (teams === null) return <p class="empty">Loading the team schedules.</p>;
  if (teams.length === 0) return null;
  if (phone) {
    return (
      <Screens label="St. Louis teams">
        {teams.map((team) => {
          const next = nextGame(team, today);
          return (
            <Screen key={team.key} id={slugOf(team.key)} title={team.name} detail={next === null ? placeText(team) : `Next: ${opponentLine(next)}, ${longDate(next.onDate)}`}>
              <section class="plate teams">
                <TeamCard team={team} today={today} chosen onChoose={null} />
                <Full team={team} today={today} path={path} />
              </section>
            </Screen>
          );
        })}
      </Screens>
    );
  }
  const chosen = teams.find((team) => team.key === key) ?? firstInSeason(teams, today)!;
  return (
    <section class="plate plate-marked teams" aria-labelledby="teams-title">
      <header class="section-plate-head">
        <div>
          <h2 id="teams-title">St. Louis teams</h2>
          <p class="basis">Every game is on the calendar on Home. Home games are one color and away games another.</p>
        </div>
      </header>
      <div class="team-cards">
        {teams.map((team) => (
          <TeamCard key={team.key} team={team} today={today} chosen={team.key === chosen.key} onChoose={() => setKey(team.key)} />
        ))}
      </div>
      <Full key={chosen.key} team={chosen} today={today} path={path} />
    </section>
  );
}
