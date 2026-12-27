import { useEffect, useState } from 'preact/hooks';
import type { CompanyDirectory, CultivationStrains, CustomerReviews, EdibleValue, HeadToHead, MenuChanges, MenuFit, ReviewHistory, SaleMoves, StLouisMarket, TodaysPromotions } from '../../src/shared/api';
import { api } from './api';

function cachedResource<T>(path: string): (() => T | null) & { replace: (value: T) => void } {
  let cached: T | null = null;
  let pending: Promise<T | null> | null = null;
  const listeners = new Set<(value: T | null) => void>();
  const hook = (): T | null => {
    const [value, setValue] = useState(cached);
    useEffect(() => {
      listeners.add(setValue);
      if (cached === null) {
        pending ??= api<T>('GET', path).then((result) => {
          cached = result.data;
          pending = null;
          return cached;
        });
        void pending.then(setValue);
      }
      return () => listeners.delete(setValue);
    }, []);
    return value;
  };
  return Object.assign(hook, {
    replace(value: T): void {
      cached = value;
      for (const listener of listeners) listener(value);
    },
  });
}

export const useHeadToHead = cachedResource<HeadToHead[]>('/api/head-to-head');
export const useMenuFit = cachedResource<MenuFit>('/api/menu-fit');
export const useTodaysPromotions = cachedResource<TodaysPromotions>('/api/todays-promotions');
export const useEdibleValue = cachedResource<EdibleValue>('/api/edible-value');
export const useMenuChanges = cachedResource<MenuChanges>('/api/menu-changes');
export const useAllMenuChanges = cachedResource<MenuChanges>('/api/menu-changes?days=all');
export const useSaleMoves = cachedResource<SaleMoves[]>('/api/price-history/sales');
export const useReviews = cachedResource<ReviewHistory[]>('/api/reviews');
export const useCustomerReviews = cachedResource<CustomerReviews>('/api/customer-reviews');
export const useCultivationStrains = cachedResource<CultivationStrains>('/api/cultivation-strains');
export const useStLouisMarket = cachedResource<StLouisMarket>('/api/st-louis-market');
export const useCompanyDirectory = cachedResource<CompanyDirectory>('/api/companies');

let chosenStore: number | null = null;

export function chooseStore(id: number): void {
  chosenStore = id;
}

export function chosenStoreId(): number | null {
  return chosenStore;
}
