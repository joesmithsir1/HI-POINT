import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { AreaEvent } from '../../../src/shared/api';
import { centralDate, centralIsoDate } from '../../shared/central-time';
import { byMonth, calendarInput, countdown, daysUntil, facts, listEntry, pinInput, split } from '../area-events';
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
            <span class="area-event-name">
              {event.name}
              {event.cannabis && <span class="area-event-cannabis">Cannabis</span>}
            </span>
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
  const { upcoming, undated, past } = split(events, today);
  const cannabisFirst = [...undated.filter((event) => event.cannabis), ...undated.filter((event) => !event.cannabis)];
  const list = (shown: AreaEvent[]): ComponentChildren => (
    <ul class="area-event-list">
      {shown.map((event) => (
        <EventCard key={event.id} event={event} today={today} onEdit={(chosen) => setEdit({ kind: 'edit', event: chosen })} />
      ))}
    </ul>
  );
  const comingUp = (
    <section class="plate panel-kind area-events-coming" aria-label="Coming up">
      <h2>Coming up</h2>
      {byMonth(upcoming, today).map((month) => (
        <div class="event-month" key={month.label}>
          <h3>{month.label}</h3>
          {list(month.events)}
        </div>
      ))}
    </section>
  );
  const waiting: Array<[string, AreaEvent[]]> = [
    ['No date announced yet', cannabisFirst],
    ['Already held', past],
  ];
  const later = waiting.filter(([, shown]) => shown.length > 0);

  return (
    <div class="area-events">
      <WhenClosed>
        <div class="reference-tools">
          <p class="basis">
            Cannabis events are marked. Open one to put it on your calendar or your list.
          </p>
          <button data-hint="Adds an event to this list" class="button button-small" type="button" onClick={() => setEdit({ kind: 'new' })}>
            Add an event
          </button>
        </div>
      </WhenClosed>
      {!phone && <CityEvents today={today} />}
      {events.length === 0 && <p class="empty">No events are listed yet.</p>}
      {phone ? (
        <Screens label="St. Louis events">
          <Screen id="what-is-on" title="What is on" detail="Day by day, updated daily">
            <CityEvents today={today} />
          </Screen>
          {upcoming.length > 0 && (
            <Screen id="coming-up" title="Coming up" detail={upcoming[0]!.name}>
              {comingUp}
            </Screen>
          )}
          {later.map(([title, shown]) => (
            <Screen key={title} id={slugOf(title)} title={title} detail={`${shown.length} events`}>
              <section class="plate panel-kind" aria-label={title}>
                <h2>{title}</h2>
                {list(shown)}
              </section>
            </Screen>
          ))}
          {after}
        </Screens>
      ) : (
        <>
          {upcoming.length > 0 && comingUp}
          {later.map(([title, shown]) => (
            <details class="plate company-more area-events-later" key={title}>
              <summary>
                <span class="company-more-mark" aria-hidden="true" />
                {title}: {shown.length}
              </summary>
              {list(shown)}
            </details>
          ))}
        </>
      )}
      <AreaEventEditor edit={edit} onClose={() => setEdit(null)} />
    </div>
  );
}
