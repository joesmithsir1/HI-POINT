import type { CalendarInput, CityEvent, PinInput } from '../../src/shared/api';
import { longDate } from '../../src/shared/dates';
import { heldText, weekdayOf } from '../../src/shared/event-dates';
import type { ListEntry } from './area-events';
import { addDays } from './dates';

export const STRIP_DAYS = 14;
const LONG_RUN_DAYS = 7;

export type EventKind = 'all' | 'nearStore' | 'festival' | 'music' | 'food';

export const EVENT_KINDS: Array<{ id: EventKind; label: string }> = [
  { id: 'all', label: 'Every event' },
  { id: 'nearStore', label: 'Near the store' },
  { id: 'festival', label: 'Festivals' },
  { id: 'music', label: 'Music' },
  { id: 'food', label: 'Food and drink' },
];

export function ofKind(events: CityEvent[], kind: EventKind): CityEvent[] {
  return kind === 'all' ? events : events.filter((event) => event[kind]);
}

const daysLong = (event: CityEvent): number => Math.round((Date.parse(event.endsOn) - Date.parse(event.startsOn)) / 86_400_000) + 1;
export const isLongRun = (event: CityEvent): boolean => daysLong(event) > LONG_RUN_DAYS;
export const isOn = (event: CityEvent, day: string): boolean => event.startsOn <= day && event.endsOn >= day;

export interface StripDay {
  iso: string;
  weekday: string;
  day: string;
  count: number;
}

export function dayStrip(events: CityEvent[], today: string): StripDay[] {
  const short = events.filter((event) => !isLongRun(event));
  return Array.from({ length: STRIP_DAYS }, (_unused, step) => {
    const iso = addDays(today, step);
    return { iso, weekday: weekdayOf(iso).slice(0, 3), day: longDate(iso).replace(/^(\w{3})\w* (\d+),.*$/, '$1 $2'), count: short.filter((event) => isOn(event, iso)).length };
  });
}

export interface EventGroup {
  title: string;
  events: CityEvent[];
}

function weekEnd(today: string): string {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  return addDays(today, (7 - weekday) % 7);
}

export function eventGroups(events: CityEvent[], today: string): EventGroup[] {
  const sunday = weekEnd(today);
  const nextSunday = addDays(sunday, 7);
  const groups = new Map<string, CityEvent[]>();
  const put = (title: string, event: CityEvent): void => void groups.set(title, [...(groups.get(title) ?? []), event]);
  const short = events.filter((event) => !isLongRun(event));
  for (const event of short) {
    if (event.startsOn <= today) put(`Today, ${longDate(today)}`, event);
    else if (event.startsOn <= sunday) put(`Later this week, through ${longDate(sunday)}`, event);
    else if (event.startsOn <= nextSunday) put(`Next week, ${longDate(addDays(sunday, 1))} to ${longDate(nextSunday)}`, event);
    else put(`${event.startsOn.slice(0, 7) === nextSunday.slice(0, 7) ? 'Later in ' : ''}${longDate(event.startsOn).replace(/ \d+,/, '')}`, event);
  }
  const long = events.filter(isLongRun).sort((a, b) => a.endsOn.localeCompare(b.endsOn));
  for (const event of long) put('Running for more than a week', event);
  return [...groups].map(([title, list]) => ({ title, events: list }));
}

export function dayGroups(events: CityEvent[], day: string): EventGroup[] {
  const on = events.filter((event) => isOn(event, day));
  return [
    { title: `${weekdayOf(day)}, ${longDate(day)}`, events: on.filter((event) => !isLongRun(event)) },
    { title: 'Running for more than a week', events: on.filter(isLongRun) },
  ].filter((group) => group.events.length > 0);
}

export function whenText(event: CityEvent, today: string): string {
  if (isLongRun(event) && event.startsOn <= today) return `Open now, through ${longDate(event.endsOn)}`;
  return heldText(event.startsOn, event.endsOn, event.hours);
}

export function eventFinding(events: CityEvent[], today: string): string {
  const until = addDays(today, STRIP_DAYS - 1);
  const soon = events.filter((event) => !isLongRun(event) && event.startsOn <= until);
  if (soon.length === 0) return `No events are listed from ${longDate(today)} to ${longDate(until)}.`;
  const near = soon.filter((event) => event.nearStore).length;
  return `${soon.length} ${soon.length === 1 ? 'event is' : 'events are'} listed from ${longDate(today)} to ${longDate(until)}. ${near === 0 ? 'None are' : near === 1 ? '1 is' : `${near} are`} near the store.`;
}

export function cityListEntry(event: CityEvent): ListEntry {
  return { name: event.name, held: heldText(event.startsOn, event.endsOn, event.hours), place: event.place, attendance: '', audience: event.family ? 'Listed as a family event' : '', about: '', contact: '', link: event.link, note: event.cost === '' ? '' : `Cost: ${event.cost}` };
}

const clockOf = (hours: string): string | null => {
  const match = /^(\d{1,2}):(\d{2}) ([AP])M/.exec(hours);
  return match === null ? null : `${String((Number(match[1]) % 12) + (match[3] === 'P' ? 12 : 0)).padStart(2, '0')}:${match[2]}`;
};

export function cityCalendarInput(event: CityEvent, today: string): CalendarInput {
  const note = [heldText(event.startsOn, event.endsOn, event.hours), event.place, event.cost === '' ? '' : `Cost: ${event.cost}`].filter((part) => part !== '').join('. ');
  return { kind: 'event', title: event.name.slice(0, 200), onDate: event.startsOn < today ? today : event.startsOn, atTime: clockOf(event.hours), note: note.slice(0, 2000) };
}

export function cityPinInput(event: CityEvent): PinInput {
  return { itemKey: `city-event:${event.key}`.slice(0, 200), title: event.name.slice(0, 200), detail: [heldText(event.startsOn, event.endsOn, event.hours), event.place].filter((part) => part !== '').join('. ').slice(0, 1000), path: '/st-louis-events' };
}
