const ZONE = 'America/Chicago';
const DATE = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, month: 'long', day: 'numeric', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' });
const WEEKDAY = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, weekday: 'long' });
const ISO_PARTS = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

export function centralDate(epochSeconds: number): string {
  return DATE.format(new Date(epochSeconds * 1000));
}

export function centralTime(epochSeconds: number): string {
  return TIME.format(new Date(epochSeconds * 1000));
}

export function centralDateTime(epochSeconds: number): string {
  return `${centralDate(epochSeconds)} at ${centralTime(epochSeconds)} Central`;
}

export function centralWeekday(epochSeconds: number): string {
  return WEEKDAY.format(new Date(epochSeconds * 1000));
}

export function centralIsoDate(epochSeconds: number): string {
  const parts = new Map(ISO_PARTS.formatToParts(new Date(epochSeconds * 1000)).map((part) => [part.type, part.value]));
  return `${parts.get('year')}-${parts.get('month')}-${parts.get('day')}`;
}

const MINUTE = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });

export function centralMinute(epochSeconds: number): number {
  const parts = new Map(MINUTE.formatToParts(new Date(epochSeconds * 1000)).map((part) => [part.type, Number(part.value)]));
  return parts.get('hour')! * 60 + parts.get('minute')!;
}
