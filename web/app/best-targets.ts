import type { CustomerGroups, Demographics, Market, ZipArea } from '../../src/shared/api';
import { AGE_BANDS, type AgeBand } from '../../src/shared/consumers';
import { DEFAULT_MONTHLY_SALES } from '../../src/shared/sales';
import { byCategory, GROUP_CATEGORIES, localGroups, sumOf, totalOf, type ByCategory, type GroupCategory } from './customer-groups';
import { sexRows, SEXES, targetName, type Sex } from './target-groups';

export interface Assumptions {
  distancePower: number;
  nearMiles: number;
  priceResponse: number;
}

export const MIDDLE: Assumptions = { distancePower: 1.75, nearMiles: 0.5, priceResponse: 2.71 };
const DISTANCE_POWERS = [1.5, 1.75, 2];
const NEAR_MILES = [0.25, 0.5, 1];
const PRICE_RESPONSES = [2.51, 2.71, 3.63];

export const TESTED: Assumptions[] = DISTANCE_POWERS.flatMap((distancePower) => NEAR_MILES.flatMap((nearMiles) => PRICE_RESPONSES.map((priceResponse) => ({ distancePower, nearMiles, priceResponse }))));

export interface GroupKey {
  id: string;
  sex: Sex;
  band: AgeBand;
  name: string;
}

export const groupId = (sex: Sex, band: AgeBand): string => `${sex}-${band.label.replaceAll(' ', '-')}`;

export const TARGET_GROUPS: GroupKey[] = AGE_BANDS.flatMap((band) => SEXES.map((sex) => ({ id: groupId(sex, band), sex, band, name: targetName(sex, band) })));

const EARTH_MILES = 3958.8;
const radians = (degrees: number): number => (degrees * Math.PI) / 180;

export function milesBetween([west, south]: [number, number], [east, north]: [number, number]): number {
  const up = radians(north - south);
  const across = radians(east - west);
  const part = Math.sin(up / 2) ** 2 + Math.cos(radians(south)) * Math.cos(radians(north)) * Math.sin(across / 2) ** 2;
  return 2 * EARTH_MILES * Math.asin(Math.sqrt(part));
}

export interface ZipDemand {
  zip: ZipArea;
  consumers: Record<string, number>;
  spend: Record<string, ByCategory>;
  ours: number;
  others: number[];
  strength?: (at: Assumptions) => number;
}

export function demandByZip(data: Demographics, groups: CustomerGroups, market: Market, monthlySales: number = DEFAULT_MONTHLY_SALES): ZipDemand[] {
  const home = data.stores.find((store) => store.isHiPointe);
  if (home === undefined) return [];
  const rivals = [...data.stores.filter((store) => !store.isHiPointe), ...data.dispensaries].map((store): [number, number] => [store.longitude, store.latitude]);
  const zips = data.zips.flatMap((zip): ZipDemand[] => {
    const rows = sexRows(groups, data.useRates, localGroups(groups, data.useRates, market, [zip]));
    if (rows.length === 0) return [];
    const at: [number, number] = [zip.labelLongitude, zip.labelLatitude];
    const cells = rows.flatMap((row) => SEXES.map((sex) => ({ id: groupId(sex, row.band), cell: row[sex] })));
    return [
      {
        zip,
        consumers: Object.fromEntries(cells.map(({ id, cell }) => [id, cell.consumers])),
        spend: Object.fromEntries(cells.map(({ id, cell }) => [id, cell.spend])),
        ours: milesBetween(at, [home.longitude, home.latitude]),
        others: rivals.map((rival) => milesBetween(at, rival)),
      },
    ];
  });
  const strength = strengthFor(zips, monthlySales);
  return zips.map((zip) => ({ ...zip, strength }));
}

const everyGroup = TARGET_GROUPS.map((group) => group.id);
const STRENGTH_STEPS = 60;
const STRENGTH_LIMIT = 12;

export function strengthFor(zips: ZipDemand[], monthlySales: number): (at: Assumptions) => number {
  const found = new Map<string, number>();
  return (at) => {
    const key = `${at.distancePower} ${at.nearMiles}`;
    const kept = found.get(key);
    if (kept !== undefined) return kept;
    const parts = zips.map((zip) => ({ spent: spentIn(zip, everyGroup), share: sharesFrom({ ours: zip.ours, others: zip.others }, at) }));
    let [low, high] = [-STRENGTH_LIMIT, STRENGTH_LIMIT];
    for (let step = 0; step < STRENGTH_STEPS; step += 1) {
      const middle = (low + high) / 2;
      if (sumOf(parts.map((part) => part.spent * part.share(Math.exp(middle)))) < monthlySales) low = middle;
      else high = middle;
    }
    const strength = Math.exp((low + high) / 2);
    found.set(key, strength);
    return strength;
  };
}

type Placed = Pick<ZipDemand, 'ours' | 'others' | 'strength'>;

export function sharesFrom(zip: Placed, at: Assumptions): (pull?: number) => number {
  const { distancePower, nearMiles } = at;
  const draw = (miles: number): number => (miles + nearMiles) ** -distancePower;
  const ours = draw(zip.ours) * (zip.strength?.(at) ?? 1);
  const others = sumOf(zip.others.map(draw));
  return (pull = 1) => (pull * ours) / (pull * ours + others);
}

export const shareOf = (zip: Placed, assumptions: Assumptions, pull = 1): number => sharesFrom(zip, assumptions)(pull);

export const pullOfPrice = (cut: number, priceResponse: number): number => (1 - cut) ** (1 - priceResponse);

export const PRICE_CUT = 0.1;

export const spentIn = (zip: ZipDemand, ids: string[]): number => sumOf(ids.map((id) => totalOf(zip.spend[id]!)));

export function gainIn(zip: ZipDemand, ids: string[], assumptions: Assumptions = MIDDLE): number {
  return spentIn(zip, ids) * (shareOf(zip, assumptions, pullOfPrice(PRICE_CUT, assumptions.priceResponse)) - shareOf(zip, assumptions));
}

export const elsewhereIn = (zip: ZipDemand, ids: string[], assumptions: Assumptions = MIDDLE): number => spentIn(zip, ids) * (1 - shareOf(zip, assumptions));
