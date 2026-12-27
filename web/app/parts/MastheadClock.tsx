import { centralDate, centralTime, centralWeekday } from '../../shared/central-time';
import { useNow } from '../use-now';

export function MastheadClock() {
  const now = useNow();
  const [day, year] = centralDate(now).split(', ');
  return (
    <div class="masthead-clock" role="group" aria-label="Date and time">
      <p class="masthead-date">
        <span class="masthead-weekday">{centralWeekday(now)}, </span>
        {day}
        <span class="masthead-year">, {year}</span>
      </p>
      <p class="masthead-time">
        {centralTime(now)} <span class="masthead-zone">Central time</span>
      </p>
    </div>
  );
}
