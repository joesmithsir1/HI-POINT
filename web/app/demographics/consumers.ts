import type { DemographicArea, UseRate, ZipArea } from '../../../src/shared/api';
import { AGE_BANDS, bandRate, ROUTES, type AgeBand, type BandKey, type Route } from '../../../src/shared/consumers';
import { count } from '../format';

export interface RouteFacts {
  key: 'consumersSmoke' | 'consumersVape' | 'consumersDab' | 'consumersEat';
  verb: string;
  products: string;
  noun: string;
}

export const ROUTE_FACTS: Record<Route, RouteFacts> = {
  smoke: { key: 'consumersSmoke', verb: 'smoke it', products: 'Flower and Pre-Rolls', noun: 'flower and pre-rolls' },
  vape: { key: 'consumersVape', verb: 'vape it', products: 'Vape', noun: 'vape products' },
  dab: { key: 'consumersDab', verb: 'dab it', products: 'Concentrates', noun: 'concentrates' },
  eat: { key: 'consumersEat', verb: 'eat it', products: 'Edibles', noun: 'edibles' },
};

export interface Reach {
  id: string;
  miles: number;
  label: string;
}

export const REACHES: Reach[] = [
  { id: '1', miles: 1, label: 'Within 1 mile' },
  { id: '2.5', miles: 2.5, label: 'Within 2.5 miles' },
  { id: '5', miles: 5, label: 'Within 5 miles' },
];

type Area = ZipArea | DemographicArea;

type SumKey = 'adults21Plus' | 'estimatedConsumers' | 'consumersDaily' | RouteFacts['key'] | BandKey;

const SUM_KEYS: SumKey[] = ['adults21Plus', 'estimatedConsumers', 'consumersDaily', ...ROUTES.map((route) => ROUTE_FACTS[route].key), ...AGE_BANDS.map((band) => band.key)];

export type Totals = Record<SumKey, number> & { areas: number };

export function within(zips: ZipArea[], miles: number): ZipArea[] {
  return zips.filter((zip) => zip.milesFromHiPointe <= miles);
}

export function totals(areas: Area[]): Totals {
  const sum = { areas: areas.length } as Totals;
  for (const key of SUM_KEYS) sum[key] = areas.reduce((total, area) => total + (area[key] ?? 0), 0);
  return sum;
}

export function rounded(value: number): string {
  return count(Math.round(value / 10) * 10);
}

export const roundedCount = (value: number): string => (value > 0 && value < 10 ? 'Under 10' : rounded(value));

export function percent(part: number, whole: number): string {
  return whole <= 0 ? '0%' : `${Math.round((part / whole) * 100)}%`;
}

export interface BandUse {
  band: AgeBand;
  part: number;
  currentUse: number;
  daily: number;
  routes: Record<Route, number>;
}

export function bandUse(rates: UseRate[]): BandUse[] {
  const uses: BandUse[] = [];
  for (const band of AGE_BANDS) {
    const currentUse = bandRate(rates, band, (rate) => rate.currentUse);
    if (currentUse === null) return [];
    uses.push({
      band,
      part: 1,
      currentUse,
      daily: bandRate(rates, band, (rate) => (rate.dailyUse / rate.currentUse) * 100)!,
      routes: { smoke: bandRate(rates, band, (rate) => rate.smoke)!, vape: bandRate(rates, band, (rate) => rate.vape)!, dab: bandRate(rates, band, (rate) => rate.dab)!, eat: bandRate(rates, band, (rate) => rate.eat)! },
    });
  }
  return uses;
}
