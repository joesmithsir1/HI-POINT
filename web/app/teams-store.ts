import { useEffect, useState } from 'preact/hooks';
import type { Team } from '../../src/shared/api';
import { api } from './api';

let cached: Team[] | null = null;
let pending: Promise<Team[] | null> | null = null;

export function useTeams(): { teams: Team[] | null; failed: boolean } {
  const [teams, setTeams] = useState(cached);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (cached !== null) return;
    pending ??= api<Team[]>('GET', '/api/teams')
      .then((result) => result.data)
      .catch(() => null)
      .then((result) => {
        cached = result;
        pending = null;
        return result;
      });
    void pending.then((result) => (result === null ? setFailed(true) : setTeams(result)));
  }, []);
  return { teams, failed };
}
