import type { CustomerGroups, GenerationSpending, GroupOffer, Market, MenuForm, UseRate, ZipArea } from '../../src/shared/api';
import { AGE_BANDS, bandRate, type AgeBand } from '../../src/shared/consumers';
import { rounded } from './demographics/consumers';
import { count } from './format';

export const GROUP_CATEGORIES = ['Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles'] as const;
export type GroupCategory = (typeof GROUP_CATEGORIES)[number];

const MIX: Record<GroupCategory, (generation: GenerationSpending) => number> = {
  Flower: (generation) => generation.flower,
  Vape: (generation) => generation.vape,
  'Pre-Rolls': (generation) => generation.preRolls,
  Concentrates: (generation) => generation.concentrates,
  Edibles: (generation) => generation.edibles,
};

const BAND_YEARS: Record<string, [number, number]> = { '21 to 34': [21, 34], '35 to 54': [35, 54], '55 to 64': [55, 64], '65 and older': [65, 120] };
const OLDEST = 120;
const FIT_ROUNDS = 60;

const PRODUCT_NOUN: Record<GroupCategory, string> = { Flower: 'flower', Vape: 'vape', 'Pre-Rolls': 'pre-roll', Concentrates: 'concentrate', Edibles: 'edible' };

export type ByCategory = Record<GroupCategory, number>;

const byCategory = (read: (category: GroupCategory) => number): ByCategory => Object.fromEntries(GROUP_CATEGORIES.map((category) => [category, read(category)])) as ByCategory;
const sumOf = (values: number[]): number => values.reduce((sum, value) => sum + value, 0);
export const totalOf = (amounts: ByCategory): number => sumOf(GROUP_CATEGORIES.map((category) => amounts[category]));

function yearsShared([from, to]: [number, number], [start, end]: [number, number]): number {
  return Math.max(0, Math.min(to, end) - Math.max(from, start) + 1);
}

function agesOf(label: string): [number, number] {
  const found = /^(\d+)(?: to (\d+))?/.exec(label)!;
  return [Number(found[1]), found[2] === undefined ? OLDEST : Number(found[2])];
}

export function adultsIn(groups: CustomerGroups, band: AgeBand): number {
  const years = BAND_YEARS[band.label]!;
  return sumOf(
    groups.adults.map((entry) => {
      const ages = agesOf(entry.ageGroup);
      return (entry.thousands * yearsShared(ages, years)) / (ages[1] - ages[0] + 1);
    }),
  );
}

function generationParts(groups: CustomerGroups, band: AgeBand): Array<{ generation: GenerationSpending; dollars: number }> {
  return groups.generations.map((generation) => {
    const ages: [number, number] = [generation.ageFrom, generation.ageTo];
    return { generation, dollars: (generation.spendingShare * yearsShared(ages, BAND_YEARS[band.label]!)) / (ages[1] - ages[0] + 1) };
  });
}

export interface NationalGroup {
  band: AgeBand;
  spendingShare: number;
  consumerShare: number;
  spendAgainstAverage: number;
  mix: ByCategory;
  sameBrandAgain: number;
}

export function nationalGroups(groups: CustomerGroups, rates: UseRate[]): NationalGroup[] {
  const raw = AGE_BANDS.map((band) => {
    const parts = generationParts(groups, band);
    const dollars = sumOf(parts.map((part) => part.dollars));
    const blend = (read: (generation: GenerationSpending) => number): number => (dollars === 0 ? 0 : sumOf(parts.map((part) => part.dollars * read(part.generation))) / dollars);
    const mix = byCategory((category) => blend(MIX[category]));
    const all = totalOf(mix);
    return { band, dollars, consumers: (adultsIn(groups, band) * (bandRate(rates, band, (rate) => rate.currentUse) ?? 0)) / 100, mix: byCategory((category) => mix[category] / all), sameBrandAgain: blend((generation) => generation.sameBrandAgain) };
  });
  const dollars = sumOf(raw.map((entry) => entry.dollars));
  const consumers = sumOf(raw.map((entry) => entry.consumers));
  if (dollars === 0 || consumers === 0 || raw.some((entry) => entry.consumers === 0)) return [];
  return raw.map((entry) => ({
    band: entry.band,
    spendingShare: entry.dollars / dollars,
    consumerShare: entry.consumers / consumers,
    spendAgainstAverage: entry.dollars / dollars / (entry.consumers / consumers),
    mix: entry.mix,
    sameBrandAgain: entry.sameBrandAgain,
  }));
}

