import { dayIndex, spanOf, WEEK } from '../../src/shared/store-hours';
import { clockLabel } from './dates';

const DAY_MINUTES = 24 * 60;
const HALF_DAY = 12 * 60;

function clock(minute: number): string {
  const time = minute % DAY_MINUTES;
  if (time === 0) return 'midnight';
  if (time === HALF_DAY) return 'noon';
  return clockLabel(`${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`).replace(':00', '');
}

export interface Door {
  open: boolean;
  now: string;
  today: string;
}

export function doorNow(hours: string[] | null, weekday: string, minute: number): Door | null {
  const today = dayIndex(weekday);
  if (hours === null || hours.length !== 7 || today === -1) return null;
  const span = spanOf(hours[today]!);
  const before = spanOf(hours[(today + 6) % 7]!);
  if (span === null) return null;
  const text = span === 'closed' ? 'Closed today' : span.closes - span.opens >= DAY_MINUTES ? 'Open 24 hours' : `${clock(span.opens)} to ${clock(span.closes)}`;
  if (before !== null && before !== 'closed' && minute < before.closes - DAY_MINUTES) return { open: true, now: `Open until ${clock(before.closes)}`, today: text };
  if (span !== 'closed' && minute >= span.opens && minute < span.closes) return { open: true, now: `Open until ${clock(span.closes)}`, today: text };
  if (span !== 'closed' && minute < span.opens) return { open: false, now: `Opens at ${clock(span.opens)}`, today: text };
  for (let ahead = 1; ahead <= 7; ahead += 1) {
    const day = (today + ahead) % 7;
    const next = spanOf(hours[day]!);
    if (next !== null && next !== 'closed') return { open: false, now: `Closed. Opens ${ahead === 1 ? 'tomorrow' : WEEK[day]} at ${clock(next.opens)}`, today: text };
  }
  return null;
}
