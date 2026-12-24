import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { AreaEvent } from '../../../src/shared/api';
import { centralDate, centralIsoDate } from '../../shared/central-time';
import { calendarInput, countdown, daysUntil, facts, listEntry, monthsAhead, pinInput, split } from '../area-events';
import { useAreaEvents } from '../area-events-store';
import { addToEventsOfInterest, listAddText } from '../lists-store';
import { usePhone } from '../phone';
import { slugOf } from '../trail';
import { addCalendarItem } from '../workspace-store';
import { CityEvents } from './CityEvents';
import { AreaEventEditor, type EventEdit } from './AreaEventEditor';
import { PinButton } from './PinButton';
import { Screen, Screens, WhenClosed } from './Screens';

function EventCard({ event, today, onEdit }: { event: AreaEvent; today: string; onEdit: (event: AreaEvent) => void }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const days = daysUntil(event, today);
  const dated = calendarInput(event);

  async function toList(): Promise<void> {
    setBusy(true);
    const result = await addToEventsOfInterest(listEntry(event));
    setBusy(false);
    setStatus(listAddText(result));
  }

  async function toCalendar(): Promise<void> {
    if (dated === null) return;
    setBusy(true);
    const saved = await addCalendarItem(dated);
    setBusy(false);
    setStatus(saved ? 'Added to your calendar.' : 'This was not added. Try again.');
  }

  return (
    <li class="area-event">
      <details class="company-more">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          <span class="area-event-head">
            <span class="area-event-name">{event.name}</span>
            <span class="area-event-held">{event.held}</span>
            {days !== null && days >= 0 && <span class="area-event-count">{countdown(days)}</span>}
          </span>
        </summary>
        <div class="company-more-body">
          {event.about !== '' && <p>{event.about}</p>}
          <dl class="area-event-facts">
            {facts(event).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {event.link !== '' && (
            <p>
              <a class="area-event-link" href={event.link} target="_blank" rel="noreferrer noopener">
                Open the event page
              </a>
            </p>
          )}
          {event.source !== '' && <p class="company-source">Source: {event.source}</p>}
          {event.updatedAt !== null && (
            <p class="company-changed">
              Last changed by {event.updatedBy} on {centralDate(event.updatedAt)}.
            </p>
          )}
          <div class="area-event-actions">
            <button data-hint="Adds this event to your Events of interest list in the workspace" class="button button-small" type="button" disabled={busy} aria-label={`Add to events of interest: ${event.name}`} onClick={() => void toList()}>
              Add to my events
            </button>
            {dated !== null && (
              <button data-hint="Puts this event on your calendar on its first day" class="button button-small" type="button" disabled={busy} aria-label={`Put on the calendar: ${event.name}`} onClick={() => void toCalendar()}>
                Calendar
              </button>
            )}
            <PinButton item={pinInput(event)} />
            <button data-hint="Changes this event. The change is recorded with your name and the date" class="button button-small" type="button" aria-label={`Edit: ${event.name}`} onClick={() => onEdit(event)}>
              Edit
            </button>
          </div>
          <p class="area-event-status" role="status">
            {status}
          </p>
        </div>
      </details>
    </li>
  );
}

export function AreaEvents({ after }: { after?: ComponentChildren }) {
  const phone = usePhone();
  const { events, failed } = useAreaEvents();
  const [edit, setEdit] = useState<EventEdit | null>(null);
  const today = centralIsoDate(Math.floor(Date.now() / 1000));
  if (failed) return <p class="notice">The events did not load. Reload this page.</p>;
  if (events === null) return <p class="empty">Loading the events.</p>;
  const { upcoming, undated, past } = split(
    events.filter((event) => !event.cannabis),
    today,
  );
  const cannabis = split(
    events.filter((event) => event.cannabis),
    today,
  );
  const groups: Array<[string, AreaEvent[]]> = [
    ['Cannabis events', [...cannabis.upcoming, ...cannabis.undated, ...cannabis.past]],
    ['With a date, soonest first', upcoming],
    ['Held each year, date not yet published', undated],
    ['Already held', past],
  ];
  const dated = upcoming.length + cannabis.upcoming.length > 0;
  const withoutDate = undated.length + cannabis.undated.length;
  const monthsPlate = (
    <section class="plate plate-marked events-ahead" aria-labelledby="events-ahead-title">
      <h2 id="events-ahead-title">Dated events, the next 12 months</h2>
      <ol class="events-months">
        {monthsAhead(events, today, 12).map((entry) => (
          <li key={entry.month} class={entry.events.length > 0 ? 'has-events' : undefined}>
            <span class="events-month-name">{entry.label}</span>
            {entry.events.length === 0 ? (
              <span class="events-month-none">No dated events</span>
            ) : (
              entry.events.map((event) => (
                <span class="events-month-event" key={event.id}>
                  <span class="events-month-day">{event.day}</span> {event.name}
                </span>
              ))
            )}
          </li>
        ))}
      </ol>
      <p class="basis">Events with a published date, by the month they start. {withoutDate} more are not on it until their next dates are published.</p>
    </section>
  );
  const plate = (title: string, list: AreaEvent[]): ComponentChildren => (
    <section class="plate panel-kind" key={title} aria-label={title}>
      <h2>
        {title} <span class="area-event-total">{list.length}</span>
      </h2>
      <ul class="area-event-list">
        {list.map((event) => (
          <EventCard key={event.id} event={event} today={today} onEdit={(chosen) => setEdit({ kind: 'edit', event: chosen })} />
        ))}
      </ul>
    </section>
  );

  return (
    <div class="area-events">
      <WhenClosed>
        <div class="reference-tools">
          <p class="basis">
            {events.length} events, cannabis events included, are kept in full below, and the day-by-day list of what is on updates itself. Add any event to your workspace list or your calendar in one press.
          </p>
          <button data-hint="Adds an event to this list" class="button button-small" type="button" onClick={() => setEdit({ kind: 'new' })}>
            Add an event
          </button>
        </div>
      </WhenClosed>
      {!phone && <CityEvents today={today} />}
      {!phone && upcoming.length > 0 && monthsPlate}
      {events.length === 0 && <p class="empty">No events are listed yet.</p>}
      {phone ? (
        <Screens label="St. Louis events">
          <Screen id="what-is-on" title="What is on" detail="Day by day, updated daily">
            <CityEvents today={today} />
          </Screen>
          {dated && (
            <Screen id="months" title="Dated events" detail="The next 12 months">
              {monthsPlate}
            </Screen>
          )}
          {groups
            .filter(([, list]) => list.length > 0)
            .map(([title, list]) => (
              <Screen key={title} id={slugOf(title)} title={title} figure={String(list.length)} detail={list[0]!.name}>
                {plate(title, list)}
              </Screen>
            ))}
          {after}
        </Screens>
      ) : (
        <div class="reference-grid">
          {groups
            .filter(([, list]) => list.length > 0)
            .map(([title, list]) => plate(title, list))}
        </div>
      )}
      <AreaEventEditor edit={edit} onClose={() => setEdit(null)} />
    </div>
  );
}
