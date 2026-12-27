import { useEffect, useState } from 'preact/hooks';
import type { CityEvent, CityEvents } from '../../../src/shared/api';
import { eventsAhead, gamesAhead, soonest, type Ahead } from '../ahead';
import { api } from '../api';
import { useTeams } from '../teams-store';

export function useCityEvents(): CityEvent[] {
  const [found, setFound] = useState<CityEvent[]>([]);
  useEffect(() => {
    void api<CityEvents>('GET', '/api/city-events').then((result) => setFound(result.data?.events ?? []));
  }, []);
  return found;
}

export function useAhead(today: string): Ahead[] {
  const { teams } = useTeams();
  const found = useCityEvents();
  return soonest(gamesAhead(teams ?? [], today), eventsAhead(found, today));
}
