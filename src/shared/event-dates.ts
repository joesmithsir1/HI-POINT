import { longDate } from './dates';

const WEEKDAY = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' });

export function weekdayOf(iso: string): string {
  return WEEKDAY.format(new Date(`${iso}T00:00:00Z`));
}

export function heldText(startsOn: string, endsOn: string, hours: string): string {
  const time = hours === '' ? '' : `, ${hours}`;
  if (endsOn === '' || endsOn === startsOn) return `${weekdayOf(startsOn)}, ${longDate(startsOn)}${time}`;
  const start = startsOn.slice(0, 4) === endsOn.slice(0, 4) ? longDate(startsOn).replace(/, \d{4}$/, '') : longDate(startsOn);
  return `${weekdayOf(startsOn)}, ${start} to ${weekdayOf(endsOn)}, ${longDate(endsOn)}${time}`;
}
