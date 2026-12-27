import { useEffect, useState } from 'preact/hooks';
import type { CityEvent, CityEvents } from '../../../src/shared/api';
import { eventsAhead, gamesAhead, soonest, type Ahead } from '../ahead';
import { api } from '../api';
import { longDate } from '../dates';
import { dayName } from '../greeting';
import { Link } from '../router';
import { useTeams } from '../teams-store';

const EVENTS_PATH = '/st-louis-events';

export function useAhead(today: string): Ahead[] {
  const { teams } = useTeams();
  const [found, setFound] = useState<CityEvent[]>([]);
  useEffect(() => {
    void api<CityEvents>('GET', '/api/city-events').then((result) => setFound(result.data?.events ?? []));
  }, []);
  return soonest(gamesAhead(teams ?? [], today), eventsAhead(found, today));
}

export function InStLouis({ today }: { today: string }) {
  const rows = useAhead(today);
  return (
    <section class="plate home-card" aria-labelledby="in-st-louis-title">
      <h2 id="in-st-louis-title">Around town</h2>
      <ul class="home-rows">
        {rows.map((row) => (
          <li key={row.key}>
            <time class="home-row-when" datetime={row.onDate} title={longDate(row.onDate)}>
              {dayName(row.onDate, today)}
            </time>
            <span class="home-row-title">{row.title}</span>
            <span class="home-row-detail">{row.detail}</span>
          </li>
        ))}
      </ul>
      <Link class="home-card-more" href={EVENTS_PATH}>
        Every event
      </Link>
    </section>
  );
}
