import { useState } from 'preact/hooks';
import type { CalendarItem } from '../../../src/shared/api';
import { longDate, monthGrid, monthOf, monthTitle, shiftMonth, WEEKDAYS, weekdayName } from '../dates';
import { useWorkspace } from '../workspace-store';
import { CalendarItemForm } from './CalendarItemForm';
import { CalendarItemRow } from './CalendarItemRow';

const MARKS_SHOWN = 3;

function dayLabel(iso: string, items: CalendarItem[]): string {
  if (items.length === 0) return `${longDate(iso)}, nothing scheduled`;
  return `${longDate(iso)}, ${items.length} ${items.length === 1 ? 'item' : 'items'}`;
}

export function Calendar({ today }: { today: string }) {
  const { calendar } = useWorkspace();
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState(monthOf(today));
  const [adding, setAdding] = useState(false);
  const byDate = new Map<string, CalendarItem[]>();
  for (const item of calendar) byDate.set(item.onDate, [...(byDate.get(item.onDate) ?? []), item]);
  const selectedItems = byDate.get(selected) ?? [];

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
                const classes = ['day', cell.inMonth ? '' : 'is-outside', cell.iso === today ? 'is-today' : '', cell.iso === selected ? 'is-selected' : ''];
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    class={classes.filter((name) => name !== '').join(' ')}
                    aria-label={dayLabel(cell.iso, items)}
                    aria-pressed={cell.iso === selected}
                    onClick={() => {
                      setSelected(cell.iso);
                      setAdding(false);
                    }}
                  >
                    <span class="day-number">{cell.day}</span>
                    <span class="day-marks" aria-hidden="true">
                      {items.slice(0, MARKS_SHOWN).map((item) => (
                        <span
                          key={item.id}
                          class={`mark mark-${item.kind}${item.doneAt !== null ? ' is-done' : ''}${item.kind === 'reminder' && item.doneAt === null && item.onDate <= today ? ' is-due' : ''}`}
                        />
                      ))}
                      {items.length > MARKS_SHOWN && <span class="mark-more">+{items.length - MARKS_SHOWN}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
          <p class="month-key">
            <span class="mark mark-event" aria-hidden="true" /> Event
            <span class="mark mark-reminder" aria-hidden="true" /> Reminder
            <span class="mark mark-reminder is-due" aria-hidden="true" /> Reminder due
          </p>
        </div>
        <div class="day-panel">
          <h3>
            {weekdayName(selected)}, {longDate(selected)}
          </h3>
          {selectedItems.length === 0 ? (
            <p class="empty">Nothing is scheduled for this day.</p>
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
