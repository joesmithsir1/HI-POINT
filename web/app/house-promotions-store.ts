import { useEffect, useState } from 'preact/hooks';
import type { HousePromotionInput, HousePromotions } from '../../src/shared/api';
import { api } from './api';

let cached: HousePromotions | null = null;
let failed = false;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(report: HousePromotions | null): void {
  if (report !== null) cached = report;
  failed = report === null;
  for (const listener of listeners) listener();
}

async function write(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> {
  const result = await api<HousePromotions>(method, path, body);
  if (!result.ok || result.data === null) return false;
  set(result.data);
  return true;
}

export const addHousePromotion = (input: HousePromotionInput): Promise<boolean> => write('POST', '/api/house-promotions', input);
export const saveHousePromotion = (id: number, input: HousePromotionInput): Promise<boolean> => write('PATCH', `/api/house-promotions/${id}`, input);
export const removeHousePromotion = (id: number): Promise<boolean> => write('DELETE', `/api/house-promotions/${id}`);

export function useHousePromotions(): { report: HousePromotions | null; failed: boolean } {
  const [state, setState] = useState({ report: cached, failed });
  useEffect(() => {
    const update = (): void => setState({ report: cached, failed });
    listeners.add(update);
    update();
    if (cached === null) {
      pending ??= api<HousePromotions>('GET', '/api/house-promotions').then((result) => {
        pending = null;
        set(result.data);
      });
    }
    return () => {
      listeners.delete(update);
    };
  }, []);
  return state;
}
