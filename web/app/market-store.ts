import { useEffect, useState } from 'preact/hooks';
import type { Market } from '../../src/shared/api';
import { api } from './api';

let cached: Market | null = null;
let pending: Promise<Market | null> | null = null;

export function useMarket(): { market: Market | null; failed: boolean } {
  const [market, setMarket] = useState(cached);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (cached !== null) return;
    pending ??= api<Market>('GET', '/api/market').then((result) => {
      cached = result.data;
      pending = null;
      return result.data;
    });
    void pending.then((result) => {
      setMarket(result);
      setFailed(result === null);
    });
  }, []);
  return { market, failed };
}
