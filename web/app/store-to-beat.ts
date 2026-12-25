import type { CustomerGroups, MenuFit, NeedId, StoreMatches } from '../../src/shared/api';
import { AGE_BANDS } from '../../src/shared/consumers';
import { milesBetween, TARGET_GROUPS, type ZipDemand } from './best-targets';
import { dollars, roughly, sumOf, type GroupCategory } from './customer-groups';
import type { ClosestData } from './demographics/closest';
import { rounded } from './demographics/consumers';
import { spotsIn } from './demographics/dots';
import { joined, needOf, needText, NEEDS, NOUN } from './menu-fit';
import type { AgePick, Sex } from './target-groups';
import { lowerForm, money, standingDiscount } from './target-moves';

export type LonLat = [number, number];
export type Farther = '1' | '2' | '3';

export const FARTHER: Array<{ id: Farther; label: string }> = [
  { id: '1', label: '1 mile' },
  { id: '2', label: '2 miles' },
  { id: '3', label: '3 miles' },
];

export interface Place {
  key: string;
  storeId: number | null;
  license: string | null;
  name: string;
  street: string;
  at: LonLat;
  isHiPointe: boolean;
}

export interface HomeSpot {
  at: LonLat;
  place: Place;
  farther: number;
}

const known = new WeakMap<ClosestData, Record<string, HomeSpot[]>>();

export function placesOf(data: ClosestData): Place[] {
  return [
    ...data.stores.map((store): Place => ({ key: `store-${store.id}`, storeId: store.id, license: null, name: store.name, street: '', at: [store.longitude, store.latitude], isHiPointe: store.isHiPointe })),
    ...data.dispensaries.map((each): Place => ({ key: each.license, storeId: null, license: each.license, name: each.name, street: each.address, at: [each.longitude, each.latitude], isHiPointe: false })),
  ];
}

export function homeSpots(data: ClosestData): Record<string, HomeSpot[]> {
  const before = known.get(data);
  if (before !== undefined) return before;
  const places = placesOf(data);
  const home = places.find((place) => place.isHiPointe);
  const empty = data.context === null ? [] : [...data.context.parks, ...data.context.water].map((area) => area.rings);
  const found: Record<string, HomeSpot[]> = {};
  if (home !== undefined) {
    for (const [zip, rings] of Object.entries(data.shapes)) {
      found[zip] = spotsIn(zip, rings, empty).map((at): HomeSpot => {
        const miles = places.map((place) => milesBetween(at, place.at));
        const least = Math.min(...miles);
        return { at, place: places[miles.indexOf(least)]!, farther: milesBetween(at, home.at) - least };
      });
    }
  }
  known.set(data, found);
  return found;
}

export interface BuyerPick {
  who: 'all' | Sex;
  age: AgePick;
  category: GroupCategory;
}

export interface Rival {
  place: Place;
  consumers: number;
  spend: number;
  zips: Array<{ zip: string; spend: number }>;
}

export const groupIds = ({ who, age }: BuyerPick): string[] => TARGET_GROUPS.filter((group) => (who === 'all' || group.sex === who) && (age === 'all' || group.band.key === age)).map((group) => group.id);

export const consumersOf = (zip: ZipDemand, ids: string[]): number => sumOf(ids.map((id) => zip.consumers[id]!));

export function rivalsToBeat(zips: ZipDemand[], spots: Record<string, HomeSpot[]>, pick: BuyerPick, farther: number): Rival[] {
  const ids = groupIds(pick);
  const found = new Map<string, Rival>();
  for (const zip of zips) {
    const code = zip.zip.zip;
    const mine = spots[code] ?? [];
    if (mine.length === 0) continue;
    const consumers = consumersOf(zip, ids) / mine.length;
    const spend = sumOf(ids.map((id) => zip.spend[id]![pick.category])) / mine.length;
    for (const spot of mine) {
      if (spot.place.isHiPointe || spot.farther > farther) continue;
      const rival = found.get(spot.place.key) ?? { place: spot.place, consumers: 0, spend: 0, zips: [] };
      const area = rival.zips.find((each) => each.zip === code);
      if (area === undefined) rival.zips.push({ zip: code, spend });
      else area.spend += spend;
      rival.consumers += consumers;
      rival.spend += spend;
      found.set(spot.place.key, rival);
    }
  }
  return [...found.values()].map((rival) => ({ ...rival, zips: rival.zips.sort((a, b) => b.spend - a.spend) })).sort((a, b) => b.spend - a.spend);
}

export function peopleWords({ who, age }: BuyerPick): string {
  const band = AGE_BANDS.find((each) => each.key === age);
  return `${who === 'all' ? 'consumers' : who}${band === undefined ? '' : ` aged ${band.label}`}`;
}

export const buyerWords = (pick: BuyerPick): string => `${peopleWords(pick)} who buy ${NOUN[pick.category]}`;
export const countedWords = (pick: BuyerPick): string => `${peopleWords(pick)}${pick.who === 'all' ? '' : ' who use cannabis'}`;
export const placeName = (place: Place, names: Record<string, string>): string => (place.license === null ? place.name : `${names[place.license] ?? place.name}, ${place.street.replace(/\.$/, '')}`);