function districtMix(market: Market, district: number): ByCategory | null {
  const found = market.districts.find((candidate) => candidate.district === district);
  if (found === undefined || found.categories.length === 0) return null;
  const year = Math.max(...found.categories.map((entry) => entry.year));
  const mix = byCategory((category) => found.categories.find((entry) => entry.year === year && entry.category === category)?.salesMillions ?? 0);
  const all = totalOf(mix);
  return all === 0 ? null : byCategory((category) => mix[category] / all);
}

export function districtsOf(market: Market, zip: string): number[] {
  return market.districts.filter((district) => district.zipsOnMap.includes(zip)).map((district) => district.district);
}

export function localMix(market: Market, zips: ZipArea[]): ByCategory | null {
  const total = byCategory(() => 0);
  let spending = 0;
  for (const zip of zips) {
    const mixes = districtsOf(market, zip.zip).map((district) => districtMix(market, district)).filter((mix): mix is ByCategory => mix !== null);
    for (const mix of mixes) {
      const part = zip.estimatedSpendSalesPerAdult / mixes.length;
      spending += part;
      for (const category of GROUP_CATEGORIES) total[category] += mix[category] * part;
    }
  }
  return spending === 0 ? null : byCategory((category) => total[category] / spending);
}

export interface LocalGroup {
  band: AgeBand;
  consumers: number;
  consumerShare: number;
  monthly: number;
  monthlyShare: number;
  perConsumer: number;
  spend: ByCategory;
  mix: ByCategory;
  daily: number;
  national: NationalGroup;
}

export function localGroups(groups: CustomerGroups, rates: UseRate[], market: Market, zips: ZipArea[]): LocalGroup[] {
  const national = nationalGroups(groups, rates);
  const columns = localMix(market, zips);
  const monthlyAll = sumOf(zips.map((zip) => zip.estimatedSpendSalesPerAdult)) / 12;
  const consumers = national.map((entry) => sumOf(zips.map((zip) => zip[entry.band.key] ?? 0)));
  const all = sumOf(consumers);
  if (national.length === 0 || columns === null || all === 0) return [];
  const weights = national.map((entry, index) => consumers[index]! * entry.spendAgainstAverage);
  const rows = weights.map((weight) => (monthlyAll * weight) / sumOf(weights));
  const cells = national.map((entry, index) => byCategory((category) => rows[index]! * entry.mix[category]));
  for (let round = 0; round < FIT_ROUNDS; round += 1) {
    for (const category of GROUP_CATEGORIES) {
      const now = sumOf(cells.map((cell) => cell[category]));
      if (now > 0) for (const cell of cells) cell[category] *= (columns[category] * monthlyAll) / now;
    }
    cells.forEach((cell, index) => {
      const now = totalOf(cell);
      if (now > 0) for (const category of GROUP_CATEGORIES) cell[category] *= rows[index]! / now;
    });
  }
  return national.map((entry, index) => ({
    band: entry.band,
    consumers: consumers[index]!,
    consumerShare: consumers[index]! / all,
    monthly: rows[index]!,
    monthlyShare: rows[index]! / monthlyAll,
    perConsumer: consumers[index] === 0 ? 0 : rows[index]! / consumers[index]!,
    spend: cells[index]!,
    mix: byCategory((category) => (rows[index] === 0 ? 0 : cells[index]![category] / rows[index]!)),
    daily: bandRate(rates, entry.band, (rate) => (rate.dailyUse / rate.currentUse) * 100) ?? 0,
    national: entry,
  }));
}

