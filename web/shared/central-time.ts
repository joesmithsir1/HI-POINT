const ZONE = 'America/Chicago';
const DATE = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, month: 'long', day: 'numeric', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' });

export function centralDate(epochSeconds: number): string {
  return DATE.format(new Date(epochSeconds * 1000));
}

export function centralTime(epochSeconds: number): string {
  return TIME.format(new Date(epochSeconds * 1000));
}

export function centralDateTime(epochSeconds: number): string {
  return `${centralDate(epochSeconds)} at ${centralTime(epochSeconds)} Central`;
}
