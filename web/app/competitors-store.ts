import { useEffect, useState } from 'preact/hooks';
import type { CompanyDirectory, CultivationStrains, CustomerReviews, HeadToHead, ReviewHistory, StLouisMarket } from '../../src/shared/api';
import { api } from './api';

function cachedResource<T>(path: string): () => T | null {
  let cached: T | null = null;
  let pending: Promise<T | null> | null = null;
  return () => {
    const [value, setValue] = useState(cached);
    useEffect(() => {
      if (cached !== null) return;
      pending ??= api<T>('GET', path).then((result) => {
        cached = result.data;
        pending = null;
        return cached;
      });
      void pending.then(setValue);
    }, []);
    return value;
  };
}

export const useHeadToHead = cachedResource<HeadToHead[]>('/api/head-to-head');
export const useReviews = cachedResource<ReviewHistory[]>('/api/reviews');
export const useCustomerReviews = cachedResource<CustomerReviews>('/api/customer-reviews');
export const useCultivationStrains = cachedResource<CultivationStrains>('/api/cultivation-strains');
export const useStLouisMarket = cachedResource<StLouisMarket>('/api/st-louis-market');
export const useCompanyDirectory = cachedResource<CompanyDirectory>('/api/companies');

let chosenCompetitor: string | null = null;

export function chooseCompetitor(name: string): void {
  chosenCompetitor = name;
}

export function chosenCompetitorName(): string | null {
  return chosenCompetitor;
}
