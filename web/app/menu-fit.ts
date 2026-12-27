import type { HeadToHead, MenuFit, MenuFitStore, NeedId, StoreVoice } from '../../src/shared/api';
import { spanOf } from '../../src/shared/store-hours';
import { count } from './format';
import { lowerForm, money } from './target-moves';
import { storeNameParts } from './sections';

export const FIT_CATEGORIES = ['Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles'] as const;
export type FitCategory = (typeof FIT_CATEGORIES)[number];

const LATE_MINUTE = 20 * 60;
const FEWER = 1.5;
const CROWDED = 3;
const ENTRY = 1.25;
const PRICE_GAP = 0.1;
const LINES = 3;
const SCARCE = 5;
const SHOWN = 4;
const DRINK_BRANDS = 6;
const DRINKS_SOLD = { share: 0.012, period: 'April to June 2026', source: 'Headset' };
const SHARES = 'Share of the menu, and share of sales';
const CHECK_UNITS = 'Check units sold before cutting. Keep what sells.';

export const NOUN: Record<FitCategory, string> = { Flower: 'flower', Vape: 'vapes', 'Pre-Rolls': 'pre-rolls', Concentrates: 'concentrates', Edibles: 'edibles' };

export interface Need {
  id: NeedId;
  name: string;
  short: string;
  who: string;
  behind: string;
}

export const NEEDS: Need[] = [
  { id: 'ounce', name: 'An ounce for $200 or less', short: 'ounces at $200 or less', who: 'Price affects what 66% of Missouri consumers buy, more than anything else.', behind: 'Bring outside-brand ounces under $200.' },
  { id: 'vape', name: 'A vape for $25 or less', short: 'low-price vapes', who: 'Vape is the largest part of what Generation Z spends, 39%.', behind: 'Add 0.5 gram cartridges at $20 to $25.' },
  { id: 'preRolls', name: 'A wide choice of pre-rolls', short: 'pre-rolls', who: 'Pre-rolls take 16% to 19% of what men and women spend.', behind: 'Add more brands and more of each brand.' },
  { id: 'strong', name: '25% THC or higher for $30 or less', short: 'strong flower at $30 or less', who: 'THC affects what 58% of Missouri consumers buy.', behind: 'Bring in more flower at 25% THC or higher, priced at $25 to $30 for 3.5 grams.' },
  { id: 'gram', name: 'Flower by the gram', short: 'flower by the gram', who: 'A gram lets someone try a strain before buying more of it.', behind: 'Put more strains at the deli counter.' },
  { id: 'hash', name: 'Hash', short: 'hash', who: '37% of people who buy a concentrate on a first visit come back, more than for flower.', behind: 'Add hash.' },
  { id: 'cbn', name: 'Edibles with CBN', short: 'edibles with CBN', who: '69% of women who use cannabis say it is to sleep better.', behind: 'Put the edibles with CBN together so people can find them.' },
  { id: 'small', name: 'Edibles at 2.5 mg or less a piece', short: 'small-dose edibles', who: '33% of people new to cannabis would choose an edible first.', behind: 'Add more edibles at 2.5 mg a piece.' },
  { id: 'late', name: 'Hours open after 8 PM each week', short: 'evening hours', who: 'Generation Z spends more than 30% of its money after 7 PM.', behind: 'Try later hours on the nights the store closes at 8.' },
];

export function lateHours(hours: string[] | null): number {
  if (hours === null) return 0;
  return hours.reduce((sum, day) => {
    const span = spanOf(day);
    return span === null || span === 'closed' ? sum : sum + Math.max(0, span.closes - LATE_MINUTE) / 60;
  }, 0);
}

export const needOf = (store: MenuFitStore, need: NeedId): number => (need === 'late' ? lateHours(store.hours) : store.needs[need]);
export const needText = (value: number): string => count(Math.round(value));
export const homeOf = (fit: MenuFit): MenuFitStore | undefined => fit.stores.find((store) => store.isHiPointe && store.hasMenu);
export const rivalsOf = (fit: MenuFit): MenuFitStore[] => fit.stores.filter((store) => !store.isHiPointe && store.hasMenu);

