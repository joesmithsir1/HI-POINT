import { useEffect, useState } from 'preact/hooks';
import type { StoreSummary } from '../../src/shared/api';
import { api } from './api';

let cached: StoreSummary[] | null = null;
let pending: Promise<StoreSummary[] | null> | null = null;

export function useStores(wanted = true): StoreSummary[] | null {
  const [stores, setStores] = useState(cached);
  useEffect(() => {
    if (cached !== null || !wanted) return;
    pending ??= api<StoreSummary[]>('GET', '/api/stores').then((result) => {
      cached = result.data;
      pending = null;
      return cached;
    });
    void pending.then(setStores);
  }, [wanted]);
  return stores ?? cached;
}
