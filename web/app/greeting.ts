import type { CalendarItem } from '../../src/shared/api';
import { skyWords, type Weather } from '../../src/shared/weather';
import { centralIsoDate, centralTime } from '../shared/central-time';
import { addDays, clockLabel, longDate, weekdayName } from './dates';
import { nextSunChange } from './sky';

const HOUR_OF = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hourCycle: 'h23' });
const LIKELY = 50;

export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? '';

export function hello(now: number, name: string): string {
  const hour = Number(HOUR_OF.format(new Date(now * 1000)));
  const part = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : 'evening';
  const first = firstName(name);
  return first === '' ? `Good ${part}` : `Good ${part}, ${first}`;
}

export function fallingAhead(weather: Weather, now: number): string | null {
  if (weather.falling !== null) return null;
  const hour = weather.hours.find((entry) => entry.at > now && entry.falling !== null && entry.chance >= LIKELY);
  return hour === undefined ? null : `${hour.words.charAt(0).toUpperCase()}${hour.words.slice(1)} likely around ${centralTime(hour.at).replace(':00', '')}.`;
}

export function outside(now: number, weather: Weather | null): { sky: string | null; ahead: string | null; sun: string } {
  const sun = nextSunChange(now);
  return {
    sky: weather === null ? null : `${skyWords(weather.tempF, weather)}.`,
    ahead: weather === null ? null : fallingAhead(weather, now),
    sun: `${sun.kind === 'sunset' ? 'Sunset' : 'Sunrise'} at ${centralTime(Math.round(sun.at / 60) * 60)}.`,
  };
}

export function dayAhead(calendar: CalendarItem[], today: string): string {
  const items = calendar.filter((item) => item.onDate === today && item.doneAt === null).sort((a, b) => (a.atTime ?? '').localeCompare(b.atTime ?? ''));
  const first = items[0];
  if (first === undefined) return 'Nothing on your calendar today.';
  const more = items.length - 1;
  return `On your calendar today: ${first.title}${first.atTime === null ? '' : ` at ${clockLabel(first.atTime)}`}${more === 0 ? '' : `, and ${more} more`}.`;
}

export function dayName(iso: string, today: string): string {
  if (iso === today) return 'Today';
  if (iso === addDays(today, 1)) return 'Tomorrow';
  return `${weekdayName(iso).slice(0, 3)}, ${longDate(iso).replace(/, \d{4}$/, '')}`;
}

export const dayOf = (seconds: number): string => centralIsoDate(seconds);
