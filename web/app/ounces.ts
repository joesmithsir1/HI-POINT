import type { MenuFit, MenuFitStore } from '../../src/shared/api';

export const OUNCE_BANDS = [
  { id: 'low', label: '$150 or less' },
  { id: 'middle', label: 'Over $150 to $200' },
  { id: 'high', label: 'Over $200' },
] as const;

export interface StoreOunces {
  store: MenuFitStore;
  bands: [number, number, number];
  all: number;
  lowest: number;
  highest: number;
}

export function bulkOff(bulk: MenuFit['bulk'], formWeight: string): number {
  const grams = Number(/, ([\d.]+) g$/.exec(formWeight)?.[1] ?? 0);
  return formWeight.startsWith('Whole flower') ? (bulk.find((offer) => offer.grams === grams)?.off ?? 0) : 0;
}

const OUNCE = 28;

export const ounceOff = (fit: Pick<MenuFit, 'bulk'>): number => fit.bulk.find((offer) => offer.grams === OUNCE)?.off ?? 0;

export function storeOunces(fit: Pick<MenuFit, 'stores' | 'ounces' | 'bulk'>): StoreOunces[] {
  return fit.stores
    .flatMap((store): StoreOunces[] => {
      const row = fit.ounces.find((each) => each.storeId === store.id);
      if (row === undefined) return [];
      const kept = store.isHiPointe ? 1 - ounceOff(fit) : 1;
      return [{ store, bands: [row.low, row.middle, row.high], all: row.low + row.middle + row.high, lowest: row.lowest * kept, highest: row.highest * kept }];
    })
    .sort((a, b) => b.bands[0] - a.bands[0] || a.lowest - b.lowest);
}
