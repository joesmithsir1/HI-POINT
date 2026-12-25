import { useEffect, useState } from 'preact/hooks';
import type { StoreMatches } from '../../src/shared/api';
import { api } from './api';

let cached: StoreMatches | null = null;
let pending: Promise<StoreMatches | null> | null = null;

export function useStoreMatches(): { matches: StoreMatches | null; failed: boolean } {
  const [matches, setMatches] = useState(cached);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (cached !== null) return;
    pending ??= api<StoreMatches>('GET', '/api/store-matches').then((result) => {
      cached = result.ok ? result.data : null;
      pending = null;
      return cached;
    });
    void pending.then((result) => (result === null ? setFailed(true) : setMatches(result)));
  }, []);
  return { matches, failed };
}
