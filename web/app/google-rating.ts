import type { StoreSummary } from '../../src/shared/api';
import { longDate } from './dates';
import { count } from './format';

type Rated = Pick<StoreSummary, 'googleRating' | 'googleReviewCount' | 'googleRatingOn'>;

export const asOf = (store: Pick<Rated, 'googleRatingOn'>): string => (store.googleRatingOn === null ? '' : `, as of ${longDate(store.googleRatingOn)}`);
export const starsText = (store: Rated): string => (store.googleRating === null ? 'Not stated' : `${store.googleRating.toFixed(1)} stars`);
export const ratingText = (store: Rated): string => (store.googleRating === null ? 'Not stated' : `${starsText(store)} from ${count(store.googleReviewCount ?? 0)} reviews${asOf(store)}`);
