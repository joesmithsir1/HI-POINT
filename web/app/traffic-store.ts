import { useEffect, useState } from 'preact/hooks';
import type { Traffic } from '../../src/shared/api';
import { api } from './api';

let cached: Traffic | null = null;
let pending: Promise<Traffic | null> | null = null;

export function useTraffic(): { traffic: Traffic | null; failed: boolean } {
  const [state, setState] = useState({ traffic: cached, failed: false });
  useEffect(() => {
    if (cached !== null) return;
    pending ??= api<Traffic>('GET', '/api/traffic').then((result) => {
      cached = result.data;
      pending = null;
      return cached;
    });
    void pending.then((traffic) => setState({ traffic, failed: traffic === null }));
  }, []);
  return state;
}
