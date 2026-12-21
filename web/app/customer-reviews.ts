import type { ReviewPoint, ReviewTone, StoreVoice } from '../../src/shared/api';
import { count } from './format';

export function negativeShare(store: StoreVoice): number {
  return store.reviewsRead === 0 ? 0 : store.negative / store.reviewsRead;
}

export function shareText(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}

export function barWidth(share: number, largest: number): number {
  return largest === 0 ? 0 : Math.max(2, Math.round((share / largest) * 100));
}

export function largestShare(stores: StoreVoice[]): number {
  return Math.max(0, ...stores.map(negativeShare));
}

export function negativeText(store: StoreVoice): string {
  return `${count(store.negative)} of ${count(store.reviewsRead)} (${shareText(negativeShare(store))})`;
}

export function mentionsText(point: ReviewPoint, tone: ReviewTone): string {
  if (point.mentions === null) return '';
  return `${count(point.mentions)} ${tone === 'praise' ? 'positive' : 'negative'} ${point.mentions === 1 ? 'mention' : 'mentions'}`;
}

export function voiceOf(stores: StoreVoice[], storeId: number): StoreVoice | undefined {
  return stores.find((store) => store.storeId === storeId);
}
