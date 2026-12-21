import type { DemographicArea, MeasureKey, UseRate, ZipArea } from '../../../src/shared/api';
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

export type MapChoice = { key: MeasureKey; label: string };

export const MAP_CHOICES: MapChoice[] = [
  { key: 'estimatedConsumers', label: 'All consumers' },
  ...ROUTES.map((route) => ({ key: ROUTE_FACTS[route].key, label: ROUTE_FACTS[route].products })),
  { key: 'consumersDaily', label: 'Daily or near-daily' },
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

export function percent(part: number, whole: number): string {
  return whole <= 0 ? '0%' : `${Math.round((part / whole) * 100)}%`;
}

export interface BandUse {
  band: AgeBand;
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
      currentUse,
      daily: bandRate(rates, band, (rate) => (rate.dailyUse / rate.currentUse) * 100)!,
      routes: { smoke: bandRate(rates, band, (rate) => rate.smoke)!, vape: bandRate(rates, band, (rate) => rate.vape)!, dab: bandRate(rates, band, (rate) => rate.dab)!, eat: bandRate(rates, band, (rate) => rate.eat)! },
    });
  }
  return uses;
}

export function topZips(zips: ZipArea[], key: SumKey, howMany: number): ZipArea[] {
  return [...zips].sort((a, b) => (b[key] ?? 0) - (a[key] ?? 0) || a.zip.localeCompare(b.zip)).slice(0, howMany);
}

export function consumerShare(zip: ZipArea, keys: BandKey[]): number {
  return zip.estimatedConsumers <= 0 ? 0 : keys.reduce((total, key) => total + (zip[key] ?? 0), 0) / zip.estimatedConsumers;
}

export function topByShare(zips: ZipArea[], keys: BandKey[], howMany: number): ZipArea[] {
  return [...zips].sort((a, b) => consumerShare(b, keys) - consumerShare(a, keys) || a.zip.localeCompare(b.zip)).slice(0, howMany);
}

function listed(parts: string[]): string {
  return parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

export interface Finding {
  id: string;
  title: string;
  text: string;
}

export function findings(zips: ZipArea[], rates: UseRate[], reach: Reach): Finding[] {
  const uses = bandUse(rates);
  const sum = totals(zips);
  if (uses.length === 0 || sum.estimatedConsumers <= 0) return [];
  const place = `the ${zips.length} zip codes ${reach.label.toLowerCase()} of the store`;
  const adultsOf = (band: AgeBand): number => zips.reduce((total, zip) => total + zip.adults21Plus * (zip[band.share] ?? 0), 0);
  const named = (key: SumKey): string => listed(topZips(zips, key, 3).map((zip) => `${zip.zip} (${rounded(zip[key] ?? 0)})`));
  const highest = (route: Route): BandUse => [...uses].sort((a, b) => b.routes[route] - a.routes[route])[0]!;
  const lowest = (route: Route): BandUse => [...uses].sort((a, b) => a.routes[route] - b.routes[route])[0]!;
  const whole = (value: number): string => `${Math.round(value)}%`;
  const ranked = [...ROUTES].sort((a, b) => sum[ROUTE_FACTS[b].key] - sum[ROUTE_FACTS[a].key]);
  const largest = [...AGE_BANDS].sort((a, b) => sum[b.key] - sum[a.key])[0]!;
  const leaders = uses
    .map((top) => ({ top, routes: ROUTES.filter((route) => highest(route) === top) }))
    .filter((entry) => entry.routes.length > 0)
    .map(
      ({ top, routes }): Finding => ({
        id: `leads:${top.band.key}`,
        title: `${listed(routes.map((route) => ROUTE_FACTS[route].products))}: highest among consumers aged ${top.band.label}`,
        text: `${routes.map((route) => `${whole(top.routes[route])} ${ROUTE_FACTS[route].verb}, against ${whole(lowest(route).routes[route])} of those aged ${lowest(route).band.label}`).join('. ')}. The most consumers aged ${top.band.label} live in ${named(top.band.key)}.`,
      }),
    );
  const YOUNG: BandKey[] = [AGE_BANDS[0]!.key];
  const OLDER: BandKey[] = AGE_BANDS.slice(2).map((band) => band.key);
  const shares = (keys: BandKey[]): string => listed(topByShare(zips, keys, 3).map((zip) => `${zip.zip} (${whole(consumerShare(zip, keys) * 100)})`));
  return [
    {
      id: 'products',
      title: `Most consumers ${ROUTE_FACTS[ranked[0]!].verb}`,
      text: `Of an estimated ${rounded(sum.estimatedConsumers)} adults who consume cannabis in a month in ${place}, about ${listed(
        ranked.map((route) => `${rounded(sum[ROUTE_FACTS[route].key])} ${ROUTE_FACTS[route].verb}`),
      )}. A consumer can do more than one.`,
    },
    {
      id: 'daily',
      title: `${percent(sum.consumersDaily, sum.estimatedConsumers)} of consumers use on 20 or more days a month`,
      text: `That is an estimated ${rounded(sum.consumersDaily)} of the ${rounded(sum.estimatedConsumers)} consumers in ${place}.`,
    },
    {
      id: 'age',
      title: `Adults aged ${largest.label} are the largest group of consumers`,
      text: `Adults aged ${largest.label} are ${percent(adultsOf(largest), sum.adults21Plus)} of adults 21 and older in ${place} and an estimated ${percent(sum[largest.key], sum.estimatedConsumers)} of its consumers, ${rounded(sum[largest.key])} people.`,
    },
    ...leaders,
    {
      id: 'where',
      title: 'Where the most consumers of each product live',
      text: `${ROUTES.map((route) => `${ROUTE_FACTS[route].products}: ${named(ROUTE_FACTS[route].key)}`).join('. ')}.`,
    },
    {
      id: 'youngest',
      title: 'Where consumers are youngest and oldest',
      text: `Consumers aged ${AGE_BANDS[0]!.label} are the largest share of consumers in ${shares(YOUNG)}. Consumers aged ${AGE_BANDS[2]!.label.split(' ')[0]} and older are the largest share in ${shares(OLDER)}.`,
    },
  ];
}
