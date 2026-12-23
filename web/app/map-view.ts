import type { Demographics, Traffic, TrafficCount } from '../../src/shared/api';
import { elsewhereIn, gainIn, milesBetween, shareOf, spentIn, TARGET_GROUPS, MIDDLE, type ZipDemand } from './best-targets';
import { dollars, roughly, sumOf } from './customer-groups';
import { rounded } from './demographics/consumers';
import type { Camera } from './map3d/camera';
import type { GroundIndex, Point } from './map3d/ground';
import { toMeters } from './map3d/ground';
import type { MapMark } from './map3d/labels';
import type { TrafficLine } from './map3d/scene';

export type MapValue = 'gain' | 'elsewhere' | 'consumers' | 'income' | 'none';

export const MAP_VALUES: Array<{ id: MapValue; label: string; about: string }> = [
  { id: 'gain', label: 'Sales Hi-Pointe could gain', about: 'Added sales a month at Hi-Pointe if its prices were 10% lower, after the lower price.' },
  { id: 'elsewhere', label: 'Spent at other dispensaries', about: 'What the people who live there spend on cannabis each month at stores other than Hi-Pointe.' },
  { id: 'consumers', label: 'Cannabis consumers', about: 'Estimated adults 21 and older who live there and consumed cannabis in the past month.' },
  { id: 'income', label: 'Household income', about: 'Median household income, from the U.S. Census Bureau.' },
  { id: 'none', label: 'No figures', about: 'The map alone.' },
];

export const EVERYONE = 'everyone';
export const GROUP_PICKS = [{ id: EVERYONE, name: 'Everyone' }, ...TARGET_GROUPS.map(({ id, name }) => ({ id, name }))];
export const groupAsked = (search: string): string => GROUP_PICKS.find((each) => each.id === new URLSearchParams(search).get('who'))?.id ?? EVERYONE;
export const idsOf = (pick: string): string[] => (pick === EVERYONE ? TARGET_GROUPS.map((group) => group.id) : [pick]);

export function valueOf(zip: ZipDemand, value: MapValue, pick: string): number {
  const ids = idsOf(pick);
  if (value === 'gain') return gainIn(zip, ids);
  if (value === 'elsewhere') return elsewhereIn(zip, ids);
  if (value === 'consumers') return sumOf(ids.map((id) => zip.consumers[id]!));
  return value === 'income' ? (zip.zip.medianHouseholdIncome ?? 0) : 0;
}

export const amountText = (value: MapValue, amount: number): string => (value === 'consumers' ? rounded(amount) : value === 'none' ? '' : value === 'gain' ? roughly(amount) : dollars(amount));
export const valueText = (value: MapValue, zip: ZipDemand, pick: string): string => amountText(value, valueOf(zip, value, pick));
export const estimatedSales = (zips: ZipDemand[]): number => sumOf(zips.map((zip) => spentIn(zip, idsOf(EVERYONE)) * shareOf(zip, MIDDLE)));

export interface ZipFacts {
  zip: string;
  miles: number;
  nearest: number;
  rank: number;
  consumers: number;
  spent: number;
  share: number;
  gain: number;
  income: number | null;
  groups: Array<{ name: string; gain: number }>;
}

export function zipFacts(zips: ZipDemand[], zip: string): ZipFacts | null {
  const found = zips.find((each) => each.zip.zip === zip);
  if (found === undefined) return null;
  const all = idsOf(EVERYONE);
  const gain = gainIn(found, all);
  return {
    zip,
    miles: found.ours,
    nearest: Math.min(...found.others),
    rank: zips.filter((each) => gainIn(each, all) > gain).length + 1,
    consumers: sumOf(all.map((id) => found.consumers[id]!)),
    spent: spentIn(found, all),
    share: shareOf(found, MIDDLE),
    gain,
    income: found.zip.medianHouseholdIncome,
    groups: TARGET_GROUPS.map((group) => ({ name: group.name, gain: gainIn(found, [group.id]) }))
      .sort((a, b) => b.gain - a.gain)
      .slice(0, 3),
  };
}

export interface StoreSpot {
  id: string;
  name: string;
  address: string;
  kind: 'own' | 'tracked' | 'store';
  x: number;
  y: number;
  miles: number;
}

const BUILDING = { x: -14, y: 0 };

const clean = (name: string): string => name.split(/[;,]/)[0]!.trim();

export function storeSpots(index: Pick<GroundIndex, 'home' | 'metersPerDegree'>, data: Demographics): StoreSpot[] {
  const at = (longitude: number, latitude: number): { x: number; y: number } => {
    const [x, y] = toMeters(index, longitude, latitude);
    return { x, y };
  };
  return [
    ...data.stores.map((store): StoreSpot => ({ id: `store:${store.id}`, name: store.name, address: '', kind: store.isHiPointe ? 'own' : 'tracked', ...(store.isHiPointe ? BUILDING : at(store.longitude, store.latitude)), miles: store.miles })),
    ...data.dispensaries.map((store): StoreSpot => {
      const home = data.stores.find((each) => each.isHiPointe)!;
      return { id: `dispensary:${store.license}`, name: clean(store.name), address: `${store.address}, ${store.city} ${store.zip}`, kind: 'store', ...at(store.longitude, store.latitude), miles: milesBetween([store.longitude, store.latitude], [home.longitude, home.latitude]) };
    }),
  ];
}

export const countKey = (count: Pick<TrafficCount, 'road' | 'stretch'>): string => `${count.road}|${count.stretch}`;

export function trafficLines(index: Pick<GroundIndex, 'counted'>, traffic: Traffic, chosen: number[]): TrafficLine[] {
  const drawn = traffic.counts.filter((count) => index.counted[countKey(count)] !== undefined);
  const most = Math.max(1, ...drawn.map((count) => count.vehiclesPerDay));
  return drawn.map((count) => ({ id: count.id, lines: index.counted[countKey(count)]!, share: count.vehiclesPerDay / most, chosen: chosen.includes(count.id), dim: chosen.length > 0 && !chosen.includes(count.id) }));
}

export function middleOf(lines: Point[][], unit: number): Point {
  const longest = [...lines].sort((a, b) => b.length - a.length)[0]!;
  const spot = longest[Math.floor(longest.length / 2)]!;
  const before = longest[Math.max(0, Math.floor(longest.length / 2) - 1)]!;
  return [((spot[0] + before[0]) / 2) * unit, ((spot[1] + before[1]) / 2) * unit];
}

export const STORE_VIEW: Camera = { x: 60, y: 120, distance: 1250, heading: 0.35, pitch: 0.72 };
export const CARS_VIEW: Camera = { x: 150, y: 60, distance: 2100, heading: 0.2, pitch: 0.8 };
export const NEAR_VIEW: Camera = { x: 700, y: 300, distance: 5200, heading: 0.12, pitch: 0.82 };
export const PHONE_NEAR_VIEW: Camera = { ...NEAR_VIEW, x: 150 };
export const WHOLE_VIEW: Camera = { x: -1400, y: -900, distance: 27_000, heading: 0, pitch: 0.92 };

export function valueMark(zip: ZipDemand, value: MapValue, pick: string, spot: Point, height: number, chosen: boolean): MapMark {
  return { id: `zip:${zip.zip.zip}`, text: valueText(value, zip, pick), detail: zip.zip.zip, kind: 'value', x: spot[0], y: spot[1], z: height, rank: 10, farthest: 60_000, closest: 2200, chosen };
}
