import type { AreaEvent, CalendarInput, PinInput } from '../../src/shared/api';

export interface ListEntry {
  name: string;
  held: string;
  place: string;
  attendance: string;
  audience: string;
  about: string;
  contact: string;
  link: string;
  note: string;
}

export function inOrder(events: AreaEvent[]): AreaEvent[] {
  const dated = events.filter((event) => event.startsOn !== '').sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  return [...dated, ...events.filter((event) => event.startsOn === '')];
}

export function split(events: AreaEvent[], today: string): { upcoming: AreaEvent[]; undated: AreaEvent[]; past: AreaEvent[] } {
  const ordered = inOrder(events);
  return {
    upcoming: ordered.filter((event) => event.startsOn !== '' && (event.endsOn === '' ? event.startsOn : event.endsOn) >= today),
    undated: ordered.filter((event) => event.startsOn === ''),
    past: ordered.filter((event) => event.startsOn !== '' && (event.endsOn === '' ? event.startsOn : event.endsOn) < today),
  };
}

export function daysUntil(event: AreaEvent, today: string): number | null {
  if (event.startsOn === '') return null;
  return Math.round((Date.parse(`${event.startsOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

export function countdown(days: number | null): string {
  if (days === null) return 'Date not set';
  if (days < 0) return 'Started';
  if (days === 0) return 'Today';
  return days === 1 ? 'Tomorrow' : `In ${days} days`;
}

export function listEntry(event: AreaEvent): ListEntry {
  return {
    name: event.name,
    held: event.held,
    place: event.place,
    attendance: event.attendance,
    audience: event.audience,
    about: event.about,
    contact: event.organizer,
    link: event.link,
    note: event.cost === '' ? '' : `Cost: ${event.cost}`,
  };
}

export function calendarInput(event: AreaEvent): CalendarInput | null {
  if (event.startsOn === '') return null;
  const note = [event.held, event.place, event.cost === '' ? '' : `Cost: ${event.cost}`].filter((part) => part !== '').join('. ');
  return { kind: 'event', title: event.name.slice(0, 200), onDate: event.startsOn, atTime: null, note: note.slice(0, 2000) };
}

export function pinInput(event: AreaEvent): PinInput {
  return { itemKey: `area-event:${event.id}`, title: event.name.slice(0, 200), detail: [event.held, event.place].filter((part) => part !== '').join('. ').slice(0, 1000), path: '/' };
}

export function facts(event: AreaEvent): Array<[string, string]> {
  const rows: Array<[string, string]> = [
    ['Where', event.place],
    ['Attendance', event.attendance],
    ['Who attends', event.audience],
    ['Organizer', event.organizer],
    ['Cost', event.cost],
  ];
  return rows.filter(([, value]) => value !== '');
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface MonthAhead {
  month: string;
  label: string;
  events: Array<{ id: number; name: string; day: number }>;
}

export function monthsAhead(events: AreaEvent[], today: string, months: number): MonthAhead[] {
  const [year, month] = today.split('-').map(Number) as [number, number];
  return Array.from({ length: months }, (_, step) => {
    const index = month - 1 + step;
    const key = `${year + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
    const inMonth = events
      .filter((event) => event.startsOn !== '' && event.startsOn.slice(0, 7) === key && (event.endsOn === '' ? event.startsOn : event.endsOn) >= today)
      .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
      .map((event) => ({ id: event.id, name: event.name, day: Number(event.startsOn.slice(8, 10)) }));
    return { month: key, label: `${MONTH_NAMES[index % 12]} ${year + Math.floor(index / 12)}`, events: inMonth };
  });
}
