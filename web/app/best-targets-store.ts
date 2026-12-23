import { useEffect, useState } from 'preact/hooks';
import type { BestTargetsData } from '../../src/shared/api';
import { api } from './api';

let cached: BestTargetsData | null = null;
let pending: Promise<BestTargetsData | null> | null = null;

export function useBestTargets(): { found: BestTargetsData | null; failed: boolean } {
  const [found, setFound] = useState(cached);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (cached !== null) return;
    pending ??= api<BestTargetsData>('GET', '/api/best-targets').then((result) => {
      cached = result.ok ? result.data : null;
      pending = null;
      return cached;
    });
    void pending.then((result) => (result === null ? setFailed(true) : setFound(result)));
  }, []);
  return { found, failed };
}
