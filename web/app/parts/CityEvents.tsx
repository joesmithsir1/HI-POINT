import { useEffect, useState } from 'preact/hooks';
import type { CityEvent, CityEvents as Report } from '../../../src/shared/api';
import { api } from '../api';
import { cityCalendarInput, cityListEntry, cityPinInput, dayGroups, dayStrip, EVENT_KINDS, eventFinding, eventGroups, ofKind, whenText, type EventKind } from '../city-events';
import { longDate } from '../dates';
import { addToEventsOfInterest, listAddText } from '../lists-store';
import { addCalendarItem } from '../workspace-store';
import { Choices } from './Choices';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

const STEP = 8;

function EventRow({ event, today }: { event: CityEvent; today: string }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function toList(): Promise<void> {
    setBusy(true);
    const result = await addToEventsOfInterest(cityListEntry(event));
    setBusy(false);
    setStatus(listAddText(result));
  }

  async function toCalendar(): Promise<void> {
    setBusy(true);
    const saved = await addCalendarItem(cityCalendarInput(event, today));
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
            <span class="area-event-held">
              {whenText(event, today)}
              {event.repeats && '. Also on later dates'}
            </span>
            {(event.place !== '' || event.cost !== '') && <span class="area-event-held">{[event.place, event.cost].filter((part) => part !== '').join('. ')}</span>}
            {(event.nearStore || event.family) && (
              <span class="city-event-marks">
                {event.nearStore && <span class="is-near">Near the store</span>}
                {event.family && <span>Listed as a family event</span>}
              </span>
            )}
          </span>
        </summary>
        <div class="company-more-body">
          <p>
            <a class="area-event-link" href={event.link} target="_blank" rel="noreferrer noopener">
              Open the event page
            </a>
          </p>
          <div class="area-event-actions">
            <button data-hint="Adds this event to your Events of interest list in the workspace" class="button button-small" type="button" disabled={busy} aria-label={`Add to events of interest: ${event.name}`} onClick={() => void toList()}>
              Add to my events
            </button>
            <button data-hint="Puts this event on your calendar" class="button button-small" type="button" disabled={busy} aria-label={`Put on the calendar: ${event.name}`} onClick={() => void toCalendar()}>
              Calendar
            </button>
            <PinButton item={cityPinInput(event)} />
          </div>
          <p class="area-event-status" role="status">
            {status}
          </p>
        </div>
      </details>
    </li>
  );
}

function Group({ title, events, today }: { title: string; events: CityEvent[]; today: string }) {
  const [most, setMost] = useState(STEP);
  return (
    <section class="city-event-group" aria-label={title}>
      <h3>
        {title} <span class="area-event-total">{events.length}</span>
      </h3>
      <ul class="area-event-list">
        {events.slice(0, most).map((event) => (
          <EventRow key={event.key} event={event} today={today} />
        ))}
      </ul>
      {events.length > most && (
        <button data-hint="Lists more of these events" type="button" class="button button-small" onClick={() => setMost(events.length)}>
          Show {events.length - most} more
        </button>
      )}
    </section>
  );
}

export function CityEvents({ today }: { today: string }) {
  const [report, setReport] = useState<Report | null>(null);
  const [failed, setFailed] = useState(false);
  const [kind, setKind] = useState<EventKind>('all');
  const [day, setDay] = useState<string | null>(null);

  useEffect(() => {
    void api<Report>('GET', '/api/city-events').then((result) => {
      setReport(result.data);
      setFailed(!result.ok || result.data === null);
    });
  }, []);

  const shown = ofKind(report?.events ?? [], kind);
  const strip = dayStrip(shown, today);
  const most = Math.max(1, ...strip.map((each) => each.count));
  const groups = day === null ? eventGroups(shown, today) : dayGroups(shown, day);

  return (
    <section class="plate plate-marked city-events" aria-labelledby="city-events-title">
      <h2 id="city-events-title">What is on in St. Louis</h2>
      {failed && <p class="notice">The events did not load. Reload this page.</p>}
      {report === null && !failed && <p class="empty">Loading the events.</p>}
      {report !== null && report.events.length === 0 && <p class="empty">Events show here after the first daily update.</p>}
      {report !== null && report.events.length > 0 && (
        <>
          <p class="edible-finding">{eventFinding(report.events, today)}</p>
          <Choices label="Kind of event" id="city-event-kind" choices={EVENT_KINDS} chosen={kind} onChoose={setKind} />
          <h3 id="city-strip-title">Events on each of the next 14 days</h3>
          <div class="city-strip" role="group" aria-labelledby="city-strip-title">
            {strip.map((each) => (
              <button key={each.iso} type="button" class="city-day" aria-pressed={day === each.iso} aria-label={`${longDate(each.iso)}: ${each.count} ${each.count === 1 ? 'event' : 'events'}`} disabled={each.count === 0} onClick={() => setDay(day === each.iso ? null : each.iso)}>
                <span class="city-day-bar" aria-hidden="true">
                  <span style={{ height: `${(each.count / most) * 100}%` }} />
                </span>
                <span class="city-day-count">{each.count}</span>
                <span class="city-day-name">{each.weekday}</span>
                <span class="city-day-date">{each.day}</span>
              </button>
            ))}
          </div>
          <p class="basis">Press a day to list only that day. Press it again for every date. An event that repeats is counted on its next date only, and events that run for more than a week are not counted.</p>
          <Exportable
            title="St. Louis events"
            note="Dates, hours, places and costs as listed by Explore St. Louis and Forest Park Forever."
            rows={async () => ({
              headers: ['Event', 'When', 'Also on later dates', 'Place', 'Near the store', 'Cost', 'Event page'],
              rows: groups.flatMap((group) => group.events).map((event) => [event.name, whenText(event, today), event.repeats ? 'Yes' : 'No', event.place, event.nearStore ? 'Yes' : 'No', event.cost, event.link]),
            })}
          >
            <div class="city-event-groups">
              {groups.map((group) => (
                <Group key={`${kind}:${group.title}`} title={group.title} events={group.events} today={today} />
              ))}
            </div>
          </Exportable>
          {groups.length === 0 && <p class="empty">No events of this kind are listed.</p>}
          <p class="basis">
            Listed by Explore St. Louis and Forest Park Forever, read {report.readOn === null ? '' : longDate(report.readOn)}. Near the store means in Forest Park, Dogtown or the Hi-Pointe neighborhood.
          </p>
        </>
      )}
    </section>
  );
}
