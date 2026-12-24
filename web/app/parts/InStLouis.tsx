import { useEffect, useState } from 'preact/hooks';
import type { CityEvent, CityEvents } from '../../../src/shared/api';
import { eventsAhead, gamesAhead, type Ahead } from '../ahead';
import { api } from '../api';
import { longDate, weekdayName } from '../dates';
import { shortDate } from '../house-promotions';
import { Link } from '../router';
import { useTeams } from '../teams-store';

const EVENTS_PATH = '/st-louis-events';

function Rows({ title, rows }: { title: string; rows: Ahead[] }) {
  if (rows.length === 0) return null;
  return (
    <div>
      <h3>{title}</h3>
      <ul class="ahead">
        {rows.map((row) => (
          <li key={row.key}>
            <time datetime={row.onDate} title={longDate(row.onDate)}>
              <span>{weekdayName(row.onDate).slice(0, 3)}</span>
              {shortDate(row.onDate)}
            </time>
            <span class="ahead-title">{row.title}</span>
            <span class="ahead-detail">{row.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function useAhead(today: string): { games: Ahead[]; events: Ahead[]; ready: boolean } {
  const { teams } = useTeams();
  const [found, setFound] = useState<CityEvent[] | null>(null);
  useEffect(() => {
    void api<CityEvents>('GET', '/api/city-events').then((result) => setFound(result.data?.events ?? []));
  }, []);
  return { games: gamesAhead(teams ?? [], today), events: eventsAhead(found ?? [], today), ready: teams !== null && found !== null };
}

export function InStLouis({ today }: { today: string }) {
  const { games, events, ready } = useAhead(today);
  if (ready && games.length + events.length === 0) return null;
  return (
    <section class="plate in-st-louis" aria-labelledby="in-st-louis-title">
      <header class="section-plate-head">
        <h2 id="in-st-louis-title">Coming up in St. Louis</h2>
        <Link class="button button-small" href={EVENTS_PATH}>
          Every event
        </Link>
      </header>
      <div class="ahead-columns">
        <Rows title="Next home games" rows={games} />
        <Rows title="Near the store" rows={events} />
      </div>
    </section>
  );
}
