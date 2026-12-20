export interface DayCell {
  iso: string;
  day: number;
  inMonth: boolean;
}

const LONG = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
const WEEKDAY = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' });
const MONTH = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const CLOCK = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' });

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function utc(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!));
}

export function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const date = utc(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}

export function monthOf(iso: string): { year: number; month: number } {
  const date = utc(iso);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

export function shiftMonth(year: number, month: number, by: number): { year: number; month: number } {
  const date = new Date(Date.UTC(year, month + by, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

export function monthGrid(year: number, month: number): DayCell[][] {
  const first = new Date(Date.UTC(year, month, 1));
  const start = addDays(toIso(first), -first.getUTCDay());
  const weeks: DayCell[][] = [];
  for (let week = 0; week < 6; week += 1) {
    const days: DayCell[] = [];
    for (let weekday = 0; weekday < 7; weekday += 1) {
      const iso = addDays(start, week * 7 + weekday);
      const date = utc(iso);
      days.push({ iso, day: date.getUTCDate(), inMonth: date.getUTCMonth() === month });
    }
    if (week > 3 && !days.some((day) => day.inMonth)) break;
    weeks.push(days);
  }
  return weeks;
}

export function longDate(iso: string): string {
  return LONG.format(utc(iso));
}

export function weekdayName(iso: string): string {
  return WEEKDAY.format(utc(iso));
}

export function monthTitle(year: number, month: number): string {
  return MONTH.format(new Date(Date.UTC(year, month, 1)));
}

export function monthYear(month: string): string {
  return monthTitle(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1);
}

export function clockLabel(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  return CLOCK.format(new Date(Date.UTC(2000, 0, 1, hours, minutes)));
}