const NEEDS_IN: Record<GroupCategory, NeedId[]> = {
  Flower: ['strong', 'ounce', 'gram', 'late'],
  Vape: ['vape', 'late'],
  'Pre-Rolls': ['preRolls', 'late'],
  Concentrates: ['hash', 'late'],
  Edibles: ['cbn', 'small', 'drinks', 'late'],
};

export interface MatchRow {
  id: string;
  name: string;
  own: number;
  theirs: number;
}

export interface PriceRow {
  product: string;
  price: number;
  theirs: number;
}

export interface Match {
  rows: MatchRow[];
  prices: PriceRow[];
  brands: StoreMatches['brands'];
}

export function matchWith(place: Place, category: GroupCategory, matches: StoreMatches, fit: MenuFit, groups: Pick<CustomerGroups, 'offers'>): Match | null {
  const home = fit.stores.find((store) => store.isHiPointe && store.hasMenu);
  const store = fit.stores.find((each) => each.id === place.storeId && each.hasMenu);
  if (home === undefined || store === undefined) return null;
  const total: MatchRow = { id: 'all', name: category === 'Flower' ? 'Flower strains' : `All ${NOUN[category]}`, own: home.shelf[category]?.products ?? 0, theirs: store.shelf[category]?.products ?? 0 };
  const rows = NEEDS_IN[category]
    .filter((id) => id !== 'preRolls')
    .map((id): MatchRow => ({ id, name: NEEDS.find((need) => need.id === id)!.name, own: needOf(home, id), theirs: needOf(store, id) }))
    .filter((row) => row.own > 0 || row.theirs > 0);
  const prices = matches.lower
    .filter((row) => row.storeId === place.storeId && row.category === category)
    .map((row): PriceRow => ({ product: `${row.brand}, ${lowerForm(row.formWeight)}`, price: row.price * (1 - standingDiscount(groups, row.formWeight)), theirs: row.theirs }))
    .filter((row) => row.price - row.theirs > 1)
    .sort((a, b) => b.price - b.theirs - (a.price - a.theirs) || a.product.localeCompare(b.product));
  return { rows: [total, ...rows], prices, brands: matches.brands.filter((row) => row.storeId === place.storeId && row.category === category) };
}

const PLANNED = 5;

export function beatProject(pick: BuyerPick, rival: Rival, name: string, match: Match | null, farther: Farther, ads: { areas: Array<{ zip: string; spend: number; names: string[] }>; streets: string[] }): { kind: 'project'; eventDate: string; title: string; goal: string; sections: Array<{ heading: string; body: string }>; tasks: string[] } {
  const noun = NOUN[pick.category];
  const behind = match === null ? [] : match.rows.filter((row) => row.theirs > row.own);
  const prices = match?.prices.slice(0, PLANNED) ?? [];
  const brands = match?.brands.filter((brand) => brand.stores > 1).slice(0, PLANNED) ?? [];
  const sections = [
    { heading: 'Who it is for', body: `${rounded(rival.consumers)} ${countedWords(pick)} live closest to ${name} and no more than ${farther} ${farther === '1' ? 'mile' : 'miles'} farther from Hi-Pointe. They spend an estimated ${dollars(rival.spend)} a month on ${noun}, wherever they shop.` },
    { heading: 'Where to advertise', body: [...ads.areas.map((area) => `${area.zip}, ${roughly(area.spend)} a month: ${area.names.join(', ')}`), ...(ads.streets.length === 0 ? [] : [`Main streets through it: ${joined(ads.streets)}`])].join('\n') },
    ...(match === null || match.prices.length === 0 ? [] : [{ heading: 'The same products cost less there', body: match.prices.map((row) => `${row.product}: ${money(row.price)} at Hi-Pointe, ${money(row.theirs)} there`).join('\n') }]),
    ...(match === null || match.brands.length === 0 ? [] : [{ heading: 'Brands they have and Hi-Pointe does not', body: match.brands.map((brand) => `${brand.brand}: ${brand.products} ${brand.products === 1 ? 'product' : 'products'} from ${money(brand.lowest)}`).join('\n') }]),
    ...(behind.length === 0 ? [] : [{ heading: 'Where they have more', body: behind.map((row) => `${row.name}: ${needText(row.theirs)} there, ${needText(row.own)} at Hi-Pointe`).join('\n') }]),
  ];
  return {
    kind: 'project',
    eventDate: '',
    title: `Take ${buyerWords(pick)} from ${name}`,
    goal: `Give them what ${name} has, close enough in price that the drive is worth it. Most of the spending comes from ${joined(rival.zips.slice(0, 3).map((zip) => zip.zip))}.`,
    sections,
    tasks: [
      ...(match === null ? [`Visit ${name} and write down its ${noun}, brands and prices`] : []),
      ...prices.map((row) => `Decide on a price for ${row.product}. It is ${money(row.price)} here and ${money(row.theirs)} at ${name}`),
      ...(brands.length === 0 ? [] : [`Ask for prices from ${joined(brands.map((brand) => brand.brand))}`]),
      `Get prices for ads in ${joined(ads.areas.slice(0, 3).flatMap((area) => area.names.slice(0, 1)))}`,
      `Count ${noun} sales and new customers for the four weeks before and after`,
    ],
  };
}