export function everyone(locals: LocalGroup[]): ByCategory {
  const all = sumOf(locals.map((group) => group.monthly));
  return byCategory((category) => (all === 0 ? 0 : sumOf(locals.map((group) => group.spend[category])) / all));
}

export interface Lean {
  category: GroupCategory;
  times: number;
}

const LEAN_FROM = 1.1;

export function leans(group: LocalGroup, all: ByCategory): Lean[] {
  return GROUP_CATEGORIES.map((category) => ({ category, times: all[category] === 0 ? 0 : group.mix[category] / all[category] }))
    .filter((lean) => lean.times >= LEAN_FROM)
    .sort((a, b) => b.times - a.times);
}

export function offersFor(offers: GroupOffer[], group: LocalGroup, all: ByCategory): Array<{ offer: GroupOffer; why: string }> {
  const leaning = leans(group, all).map((lean) => lean.category as string);
  return offers
    .filter((offer) => (offer.matches === 'age' ? offer.value === group.band.label : leaning.includes(offer.value)))
    .map((offer) => ({ offer, why: offer.matches === 'age' ? (group.band.label === '65 and older' ? 'For seniors' : 'For students') : `Covers ${offer.value.toLowerCase()}` }));
}

export function menuFor(menu: MenuForm[], category: string): { products: number; forms: MenuForm[] } {
  const forms = menu.filter((entry) => entry.category === category);
  return { products: sumOf(forms.map((entry) => entry.products)), forms };
}

export function homesOf(zips: ZipArea[], band: AgeBand, howMany: number): Array<{ zip: ZipArea; consumers: number; share: number }> {
  return zips
    .map((zip) => ({ zip, consumers: zip[band.key] ?? 0, share: zip.estimatedConsumers === 0 ? 0 : (zip[band.key] ?? 0) / zip.estimatedConsumers }))
    .sort((a, b) => b.consumers - a.consumers || a.zip.zip.localeCompare(b.zip.zip))
    .slice(0, howMany);
}

export interface Decider {
  factor: string;
  consumers: number;
  share: number;
  first: number | null;
  byDistrict: Array<{ district: number; share: number }>;
}

const NOT_A_REASON = 'None of these';

export function deciders(market: Market, zips: ZipArea[]): Decider[] {
  const all = sumOf(zips.map((zip) => zip.estimatedConsumers));
  const near = market.districts.filter((district) => zips.some((zip) => district.zipsOnMap.includes(zip.zip)));
  return market.factors
    .filter((factor) => factor.factor !== NOT_A_REASON)
    .map((factor) => {
      const consumers = sumOf(
        zips.map((zip) => {
          const shares = near.filter((district) => district.zipsOnMap.includes(zip.zip)).map((district) => district.factors[factor.factor] ?? factor.share);
          return shares.length === 0 ? zip.estimatedConsumers * factor.share : (zip.estimatedConsumers * sumOf(shares)) / shares.length;
        }),
      );
      return {
        factor: factor.factor,
        consumers,
        share: all === 0 ? 0 : consumers / all,
        first: factor.mostImportant,
        byDistrict: near.map((district) => ({ district: district.district, share: district.factors[factor.factor] ?? 0 })),
      };
    })
    .sort((a, b) => b.consumers - a.consumers);
}

export function dollars(value: number): string {
  return value >= 999_500 ? `$${(value / 1_000_000).toFixed(1)} million` : value >= 9_950 ? `$${count(Math.round(value / 1000) * 1000)}` : `$${count(Math.round(value))}`;
}

export const whole = (share: number): string => `${Math.round(share * 100)}%`;
export const timesText = (times: number): string => `${times.toFixed(1)} times`;

export interface Reachout {
  id: string;
  title: string;
  text: string;
}

