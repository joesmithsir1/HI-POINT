import { centralDate, centralTime, centralWeekday } from '../../shared/central-time';
import { useNow } from '../use-now';

export function MastheadClock() {
  const now = useNow();
  return (
    <div class="masthead-clock" role="group" aria-label="Date and time">
      <p class="masthead-date">
        {centralWeekday(now)}, {centralDate(now)}
      </p>
      <p class="masthead-time">
        {centralTime(now)} <span class="masthead-zone">Central time</span>
      </p>
    </div>
  );
}
