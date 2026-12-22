import type { MarketDispensary } from '../../../src/shared/api';

export type MarketMeasure = 'promotion' | 'strains' | 'listings';

export const MEASURES: Array<{ id: MarketMeasure; label: string; column: string }> = [
  { id: 'promotion', label: 'Share of menu with a sale price', column: 'Share of the menu with a sale price' },
  { id: 'strains', label: 'Distinct flower strains', column: 'Distinct flower strains' },
  { id: 'listings', label: 'Products listed', column: 'Products listed' },
];

export function measureValue(dispensary: MarketDispensary, measure: MarketMeasure): number {
  if (measure === 'promotion') return dispensary.promotionPercent;
  return measure === 'strains' ? dispensary.flowerStrains : dispensary.listings;
}

export function measureText(dispensary: MarketDispensary, measure: MarketMeasure): string {
  const value = measureValue(dispensary, measure);
  return measure === 'promotion' ? `${value}%` : value.toLocaleString('en-US');
}

export function ranked(dispensaries: MarketDispensary[], measure: MarketMeasure, nearestOnly: boolean): MarketDispensary[] {
  return dispensaries
    .filter((dispensary) => !nearestOnly || dispensary.isHiPointe || dispensary.nearest)
    .sort((a, b) => measureValue(b, measure) - measureValue(a, measure) || a.name.localeCompare(b.name));
}

export function placeOf(dispensaries: MarketDispensary[], dispensary: MarketDispensary, measure: MarketMeasure): number {
  const value = measureValue(dispensary, measure);
  return 1 + dispensaries.filter((other) => measureValue(other, measure) > value).length;
}

export function ordinal(place: number): string {
  const tens = place % 100;
  if (tens >= 11 && tens <= 13) return `${place}th`;
  return `${place}${['th', 'st', 'nd', 'rd'][place % 10] ?? 'th'}`;
}

export function barShare(value: number, most: number): number {
  if (value <= 0 || most <= 0) return 0;
  return Math.max(1, Math.round((value / most) * 100));
}

export function discountRange(dispensary: MarketDispensary): string {
  if (dispensary.discountLowPercent === null || dispensary.discountHighPercent === null) return 'Not stated';
  if (dispensary.discountLowPercent === 0) return `Up to ${dispensary.discountHighPercent}% off`;
  return `${dispensary.discountLowPercent}% to ${dispensary.discountHighPercent}% off`;
}

export interface StoreName {
  storeName: string;
  ownershipGroup: string | null;
  dispensaries: number;
}

export function storeNames(dispensaries: MarketDispensary[]): StoreName[] {
  const found = new Map<string, StoreName>();
  for (const dispensary of dispensaries) {
    const entry = found.get(dispensary.storeName) ?? { storeName: dispensary.storeName, ownershipGroup: dispensary.ownershipGroup, dispensaries: 0 };
    entry.dispensaries += 1;
    found.set(dispensary.storeName, entry);
  }
  return [...found.values()].sort((a, b) => b.dispensaries - a.dispensaries || a.storeName.localeCompare(b.storeName));
}

export const NO_OWNERSHIP_RECORD = 'Not in the ownership records';

export function ownershipGroups(dispensaries: MarketDispensary[]): Array<{ group: string; dispensaries: number }> {
  const found = new Map<string, number>();
  for (const dispensary of dispensaries) {
    const group = dispensary.ownershipGroup ?? NO_OWNERSHIP_RECORD;
    found.set(group, (found.get(group) ?? 0) + 1);
  }
  return [...found.entries()]
    .map(([group, count]) => ({ group, dispensaries: count }))
    .sort((a, b) => Number(a.group === NO_OWNERSHIP_RECORD) - Number(b.group === NO_OWNERSHIP_RECORD) || b.dispensaries - a.dispensaries || a.group.localeCompare(b.group));
}

export function standingOf(dispensaries: MarketDispensary[], dispensary: MarketDispensary, measure: MarketMeasure): string {
  const place = `${ordinal(placeOf(dispensaries, dispensary, measure))} of ${dispensaries.length}`;
  if (measure === 'promotion') return `${dispensary.promotionPercent}% of its menu with a sale price, ${place.replace(' of ', ' highest of ')}`;
  return `${measureText(dispensary, measure)} ${measure === 'strains' ? 'distinct flower strains' : 'products listed'}, ${place}`;
}

export function hiPointeStanding(dispensaries: MarketDispensary[]): string {
  const home = dispensaries.find((dispensary) => dispensary.isHiPointe);
  if (home === undefined) return '';
  return MEASURES.map((measure) => standingOf(dispensaries, home, measure.id)).join('. ');
}
