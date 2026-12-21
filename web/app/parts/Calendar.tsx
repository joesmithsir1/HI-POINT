import { useState } from 'preact/hooks';
import type { CalendarItem, Deadline } from '../../../src/shared/api';
import { longDate, monthGrid, monthOf, monthTitle, shiftMonth, WEEKDAYS, weekdayName } from '../dates';
import { AWAY_LABEL, gameResult, gamesByDate, gameTime, gameTitle, HOME_LABEL, type TeamGameOn } from '../teams';
import { deadlineKind, deadlinesByDate } from '../planning';
import { useDeadlines } from '../projects-store';
import { useTeams } from '../teams-store';
import { useWorkspace } from '../workspace-store';
import { openWorkspaceWindow } from '../workspace-window';
import { CalendarItemForm } from './CalendarItemForm';
import { CalendarItemRow } from './CalendarItemRow';
import { TeamSymbol } from './TeamSymbol';

const MARKS_SHOWN = 3;

const KEY: Array<[string, string]> = [
  ['mark-event', 'Event'],
  ['mark-reminder', 'Reminder'],
  ['mark-reminder is-due', 'Reminder due'],
  ['mark-task', 'Task due'],
  ['mark-milestone', 'Milestone'],
  ['mark-task is-due', 'Due today or late'],
];

const GAMES_SHOWN = 2;
const GAMES_KEY = 'hp-calendar-games';

function dayLabel(iso: string, items: CalendarItem[], games: TeamGameOn[], due: Deadline[]): string {
  const parts = [longDate(iso)];
  if (items.length === 0 && games.length === 0 && due.length === 0) parts.push('nothing scheduled');
  if (items.length > 0) parts.push(`${items.length} ${items.length === 1 ? 'item' : 'items'}`);
  if (due.length > 0) parts.push(`${due.length} due in your projects`);
  for (const { team, game } of games) parts.push(`${gameTitle(team, game)}, ${game.home ? HOME_LABEL : AWAY_LABEL}`);
  return parts.join(', ');
}

