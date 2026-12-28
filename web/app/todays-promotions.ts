import type { HousePromotion, PromotedProduct, TodaysPromotions } from '../../src/shared/api';
import { clockLabel } from './dates';
import { runsOn } from './house-promotions';

export interface PromotionGroup {
  key: string;
  percent: number;
  brand: string;
  category: string;
  products: PromotedProduct[];
}

export function promotionGroups(products: PromotedProduct[], storeId: number, category: string): PromotionGroup[] {
  const groups = new Map<string, PromotionGroup>();
  for (const product of products) {
    if (product.storeId !== storeId || (category !== '' && product.category !== category)) continue;
    const key = JSON.stringify([product.percent, product.category, product.brand.toLowerCase()]);
    const group = groups.get(key) ?? { key, percent: product.percent, brand: product.brand, category: product.category, products: [] };
    group.products.push(product);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.products.length - a.products.length || b.percent - a.percent || a.brand.localeCompare(b.brand));
}

export const promotedCategories = (report: TodaysPromotions, order: readonly string[]): string[] => {
  const found = [...new Set(report.products.map((product) => product.category))];
  const place = (category: string): number => (order.includes(category) ? order.indexOf(category) : order.length);
  return found.sort((a, b) => place(a) - place(b) || a.localeCompare(b));
};

const minuteOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

export interface OfferToday {
  offer: HousePromotion;
  when: string;
  on: boolean;
}

export function offersToday(promotions: HousePromotion[], weekday: number, minute: number): { timed: OfferToday[]; always: HousePromotion[] } {
  const timed = promotions
    .filter((offer) => runsOn(offer, weekday))
    .map((offer): OfferToday => {
      if (offer.startsAt === '') return { offer, when: 'All day', on: true };
      const [from, to] = [minuteOf(offer.startsAt), minuteOf(offer.endsAt)];
      if (minute < from) return { offer, when: `Starts at ${clockLabel(offer.startsAt)}`, on: false };
      return minute <= to ? { offer, when: `On until ${clockLabel(offer.endsAt)}`, on: true } : { offer, when: `Ended at ${clockLabel(offer.endsAt)}`, on: false };
    })
    .sort((a, b) => Number(b.on) - Number(a.on));
  return { timed, always: promotions.filter((offer) => offer.days === '') };
}

export interface LargestCut {
  category: string;
  best: { storeId: number; percent: number; brand: string; products: number };
  ours: { percent: number; products: number } | null;
}

export function largestCuts(products: PromotedProduct[], homeId: number, order: readonly string[]): LargestCut[] {
  return order.flatMap((category): LargestCut[] => {
    const rows = products.filter((product) => product.category === category);
    if (rows.length === 0) return [];
    const percent = Math.max(...rows.map((row) => row.percent));
    const deepest = rows.filter((row) => row.percent === percent);
    const counted = (storeId: number): number => deepest.filter((row) => row.storeId === storeId).length;
    const storeId = [...new Set(deepest.map((row) => row.storeId))].sort((a, b) => counted(b) - counted(a) || a - b)[0]!;
    const mine = rows.filter((row) => row.storeId === homeId);
    const own = mine.length === 0 ? 0 : Math.max(...mine.map((row) => row.percent));
    return [
      {
        category,
        best: { storeId, percent, brand: deepest.find((row) => row.storeId === storeId)!.brand, products: counted(storeId) },
        ours: mine.length === 0 ? null : { percent: own, products: mine.filter((row) => row.percent === own).length },
      },
    ];
  });
}
