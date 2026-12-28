import type { CustomerGroups, StoreMatches, UseRate } from '../../src/shared/api';
import type { Route } from '../../src/shared/consumers';
import { NEARBY, spentIn, TARGET_GROUPS, type GroupKey, type ZipDemand } from './best-targets';
import { pricesFor, type FirstPrice } from './closest-open';
import { dollars, GROUP_CATEGORIES, roughly, sumOf, whole, type GroupCategory } from './customer-groups';
import { rounded } from './demographics/consumers';
import { count } from './format';
import { joined, NOUN } from './menu-fit';
import { placeName, rivalsToBeat, type BuyerPick, type HomeSpot, type Rival } from './store-to-beat';
import { sexUses, type Sex } from './target-groups';
import { money } from './target-moves';

export const GOALS = [5, 10, 15, 20, 25, 30] as const;
const DAYS = 365 / 12;
export const IN_REACH = 0.1;
const BRAND_STORES = 3;
const SHOWN = 3;

export type Basket = 'category' | 'all';

const ROUTE_OF: Record<GroupCategory, Route> = { Flower: 'smoke', Vape: 'vape', 'Pre-Rolls': 'smoke', Concentrates: 'dab', Edibles: 'eat' };

export interface GoalOption {
  id: string;
  group: GroupKey;
  category: GroupCategory;
  nearby: number;
  each: number;
  onCategory: number;
  needed: number;
  part: number;
  firstVisits: number;
  visit: number;
}

export const optionId = (group: GroupKey, category: GroupCategory): string => `${group.id}:${category}`;

export function goalOptions(zips: ZipDemand[], spots: Record<string, HomeSpot[]>, groups: CustomerGroups, rates: UseRate[], goal: number, basket: Basket): GoalOption[] {
  const uses: Record<Sex, ReturnType<typeof sexUses>> = { women: sexUses(groups, rates, 'women'), men: sexUses(groups, rates, 'men') };
  const { figures } = groups;
  return TARGET_GROUPS.flatMap((group) => {
    const use = uses[group.sex].find((each) => each.band.key === group.band.key);
    if (use === undefined) return [];
    const near = { consumers: 0, all: 0, spend: Object.fromEntries(GROUP_CATEGORIES.map((category) => [category, 0])) as Record<GroupCategory, number> };
    for (const zip of zips) {
      const mine = spots[zip.zip.zip] ?? [];
      const share = mine.filter((spot) => spot.farther <= NEARBY).length / Math.max(1, mine.length);
      near.consumers += zip.consumers[group.id]! * share;
      near.all += spentIn(zip, [group.id]) * share;
      for (const category of GROUP_CATEGORIES) near.spend[category] += zip.spend[group.id]![category] * share;
    }
    return GROUP_CATEGORIES.map((category): GoalOption => {
      const nearby = (near.consumers * use.routes[ROUTE_OF[category]]) / 100;
      const onCategory = near.spend[category] / nearby;
      const each = basket === 'all' ? near.all / near.consumers : onCategory;
      const needed = goal / each;
      return { id: optionId(group, category), group, category, nearby, each, onCategory, needed, part: needed / nearby, firstVisits: needed / (1 - figures.neverReturn! / 100), visit: figures[`${group.sex}VisitDollars`]! };
    });
  });
}

export function bestByCategory(options: GoalOption[]): GoalOption[] {
  const inReach = (option: GoalOption): boolean => option.part <= IN_REACH;
  const order = (a: GoalOption, b: GoalOption): number => Number(inReach(b)) - Number(inReach(a)) || (inReach(a) ? a.needed - b.needed : a.part - b.part);
  return GROUP_CATEGORIES.flatMap((category) => options.filter((option) => option.category === category).sort(order).slice(0, 1)).sort(order);
}

export const splitPart = (options: GoalOption[], goal: number): number => goal / sumOf(options.map((option) => option.nearby * option.onCategory));

export const exactly = (value: number): string => `$${count(Math.round(value))}`;
export const oneIn = (part: number): string => (part > 1 ? 'Not enough' : part > 2 / 3 ? 'Nearly all' : `1 in ${Math.round(1 / part)}`);
export const visitsADay = (goal: number, visit: number): number => goal / DAYS / visit;
export const pickOf = (option: GoalOption): BuyerPick => ({ who: option.group.sex, age: option.group.band.key, category: option.category });

export interface Steps {
  rivals: Rival[];
  prices: FirstPrice[];
  brands: Array<{ brand: string; stores: number; lowest: number }>;
}