function storedGames(): boolean {
  try {
    return localStorage.getItem(GAMES_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function Calendar({ today }: { today: string }) {
  const { calendar } = useWorkspace();
  const { teams } = useTeams();
  const dueDays = deadlinesByDate(useDeadlines() ?? []);
  const [showGames, setShowGames] = useState(storedGames);
  const gameDays = showGames && teams !== null ? gamesByDate(teams) : new Map<string, TeamGameOn[]>();
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState(monthOf(today));
  const [adding, setAdding] = useState(false);
  const byDate = new Map<string, CalendarItem[]>();
  for (const item of calendar) byDate.set(item.onDate, [...(byDate.get(item.onDate) ?? []), item]);
  const selectedItems = byDate.get(selected) ?? [];
  const selectedGames = gameDays.get(selected) ?? [];
  const selectedDue = dueDays.get(selected) ?? [];

  function toggleGames(): void {
    const next = !showGames;
    setShowGames(next);
    try {
      localStorage.setItem(GAMES_KEY, next ? 'on' : 'off');
    } catch {
      return;
    }
  }

  function goToToday(): void {
    setSelected(today);
    setView(monthOf(today));
  }

  return (
    <section class="plate calendar" aria-labelledby="calendar-title">
      <header class="calendar-head">
        <h2 id="calendar-title">Calendar</h2>
        <p class="calendar-month" aria-live="polite">
          {monthTitle(view.year, view.month)}
        </p>
        <div class="calendar-nav">
          <button data-hint="Shows the month before" class="button button-small" type="button" onClick={() => setView(shiftMonth(view.year, view.month, -1))}>
            Previous month
          </button>
          <button data-hint="Returns to this month and selects today" class="button button-small" type="button" onClick={goToToday}>
            Today
          </button>
          <button data-hint="Shows the month after" class="button button-small" type="button" onClick={() => setView(shiftMonth(view.year, view.month, 1))}>
            Next month
          </button>
        </div>
      </header>
      <div class="calendar-body">
        <div class="month">
          <div class="month-weekdays" aria-hidden="true">
            {WEEKDAYS.map((name) => (
              <span key={name}>{name.slice(0, 3)}</span>
            ))}
          </div>
          {monthGrid(view.year, view.month).map((week) => (
            <div class="month-week" key={week[0]!.iso}>
              {week.map((cell) => {
                const items = byDate.get(cell.iso) ?? [];
                const games = gameDays.get(cell.iso) ?? [];
                const due = dueDays.get(cell.iso) ?? [];
                const marks = [
                  ...items.map((item) => ({
                    key: `item:${item.id}`,
                    name: `mark mark-${item.kind}${item.doneAt !== null ? ' is-done' : ''}${item.kind === 'reminder' && item.doneAt === null && item.onDate <= today ? ' is-due' : ''}`,
                  })),
                  ...due.map((deadline) => ({ key: `${deadline.kind}:${deadline.id}`, name: `mark mark-${deadline.kind}${deadline.onDate <= today ? ' is-due' : ''}` })),
                ];
                const classes = ['day', cell.inMonth ? '' : 'is-outside', cell.iso === today ? 'is-today' : '', cell.iso === selected ? 'is-selected' : ''];
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    class={classes.filter((name) => name !== '').join(' ')}
                    aria-label={dayLabel(cell.iso, items, games, due)}
                    aria-pressed={cell.iso === selected}
                    onClick={() => {
                      setSelected(cell.iso);
                      setAdding(false);
                    }}
                  >
                    <span class="day-number">{cell.day}</span>
                    {games.length > 0 && (
                      <span class="day-games" aria-hidden="true">
                        {games.slice(0, GAMES_SHOWN).map(({ team, game }) => (
                          <TeamSymbol key={team.key} sport={team.sport} home={game.home} />
                        ))}
                        {games.length > GAMES_SHOWN && <span class="mark-more">+{games.length - GAMES_SHOWN}</span>}
                      </span>
                    )}
                    <span class="day-marks" aria-hidden="true">
                      {marks.slice(0, MARKS_SHOWN).map((mark) => (
                        <span key={mark.key} class={mark.name} />
                      ))}
                      {marks.length > MARKS_SHOWN && <span class="mark-more">+{marks.length - MARKS_SHOWN}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
          <p class="month-key">
            {KEY.map(([mark, label]) => (
              <span class="month-key-item" key={label}>
                <span class={`mark ${mark}`} aria-hidden="true" /> {label}
              </span>
            ))}
          </p>
          {teams !== null && teams.length > 0 && (
            <div class="month-games">
              <label class="map-toggle">
                <input type="checkbox" checked={showGames} onChange={toggleGames} />
                Show Cardinals, Blues and CITY SC games
              </label>
              {showGames && (
                <p class="month-key">
                  {teams.map((team) => (
                    <span class="month-key-team" key={team.key}>
                      <TeamSymbol sport={team.sport} /> {team.name}
                    </span>
                  ))}
                  <span class="month-key-team">
                    <span class="game-side is-home">{HOME_LABEL}</span>
                    <span class="game-side is-away">{AWAY_LABEL}</span>
                  </span>
                </p>
              )}
            </div>
          )}
        </div>
        <div class="day-panel">
          <h3>
            {weekdayName(selected)}, {longDate(selected)}
          </h3>
          {selectedGames.length > 0 && (
            <ul class="day-game-list">
              {selectedGames.map(({ team, game }) => (
                <li class="day-game" key={team.key}>
                  <TeamSymbol sport={team.sport} home={game.home} />
                  <span class="day-game-title">{gameTitle(team, game)}</span>
                  <span class="day-due-detail">
                    {gameResult(game) ?? gameTime(game)} <span class={`game-side ${game.home ? 'is-home' : 'is-away'}`}>{game.home ? HOME_LABEL : AWAY_LABEL}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {selectedDue.length > 0 && (
            <ul class="day-due-list">
              {selectedDue.map((deadline) => (
                <li class="day-due" key={`${deadline.kind}:${deadline.id}`}>
                  <span class={`mark mark-${deadline.kind}${deadline.onDate <= today ? ' is-due' : ''}`} aria-hidden="true" />
                  <span class="day-due-text">
                    <span class="day-due-title">{deadline.title}</span>
                    <span class="day-due-detail">
                      {deadlineKind(deadline)} in {deadline.projectTitle}
                      {deadline.ownerName !== '' && `, ${deadline.ownerName}`}
                      {deadline.onDate < today && ', late'}
                    </span>
                  </span>
                  <button data-hint="Opens the project in the workspace window" class="button button-small" type="button" onClick={() => openWorkspaceWindow(`/workspace/projects/${deadline.projectId}`)}>
                    Open
                  </button>
                </li>
              ))}
            </ul>
          )}
          {selectedItems.length === 0 ? (
            <p class="empty">{selectedGames.length === 0 && selectedDue.length === 0 ? 'Nothing is scheduled for this day.' : 'No event or reminder of yours is on this day.'}</p>
          ) : (
            <ul class="items">
              {selectedItems.map((item) => (
                <CalendarItemRow key={item.id} item={item} today={today} />
              ))}
            </ul>
          )}
        </div>
        <div class="day-add">
          <button data-hint={adding ? 'Closes the form without saving' : 'Opens the form to add an event or a reminder on this day'} class="button" type="button" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            {adding ? 'Close the form' : `Add an event or reminder to ${longDate(selected)}`}
          </button>
          {adding && <CalendarItemForm key={selected} name="day" defaultDate={selected} fixedDate onDone={() => setAdding(false)} />}
        </div>
      </div>
    </section>
  );
}