export function joined(parts: string[]): string {
  return parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

export function storesText(names: string[], all: string[]): string {
  const known = [...new Set(names)];
  const groups = new Map<string, string[]>();
  for (const name of known) groups.set(storeNameParts(name).name, [...(groups.get(storeNameParts(name).name) ?? []), name]);
  return joined(
    [...groups].map(([name, mine]) => {
      const everywhere = all.filter((other) => storeNameParts(other).name === name);
      return everywhere.length === 1 ? name : mine.length === everywhere.length ? `both ${name} stores` : joined(mine);
    }),
  );
}

export type Standing = 'lead' | 'open' | 'behind';

export interface NeedRow extends Need {
  standing: Standing;
  own: number;
  most: number;
  leaders: MenuFitStore[];
}

export function needRows(fit: MenuFit): NeedRow[] {
  const home = homeOf(fit);
  const rivals = rivalsOf(fit);
  if (home === undefined || rivals.length === 0) return [];
  const order: Standing[] = ['lead', 'behind', 'open'];
  return NEEDS.map((need): NeedRow => {
    const own = needOf(home, need.id);
    const best = Math.max(...rivals.map((store) => needOf(store, need.id)));
    const most = Math.max(own, best);
    const standing: Standing = most <= SCARCE ? 'open' : own >= best ? 'lead' : 'behind';
    return { ...need, standing, own, most, leaders: [home, ...rivals].filter((store) => needOf(store, need.id) === most && most > 0) };
  }).sort((a, b) => order.indexOf(a.standing) - order.indexOf(b.standing) || a.own / a.most - b.own / b.most);
}

export function needsAnswer(rows: NeedRow[]): string {
  const [leads, open] = [rows.filter((row) => row.standing === 'lead'), rows.filter((row) => row.standing === 'open')];
  const first = leads.length === 0 ? 'Every need here is served better by a competitor.' : `Hi-Pointe leads on ${joined(leads.map((row) => row.short))}.`;
  return open.length === 0 ? first : `${first} No store nearby leads on ${joined(open.map((row) => row.short))}.`;
}

export type VerdictKind = 'more' | 'fewer' | 'entry' | 'price' | 'fine';

export interface ProofBar {
  who: string;
  value: number;
  text: string;
  home: boolean;
}

export interface Proof {
  what: string;
  bars: ProofBar[];
}

export interface Verdict {
  category: FitCategory | 'Drinks';
  kind: VerdictKind;
  word: string;
  proof: Proof;
  does: string;
  why: string;
  title: string;
  heads: [string, string, string];
  lines: Array<{ what: string; here: string; there: string }>;
  note: string;
  products: number;
  share: number;
  sold: number | null;
  weight: number;
}

const DOES: Record<Exclude<VerdictKind, 'fine'>, (category: FitCategory) => string> = {
  more: (category) => `add ${NOUN[category]}`,
  fewer: (category) => `trim ${NOUN[category]}`,
  entry: (category) => `add low-price ${NOUN[category]}`,
  price: (category) => `lower ${category === 'Flower' ? 'flower' : category === 'Vape' ? 'vape' : NOUN[category].replace(/s$/, '')} prices`,
};
const WORD: Record<VerdictKind, string> = { more: 'Add more', fewer: 'Carry fewer', entry: 'Add a low price', price: 'Lower prices', fine: 'Leave it alone' };
const percentText = (value: number): string => `${value < 0.1 ? Number((value * 100).toFixed(1)) : Math.round(value * 100)}%`;
const menuSize = (store: MenuFitStore): number => FIT_CATEGORIES.reduce((sum, category) => sum + (store.shelf[category]?.products ?? 0), 0);
const ONE: Record<FitCategory, string> = { Flower: 'flower', Vape: 'vape', 'Pre-Rolls': 'pre-roll', Concentrates: 'concentrate', Edibles: 'edible' };
const US = 'Hi-Pointe';

export const plainForm = (formWeight: string): string => lowerForm(formWeight).replace(/^single pre-roll/, 'pre-roll');

export type CategoryVerdict = Verdict & { category: FitCategory };

export function verdicts(fit: MenuFit): CategoryVerdict[] {
  const home = homeOf(fit);
  const rivals = rivalsOf(fit);
  if (home === undefined || rivals.length === 0) return [];
  const names = rivals.map((store) => store.name);
  return FIT_CATEGORIES.flatMap((category): CategoryVerdict[] => {
    const mine = home.shelf[category];
    const theirs = rivals.flatMap((store) => (store.shelf[category] === undefined ? [] : [{ store, ...store.shelf[category] }]));
    if (mine === undefined || mine.products === 0 || theirs.length === 0) return [];
    const share = mine.products / menuSize(home);
    const sold = fit.sales?.categories.find((row) => row.category === category)?.share ?? null;
    const change = fit.sales?.categories.find((row) => row.category === category)?.change ?? null;
    const counts = theirs.map((row) => row.products);
    const [least, most] = [Math.min(...counts), Math.max(...counts)];
    const cheaper = theirs.filter((row) => mine.lowest > row.lowest * ENTRY);
    const wide = fit.gaps.filter((gap) => gap.category === category && gap.lowest <= gap.price * (1 - PRICE_GAP));
    const base = { category, products: mine.products, share, sold };
    const worth = sold ?? 1 / FIT_CATEGORIES.length;
    const made = (kind: VerdictKind, proof: Proof, why: string, detail: Pick<Verdict, 'title' | 'heads' | 'lines'>, note: string, size: number): CategoryVerdict[] => [
      { ...base, kind, word: WORD[kind], proof, does: kind === 'fine' ? '' : DOES[kind](category), why, ...detail, note, weight: worth * size },
    ];

    if (least > mine.products * FEWER) {
      const wanted = fit.missing.filter((row) => row.category === category).slice(0, SHOWN);
      return made(
        'more',
        {
          what: `${category} on the menu`,
          bars: [
            { who: US, value: mine.products, text: count(mine.products), home: true },
            { who: 'Fewest nearby', value: least, text: count(least), home: false },
            { who: 'Most nearby', value: most, text: count(most), home: false },
          ],
        },
        `Hi-Pointe has ${count(mine.products)} ${NOUN[category]}. The nearby stores have ${count(least)} to ${count(most)} each.${change !== null && change > 0 ? ` District ${fit.sales!.district} sales of ${NOUN[category]} rose ${Math.round(change * 100)}% from ${fit.sales!.fromYear} to ${fit.sales!.year}.` : ''}`,
        {
          title: `${category === 'Flower' || category === 'Vape' ? category : category.replace(/s$/, '')} brands to add`,
          heads: ['Brand', 'Its other products at Hi-Pointe', `Its ${NOUN[category]} nearby`],
          lines: wanted.map((row) => ({ what: row.brand, here: row.carried ? 'Yes' : 'None', there: `${row.stores === rivals.length ? 'All' : `${row.stores} of`} ${rivals.length} stores, from ${money(row.lowest)}` })),
        },
        'Start with a brand Hi-Pointe already buys from.',
        least / mine.products - 1,
      );
    }
    if (sold !== null && share >= sold * CROWDED && share > Math.max(...theirs.map((row) => row.products / menuSize(row.store)))) {
      const kinds = new Set<string>();
      const same = fit.crowded.filter((row) => row.category === category && !kinds.has(row.formWeight) && kinds.add(row.formWeight)).slice(0, LINES);
      return made(
        'fewer',
        {
          what: SHARES,
          bars: [
            { who: `${US}’s menu`, value: share, text: percentText(share), home: true },
            { who: `District ${fit.sales!.district} sales`, value: sold, text: percentText(sold), home: false },
          ],
        },
        `${category} are ${percentText(share)} of Hi-Pointe’s products and ${percentText(sold)} of dispensary sales in District ${fit.sales!.district}.`,
        { title: `Where ${NOUN[category]} repeat`, heads: ['Kind', 'Same price', 'How many'], lines: same.map((row) => ({ what: row.formWeight, here: money(row.price), there: count(row.products) })) },
        CHECK_UNITS,
        share / sold - 1,
      );
    }
    if (cheaper.length > 1) {
      const lowest = [...cheaper].sort((a, b) => a.lowest - b.lowest);
      const steps = [...new Set(lowest.map((row) => row.lowest))].slice(0, LINES);
      return made(
        'entry',
        {
          what: `Lowest price for a ${ONE[category]}`,
          bars: [
            { who: US, value: mine.lowest, text: money(mine.lowest), home: true },
            { who: storeNameParts(lowest[0]!.store.name).name, value: lowest[0]!.lowest, text: money(lowest[0]!.lowest), home: false },
          ],
        },
        `The lowest price at Hi-Pointe is ${money(mine.lowest)}. ${cheaper.length} of ${theirs.length} nearby stores start lower.`,
        { title: `Lowest ${ONE[category]} price by store`, heads: ['Store', 'At Hi-Pointe', 'There'], lines: steps.map((price) => ({ what: storesText(lowest.filter((row) => row.lowest === price).map((row) => row.store.name), names).replace(/^./, (letter) => letter.toUpperCase()), here: money(mine.lowest), there: money(price) })) },
        'A low first price brings in the person who is comparing menus.',
        mine.lowest / lowest[0]!.lowest - 1,
      );
    }
    if (wide.length >= LINES) {
      const seen = new Set<string>();
      const lines = [...wide].sort((a, b) => b.price - b.lowest - (a.price - a.lowest)).filter((gap) => !seen.has(gap.brand) && seen.add(gap.brand)).slice(0, SHOWN);
      const ounces = category === 'Flower' && fit.ounceDiscount > 0 ? lines.find((gap) => gap.formWeight.endsWith(', 28 g')) : undefined;
      return made(
        'price',
        {
          what: `${lines[0]!.brand} ${plainForm(lines[0]!.formWeight)}`,
          bars: [
            { who: US, value: lines[0]!.price, text: money(lines[0]!.price), home: true },
            { who: storeNameParts(lines[0]!.lowestAt[0]!).name, value: lines[0]!.lowest, text: money(lines[0]!.lowest), home: false },
          ],
        },
        `The same products cost less nearby. The widest gap is ${money(lines[0]!.price - lines[0]!.lowest)}, on ${lines[0]!.brand} ${plainForm(lines[0]!.formWeight)}.`,
        { title: `Same ${category === 'Flower' ? 'flower' : NOUN[category]}, lower price nearby`, heads: ['Product', 'At Hi-Pointe', 'Lowest nearby'], lines: lines.map((gap) => ({ what: `${gap.brand}, ${plainForm(gap.formWeight)}`, here: money(gap.price), there: `${money(gap.lowest)} at ${storesText(gap.lowestAt, names)}` })) },
        ounces === undefined ? 'Match these first. They are the ones people can compare.' : `The Deals page takes ${Math.round(fit.ounceDiscount * 100)}% off an ounce. If that comes off this price, ${ounces.brand} is ${money(ounces.price * (1 - fit.ounceDiscount))}. Show that price on the menu.`,
        (Math.max(...lines.map((gap) => gap.price / gap.lowest)) - 1) * (fit.pricedOver.find((row) => row.category === category)?.share ?? 0),
      );
    }
    return made('fine', { what: '', bars: [] }, `${count(mine.products)} products, from ${money(mine.lowest)}. The nearby stores have ${count(least)} to ${count(most)}.`, { title: '', heads: ['', '', ''], lines: [] }, '', 0);
  });
}

export const worstFirst = <V extends Verdict>(all: V[]): V[] => all.filter((verdict) => verdict.kind !== 'fine').sort((a, b) => b.weight - a.weight);

export function menuAnswer(all: Verdict[]): string {
  const said = joined(worstFirst(all).slice(0, 3).map((verdict) => verdict.does));
  return said === '' ? 'The menu holds up in every category.' : `${said.replace(/^./, (letter) => letter.toUpperCase())}.`;
}

export function drinksVerdict(fit: MenuFit): Verdict | null {
  const home = homeOf(fit);
  const products = fit.drinks.reduce((sum, row) => sum + row.products, 0);
  if (home === undefined || products === 0) return null;
  const share = products / menuSize(home);
  if (share < DRINKS_SOLD.share * CROWDED) return null;
  return {
    category: 'Drinks',
    kind: 'fewer',
    word: WORD.fewer,
    does: 'trim drinks',
    proof: {
      what: SHARES,
      bars: [
        { who: `${US}’s menu`, value: share, text: percentText(share), home: true },
        { who: 'U.S. sales', value: DRINKS_SOLD.share, text: percentText(DRINKS_SOLD.share), home: false },
      ],
    },
    why: `Hi-Pointe lists ${count(products)} drinks, mixes and syrups. They were ${percentText(DRINKS_SOLD.share)} of U.S. cannabis sales in ${DRINKS_SOLD.period} (${DRINKS_SOLD.source}).`,
    title: 'Drinks on the menu now, by brand',
    heads: ['Brand', 'Drinks', 'Prices'],
    lines: fit.drinks.slice(0, DRINK_BRANDS).map((row) => ({ what: row.brand, here: count(row.products), there: row.lowest === row.highest ? money(row.lowest) : `${money(row.lowest)} to ${money(row.highest)}` })),
    note: CHECK_UNITS,
    products,
    share,
    sold: DRINKS_SOLD.share,
    weight: DRINKS_SOLD.share * (share / DRINKS_SOLD.share - 1),
  };
}

export interface Edge {
  need: Need;
  own: number;
  theirs: number;
}

export function edges(fit: MenuFit, storeId: number): { ours: Edge[]; theirs: Edge[] } {
  const home = homeOf(fit);
  const store = rivalsOf(fit).find((each) => each.id === storeId);
  if (home === undefined || store === undefined) return { ours: [], theirs: [] };
  const all = NEEDS.map((need): Edge => ({ need, own: needOf(home, need.id), theirs: needOf(store, need.id) })).filter((edge) => Math.max(edge.own, edge.theirs) > SCARCE);
  const lead = (more: number, less: number): number => (more + 1) / (less + 1);
  const pick = (keep: (edge: Edge) => [number, number]): Edge[] =>
    all.filter((edge) => lead(...keep(edge)) >= ENTRY).sort((a, b) => lead(...keep(b)) - lead(...keep(a))).slice(0, LINES);
  return { ours: pick((edge) => [edge.own, edge.theirs]), theirs: pick((edge) => [edge.theirs, edge.own]) };
}

export function winAnswer(name: string, found: { ours: Edge[]; theirs: Edge[] }, match: Pick<HeadToHead, 'sharedProducts' | 'competitorLower'> | undefined): string {
  const short = storeNameParts(name).name;
  const said = found.ours.length === 0 ? `${short} is stronger on everything counted here.` : `Beat ${short} on ${joined(found.ours.map((edge) => edge.need.short))}.`;
  return match !== undefined && match.competitorLower * 2 > match.sharedProducts ? `${said} Close the price gap first.` : said;
}

export const complaintsOf = (voice: Pick<StoreVoice, 'complaints'> | undefined): StoreVoice['complaints'] => (voice?.complaints ?? []).slice(0, 2);
export const strongOn = (fit: MenuFit, storeId: number): string => {
  const top = edges(fit, storeId).theirs[0];
  return top === undefined ? '' : `Stronger on ${top.need.short}`;
};
