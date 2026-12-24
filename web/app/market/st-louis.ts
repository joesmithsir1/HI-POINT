import type { MarketDispensary, MenuFit, StLouisMarket } from '../../../src/shared/api';
import { joined } from '../menu-fit';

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

const NAMED = 4;

export function brandAnswer(market: StLouisMarket): string {
  const missing = market.commonBrandsNotHere;
  const total = market.dispensariesRead;
  if (missing.length === 0) return `Hi-Pointe sells every brand that ${market.commonBrandDispensaries} or more of ${total} St. Louis dispensaries sell.`;
  if (missing.length > NAMED) return `Hi-Pointe does not sell ${missing.length} of the ${market.commonBrands.length} brands nearly every St. Louis dispensary sells.`;
  return `Nearly every St. Louis dispensary sells ${joined(missing)}. Hi-Pointe does not.`;
}

export function missingLines(market: StLouisMarket, fit: MenuFit | null): MenuFit['missing'] {
  const names = new Set(market.commonBrandsNotHere.map((brand) => brand.toLowerCase()));
  return (fit?.missing ?? []).filter((row) => names.has(row.brand.toLowerCase())).sort((a, b) => b.stores - a.stores).slice(0, NAMED);
}

export interface FlowerRange {
  weight: string;
  low: { price: number; product: string; soldAt: string };
  high: { price: number; product: string; soldAt: string };
  here: { from: number; to: number; left: number; width: number } | null;
}

export function flowerRanges(market: StLouisMarket): FlowerRange[] {
  return [...new Set(market.flowerPrices.map((price) => price.weight))].flatMap((weight): FlowerRange[] => {
    const prices = market.flowerPrices.filter((price) => price.weight === weight);
    const low = prices.find((price) => price.standing === 'lowest');
    const high = prices.find((price) => price.standing === 'highest');
    if (low === undefined || high === undefined || high.price <= low.price) return [];
    const ours = market.hiPointeFlower.find((row) => row.weight === weight);
    const at = (price: number): number => Math.min(100, Math.max(0, ((price - low.price) / (high.price - low.price)) * 100));
    return [{ weight, low, high, here: ours === undefined ? null : { from: ours.lowest, to: ours.highest, left: at(ours.lowest), width: Math.max(1.5, at(ours.highest) - at(ours.lowest)) } }];
  });
}

export function flowerAnswer(ranges: FlowerRange[]): { text: string; widest: FlowerRange | null } {
  const compared = ranges.filter((row) => row.here !== null);
  const above = compared.filter((row) => row.here!.from > row.low.price);
  const widest = [...above].sort((a, b) => b.here!.from / b.low.price - a.here!.from / a.low.price)[0] ?? null;
  if (compared.length === 0) return { text: 'What flower costs across St. Louis', widest };
  if (above.length === 0) return { text: 'Hi-Pointe has the lowest flower price in the area at every weight.', widest };
  return { text: `Hi-Pointe’s flower starts above the lowest price in the area at ${above.length === compared.length ? 'every weight' : `${above.length} of ${compared.length} weights`}.`, widest };
}