export function reachouts(locals: LocalGroup[], zips: ZipArea[], groups: CustomerGroups, market: Market, place: string): Reachout[] {
  if (locals.length === 0) return [];
  const all = everyone(locals);
  const listed = (parts: string[]): string => (parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);
  const homes = (band: AgeBand): string => listed(homesOf(zips, band, 3).map((home) => `${home.zip.zip} (${rounded(home.consumers)})`));
  const largest = [...locals].sort((a, b) => b.monthly - a.monthly)[0]!;
  const perHead = [...locals].sort((a, b) => b.perConsumer - a.perConsumer)[0]!;
  const found: Reachout[] = [
    {
      id: 'largest',
      title: `Ages ${largest.band.label} spend the most in total`,
      text: `An estimated ${dollars(largest.monthly)} a month ${place}, ${whole(largest.monthlyShare)} of all spending, from ${whole(largest.consumerShare)} of consumers. The most live in ${homes(largest.band)}.`,
    },
  ];
  for (const group of locals) {
    const lean = leans(group, all)[0];
    if (lean === undefined) continue;
    const menu = menuFor(groups.menu, lean.category);
    found.push({
      id: `lean:${group.band.label}`,
      title: `${lean.category} for ages ${group.band.label}`,
      text: `${whole(group.mix[lean.category])} of what they spend goes to ${lean.category.toLowerCase()}, ${timesText(lean.times)} the ${whole(all[lean.category])} for all consumers here. That is an estimated ${dollars(group.spend[lean.category])} a month. Hi-Pointe lists ${count(menu.products)} ${PRODUCT_NOUN[lean.category]} products. The most consumers that age live in ${homes(group.band)}.`,
    });
  }
  found.push({
    id: 'per-consumer',
    title: `Ages ${perHead.band.label} spend the most each`,
    text: `An estimated ${dollars(perHead.perConsumer)} a month each, against ${dollars(Math.min(...locals.map((group) => group.perConsumer)))} for ages ${[...locals].sort((a, b) => a.perConsumer - b.perConsumer)[0]!.band.label}.`,
  });
  const price = deciders(market, zips).find((decider) => decider.factor === 'Price');
  if (price !== undefined && price.byDistrict.length > 1) {
    const [low, high] = [...price.byDistrict].sort((a, b) => a.share - b.share).filter((_, index, sides) => index === 0 || index === sides.length - 1);
    const areaOf = (district: number): string => market.districts.find((candidate) => candidate.district === district)!.area;
    found.push({
      id: 'price',
      title: `Price: ${whole(high!.share)} in one district nearby, ${whole(low!.share)} in the other`,
      text: `In District ${high!.district} (${areaOf(high!.district)}), ${whole(high!.share)} of consumers say price affects what they buy. In District ${low!.district} (${areaOf(low!.district)}), ${market.districts.find((candidate) => candidate.district === low!.district)!.holdsHiPointe ? 'where Hi-Pointe stands, ' : ''}it is ${whole(low!.share)}.`,
    });
  }
  return found;
}

export interface VisitFigure {
  figure: string;
  detail: string;
}

export function visitOf(groups: CustomerGroups, band: AgeBand): VisitFigure {
  const oldest = groups.generations.at(-1);
  const present = generationParts(groups, band).filter((part) => part.dollars > 0).map((part) => part.generation);
  const priced = present.filter((generation) => generation.visitDollars !== null && (generation !== oldest || present.length === 1));
  const missing = present.filter((generation) => !priced.includes(generation));
  if (priced.length === 0) return { figure: 'Not published', detail: `No figure for ${missing.map((generation) => generation.name).join(' or ')}` };
  const amounts = priced.map((generation) => Math.round(generation.visitDollars!));
  const over = priced.every((generation) => generation === oldest);
  const figure = over ? `Over $${amounts[0]}` : Math.min(...amounts) === Math.max(...amounts) ? `$${amounts[0]}` : `$${Math.min(...amounts)} to $${Math.max(...amounts)}`;
  const names = priced.map((generation) => `${generation.name}, ${generation.visitItems} ${over ? 'items or more' : 'items'}`).join('. ');
  return { figure, detail: missing.length === 0 ? names : `${names}. Not published for ${missing.map((generation) => generation.name).join(' or ')}` };
}

export function reasonsApply(band: AgeBand): boolean {
  return BAND_YEARS[band.label]![0] >= 50;
}
