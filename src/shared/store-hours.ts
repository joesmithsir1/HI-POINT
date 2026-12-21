export const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export interface Span {
  opens: number;
  closes: number;
}

const TIME = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i;

export function minutesOf(text: string): number | null {
  const match = TIME.exec(text.trim());
  if (match === null) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  return ((hour % 12) + (match[3]!.toUpperCase() === 'PM' ? 12 : 0)) * 60 + minute;
}

export function spanOf(text: string): Span | 'closed' | null {
  const value = text.trim();
  if (/^closed$/i.test(value)) return 'closed';
  if (/^open 24 hours$/i.test(value)) return { opens: 0, closes: 24 * 60 };
  const parts = value.split(/\s+to\s+/i);
  if (parts.length !== 2) return null;
  const opens = minutesOf(parts[0]!);
  const closes = minutesOf(parts[1]!);
  if (opens === null || closes === null) return null;
  return { opens, closes: closes <= opens ? closes + 24 * 60 : closes };
}

export function dayIndex(weekday: string): number {
  return WEEK.indexOf(weekday as (typeof WEEK)[number]);
}

export function openAt(hours: string[], weekday: string, minute: number): boolean | null {
  const today = dayIndex(weekday);
  if (today === -1 || hours.length !== 7) return null;
  const yesterday = (today + 6) % 7;
  const now = spanOf(hours[today]!);
  const before = spanOf(hours[yesterday]!);
  if (now === null) return null;
  if (now !== 'closed' && minute >= now.opens && minute < now.closes) return true;
  if (before !== null && before !== 'closed' && before.closes > 24 * 60 && minute < before.closes - 24 * 60) return true;
  return false;
}

export function closesLate(hours: string[], minute: number): boolean {
  return hours.some((day) => {
    const span = spanOf(day);
    return span !== null && span !== 'closed' && span.closes >= minute;
  });
}

export function opensEarly(hours: string[], minute: number): boolean {
  return hours.some((day) => {
    const span = spanOf(day);
    return span !== null && span !== 'closed' && span.opens <= minute;
  });
}

export function sameEveryDay(hours: string[]): boolean {
  return hours.length === 7 && hours.every((day) => day === hours[0]);
}