export function stepsFor(option: GoalOption, zips: ZipDemand[], spots: Record<string, HomeSpot[]>, groups: CustomerGroups, matches: StoreMatches): Steps {
  const pick = pickOf(option);
  const brands = new Map<string, { brand: string; stores: number; lowest: number }>();
  for (const row of matches.brands) {
    if (row.category !== option.category || row.stores < BRAND_STORES) continue;
    const kept = brands.get(row.brand.toLowerCase());
    brands.set(row.brand.toLowerCase(), { brand: kept?.brand ?? row.brand, stores: row.stores, lowest: Math.min(row.lowest, kept?.lowest ?? Infinity) });
  }
  return {
    rivals: rivalsToBeat(zips, spots, pick, NEARBY).slice(0, SHOWN),
    prices: pricesFor(matches, groups, zips, spots, pick, NEARBY).slice(0, SHOWN),
    brands: [...brands.values()].sort((a, b) => b.stores - a.stores || a.brand.localeCompare(b.brand)).slice(0, SHOWN),
  };
}

export const KEPT = 0.5;

export function moreToSell(price: number, lowest: number): number | null {
  const left = KEPT - (1 - lowest / price);
  return left <= 0 ? null : KEPT / left - 1;
}

export function matchCost(row: Pick<FirstPrice, 'price' | 'lowest'>): string {
  const more = moreToSell(row.price, row.lowest);
  return more === null ? 'Matching it would leave nothing to keep' : `Matching it takes ${whole(more)} more sales to keep the same dollars`;
}

const lower = (name: string): string => name.replace(/^./, (letter) => letter.toLowerCase());
export const optionName = (option: GoalOption): string => `${option.group.name} who buy ${NOUN[option.category]}`;
export const basketWords = (option: GoalOption, basket: Basket): string => (basket === 'all' ? 'everything they buy' : NOUN[option.category]);

export function goalProject(option: GoalOption, steps: Steps, about: { percent: number; goal: number; basket: Basket; names: Record<string, string>; nameOf: (id: number) => string; firstVisit: CustomerGroups['firstVisitOffers']; findings: string[]; places: string[][] }): { kind: 'project'; eventDate: string; title: string; goal: string; sections: Array<{ heading: string; body: string }>; tasks: string[] } {
  const noun = NOUN[option.category];
  const stores = steps.rivals.map((rival) => placeName(rival.place, about.names));
  const zips = joined(topZipsOf(steps.rivals));
  return {
    kind: 'project',
    eventDate: '',
    title: `${about.percent}% more sales: ${lower(optionName(option))}`,
    goal: `Add ${exactly(about.goal)} a month with about ${rounded(option.needed)} new regular customers who each spend ${dollars(option.each)} a month at Hi-Pointe on ${basketWords(option, about.basket)}.`,
    sections: [
      { heading: 'Who it is for', body: `About ${rounded(option.nearby)} ${lower(optionName(option))} live no more than ${NEARBY} miles farther from Hi-Pointe than from their closest dispensary. The goal takes ${oneIn(option.part).toLowerCase()} of them.` },
      { heading: 'How many first visits it takes', body: `About ${rounded(option.firstVisits)}. ${whole(option.needed / option.firstVisits)} of first-time customers come back to the same store within six months.` },
      { heading: 'The stores they live closest to', body: steps.rivals.map((rival, index) => `${stores[index]}: ${roughly(rival.spend)} a month on ${noun}, estimated. ${about.places[index]!.join(', ')}`).join('\n') },
      ...(steps.prices.length === 0 ? [] : [{ heading: 'What they pay less for nearby', body: steps.prices.map((row) => `${row.product}: ${money(row.price)} at Hi-Pointe, ${money(row.lowest)} at ${joined(row.stores.map(about.nameOf))}. ${matchCost(row)}`).join('\n') }]),
      ...(steps.brands.length === 0 ? [] : [{ heading: 'Brands to add', body: steps.brands.map((row) => `${row.brand}: at ${row.stores} nearby competitors, from ${money(row.lowest)}`).join('\n') }]),
      { heading: 'What to know about them', body: about.findings.join('\n') },
    ],
    tasks: [
      ...(steps.prices.length === 0 ? [] : ['Decide what to say when someone brings up a lower price nearby: what Hi-Pointe has that the other store does not']),
      ...(steps.brands.length === 0 ? [] : [`Ask for prices from ${joined(steps.brands.map((row) => row.brand))}`]),
      `Put the advertising first in ${zips}`,
      ...about.firstVisit.slice(0, 1).map((offer) => `Check that the first-visit offer works at the register and online: ${lower(offer.gives)}`),
      'Choose what brings a first-time customer back a second time',
      `Count new customers and ${noun} sales each month against ${count(Math.round(option.needed / 10) * 10)} new regulars`,
    ],
  };
}

export function topZipsOf(rivals: Rival[]): string[] {
  const spent = new Map<string, number>();
  for (const each of rivals.flatMap((rival) => rival.zips)) spent.set(each.zip, (spent.get(each.zip) ?? 0) + each.spend);
  return [...spent].sort((a, b) => b[1] - a[1]).slice(0, SHOWN).map(([zip]) => zip);
}
