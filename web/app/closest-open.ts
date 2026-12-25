import type { CustomerGroups, RivalHours, StoreMatches } from '../../src/shared/api';
import { spanOf } from '../../src/shared/store-hours';
import { milesBetween, TARGET_GROUPS, type ZipDemand } from './best-targets';
import { GROUP_CATEGORIES, type GroupCategory } from './customer-groups';
import { consumersOf, rivalsToBeat, type BuyerPick, type HomeSpot } from './store-to-beat';
import { lowerForm, standingDiscount } from './target-moves';

export const OPEN_FROM = 8;
export const OPEN_TO = 24;
const HALF = 30;

export interface HomePoint {
  people: number;
  ours: number;
  others: number[];
}

export interface OpenHour {
  hour: number;
  open: boolean;
  people: number;
  others: number;
}

export function homePoints(zips: ZipDemand[], spots: Record<string, HomeSpot[]>, home: [number, number], rivals: RivalHours[]): HomePoint[] {
  const ids = TARGET_GROUPS.map((group) => group.id);
  return zips.flatMap((zip) => {
    const mine = spots[zip.zip.zip] ?? [];
    const people = consumersOf(zip, ids) / Math.max(1, mine.length);
    return mine.map((spot): HomePoint => ({ people, ours: milesBetween(spot.at, home), others: rivals.map((rival) => milesBetween(spot.at, [rival.longitude, rival.latitude])) }));
  });
}

function openAt(hours: string[], day: number, minute: number): boolean {
  const span = spanOf(hours[day] ?? '');
  return span !== null && span !== 'closed' && span.opens <= minute && span.closes > minute;
}

export function closestByHour(points: HomePoint[], rivals: RivalHours[], own: string[], day: number): OpenHour[] {
  return Array.from({ length: OPEN_TO - OPEN_FROM }, (_unused, index): OpenHour => {
    const hour = OPEN_FROM + index;
    const minute = hour * 60 + HALF;
    const open = rivals.flatMap((rival, place) => (openAt(rival.hours, day, minute) ? [place] : []));
    const people = points.reduce((sum, point) => (open.every((place) => point.others[place]! > point.ours) ? sum + point.people : sum), 0);
    return { hour, open: openAt(own, day, minute), people, others: open.length };
  });
}

export interface FirstPrice {
  category: GroupCategory;
  product: string;
  price: number;
  lowest: number;
  stores: number[];
  spend: number;
}

export function pricesFor(matches: StoreMatches, groups: CustomerGroups, zips: ZipDemand[], spots: Record<string, HomeSpot[]>, pick: BuyerPick, farther: number): FirstPrice[] {
  const near = new Map(rivalsToBeat(zips, spots, pick, farther).flatMap((rival) => (rival.place.storeId === null ? [] : [[rival.place.storeId, rival.spend] as const])));
  const found = new Map<string, FirstPrice>();
  for (const row of matches.lower) {
    const price = row.price * (1 - standingDiscount(groups, row.formWeight));
    if (row.category !== pick.category || !near.has(row.storeId) || price - row.theirs <= 1) continue;
    const product = `${row.brand}, ${lowerForm(row.formWeight)}`;
    const key = `${product} ${price}`;
    const line = found.get(key) ?? { category: pick.category, product, price, lowest: Infinity, stores: [], spend: 0 };
    if (line.stores.includes(row.storeId)) continue;
    found.set(key, { ...line, lowest: Math.min(line.lowest, row.theirs), stores: [...line.stores, row.storeId], spend: line.spend + near.get(row.storeId)! });
  }
  return [...found.values()].sort((a, b) => b.spend - a.spend || b.price - b.lowest - (a.price - a.lowest));
}

export const firstPrices = (matches: StoreMatches, groups: CustomerGroups, zips: ZipDemand[], spots: Record<string, HomeSpot[]>, farther: number): FirstPrice[] =>
  GROUP_CATEGORIES.flatMap((category) => pricesFor(matches, groups, zips, spots, { who: 'all', age: 'all', category }, farther).slice(0, 1));
