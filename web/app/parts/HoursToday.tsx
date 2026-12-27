import { centralMinute, centralWeekday } from '../../shared/central-time';
import { useMenuFit } from '../competitors-store';
import { doorNow } from '../door';
import { useNow } from '../use-now';

export function HoursToday({ storeId, short }: { storeId?: number; short?: boolean }) {
  const now = useNow();
  const fit = useMenuFit();
  const store = fit?.stores.find((each) => (storeId === undefined ? each.isHiPointe : each.id === storeId));
  if (store === undefined) return null;
  const weekday = centralWeekday(now);
  const door = doorNow(store.hours, weekday, centralMinute(now));
  if (door === null) return short === true ? null : <p class="hours-today">The hours of this store are not known.</p>;
  return (
    <p class={`hours-today${door.open ? ' is-open' : ''}`}>
      <strong>{door.now}</strong>
      {short !== true && (
        <span>
          {weekday} hours: {door.today}
        </span>
      )}
    </p>
  );
}
