import { useEffect, useState } from 'preact/hooks';
import type { DealsReport } from '../../src/shared/api';
import { api } from './api';

let report: DealsReport | null = null;
let asked = false;
const listeners = new Set<() => void>();

export function useDeals(): DealsReport | null {
  const [value, setValue] = useState(report);
  useEffect(() => {
    const update = (): void => setValue(report);
    listeners.add(update);
    update();
    if (!asked) {
      asked = true;
      void api<DealsReport>('GET', '/api/deals').then((result) => {
        if (result.data === null) asked = false;
        report = result.data;
        for (const listener of listeners) listener();
      });
    }
    return () => {
      listeners.delete(update);
    };
  }, []);
  return value;
}
