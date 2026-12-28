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

const MONTH = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });

export function byMonth(upcoming: AreaEvent[], today: string): Array<{ label: string; events: AreaEvent[] }> {
  const months = new Map<string, AreaEvent[]>();
  for (const event of upcoming) {
    const label = MONTH.format(new Date(`${event.startsOn < today ? today : event.startsOn}T00:00:00Z`));
    months.set(label, [...(months.get(label) ?? []), event]);
  }
  return [...months].map(([label, events]) => ({ label, events }));
}
