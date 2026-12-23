import type { StoreSummary } from '../../src/shared/api';
import { longDate } from './dates';
import { count } from './format';

type Rated = Pick<StoreSummary, 'googleRating' | 'googleReviewCount' | 'googleRatingOn'>;

export const asOf = (store: Pick<Rated, 'googleRatingOn'>): string => (store.googleRatingOn === null ? '' : `, as of ${longDate(store.googleRatingOn)}`);
export const starsText = (store: Rated): string => (store.googleRating === null ? 'Not stated' : `${store.googleRating.toFixed(1)} stars`);
export const ratingText = (store: Rated): string => (store.googleRating === null ? 'Not stated' : `${starsText(store)} from ${count(store.googleReviewCount ?? 0)} reviews${asOf(store)}`);

export interface RatingRange {
  stores: number;
  text: string;
  asOf: string;
}

export function ratingRange(stores: Rated[]): RatingRange | null {
  const rated = stores.filter((store) => store.googleRating !== null && store.googleRatingOn !== null);
  if (rated.length === 0) return null;
  const [low, high] = [Math.min(...rated.map((store) => store.googleRating!)), Math.max(...rated.map((store) => store.googleRating!))];
  return { stores: rated.length, text: low === high ? `${low.toFixed(1)} stars` : `${low.toFixed(1)} to ${high.toFixed(1)} stars`, asOf: rated.map((store) => store.googleRatingOn!).sort()[0]! };
}
