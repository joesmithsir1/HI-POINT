import type { BuyingFactor, HeadToHead, LocalBuying, MenuFit, MenuFitStore, NeedId, StoreVoice } from '../../src/shared/api';
import { spanOf } from '../../src/shared/store-hours';
import { addDays, monthYear } from './dates';
import { count } from './format';
import { lowerForm, money } from './target-moves';
import { storeNameParts } from './sections';
import { brandsNotHere, fullest, lowGaps, mixRows, sellersIn, shareText, shortKind, soldAt } from './what-sells';

export const FIT_CATEGORIES = ['Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles'] as const;
export type FitCategory = (typeof FIT_CATEGORIES)[number];

const LATE_MINUTE = 20 * 60;
const FEWER = 1.5;
const CROWDED = 2;
const SHORT = 1.25;
const CLOSES = 0.5;
const FREE = 1;
const ENTRY = 1.25;
const PRICE_GAP = 0.1;
const LINES = 3;
const MENU_DAYS = 2;
const SCARCE = 5;
const SHOWN = 4;
const SAID = 4;
const DRINK_BRANDS = 6;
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
  { id: 'ounce', name: 'An ounce for $200 or less', short: 'ounces at $200 or less', who: 'Price affects what people buy more than anything else.', behind: 'Show the ounce price after the discount.' },
  { id: 'vape', name: 'A vape for $25 or less', short: 'low-price vapes', who: 'Vape is the largest part of what Generation Z spends, 39%.', behind: 'Look at 1 gram cartridges first. Sales of 0.5 gram vapes are falling.' },
  { id: 'preRolls', name: 'A wide choice of pre-rolls', short: 'pre-rolls', who: 'Pre-rolls take 16% to 19% of what men and women spend.', behind: 'Swap slow ones for the brands every nearby store carries.' },
  { id: 'strong', name: '25% THC or higher for $30 or less', short: 'strong flower at $30 or less', who: 'THC is second to price in what people look at.', behind: 'Bring in more flower at 25% THC or higher, priced at $25 to $30 for 3.5 grams.' },
  { id: 'gram', name: 'Flower by the gram', short: 'flower by the gram', who: 'A gram lets someone try a strain before buying more of it.', behind: 'Put more strains at the deli counter.' },
  { id: 'hash', name: 'Hash', short: 'hash', who: '37% of people who buy a concentrate on a first visit come back, more than for flower.', behind: 'Add hash.' },
  { id: 'cbn', name: 'Edibles with CBN', short: 'edibles with CBN', who: '69% of women who use cannabis say it is to sleep better.', behind: 'Put the edibles with CBN together so people can find them.' },
  { id: 'small', name: 'Edibles at 2.5 mg or less a piece', short: 'small-dose edibles', who: '33% of people new to cannabis would choose an edible first.', behind: 'Swap slow edibles for ones at 2.5 mg a piece.' },
  { id: 'late', name: 'Hours open after 8 PM each week', short: 'evening hours', who: 'Generation Z spends more than 30% of its money after 7 PM.', behind: 'Try later hours on the nights the store closes at 8.' },
];

export function placeText(factor: BuyingFactor, buying: LocalBuying): string {
  return factor.place === 1 ? `, the lowest share of the state’s ${buying.districts} districts` : factor.place === buying.districts ? `, the highest share of the state’s ${buying.districts} districts` : '';
}

const whoText = (need: Need, buying: LocalBuying | null): string => {
  if (buying === null || (need.id !== 'ounce' && need.id !== 'strong')) return need.who;
  const [name, factor] = need.id === 'ounce' ? (['Price', buying.price] as const) : (['THC', buying.thc] as const);
  return `${name} affects what ${percentText(factor.share)} of District ${buying.district} consumers buy${placeText(factor, buying)}.`;
};

export function lateHours(hours: string[] | null): number {
  if (hours === null) return 0;
  return hours.reduce((sum, day) => {
    const span = spanOf(day);
    return span === null || span === 'closed' ? sum : sum + Math.max(0, span.closes - LATE_MINUTE) / 60;
  }, 0);
}

export const needOf = (store: MenuFitStore, need: NeedId): number => (need === 'late' ? lateHours(store.hours) : store.needs[need]);
export const needText = (value: number): string => count(Math.round(value));
export function widestGap(fit: Pick<MenuFit, 'gaps' | 'bulk'>): (MenuFit['gaps'][number] & { off: number; paid: number }) | undefined {
  return fit.gaps.map((gap) => {
    const off = bulkOff(fit.bulk, gap.formWeight);
    return { ...gap, off, paid: gap.price * (1 - off) };
  }).sort((a, b) => b.paid - b.lowest - (a.paid - a.lowest))[0];
}

export const menusAreOld = (capturedOn: string | null, today: string): boolean => capturedOn !== null && capturedOn < addDays(today, -MENU_DAYS);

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
    return { ...need, who: whoText(need, fit.buying), standing, own, most, leaders: [home, ...rivals].filter((store) => needOf(store, need.id) === most && most > 0) };
  }).sort((a, b) => order.indexOf(a.standing) - order.indexOf(b.standing) || a.own / a.most - b.own / b.most);
}

export function needsAnswer(rows: NeedRow[]): string {
  const [leads, open] = [rows.filter((row) => row.standing === 'lead'), rows.filter((row) => row.standing === 'open')];
  const first = leads.length === 0 ? 'Every need here is served better by a competitor.' : `Hi-Pointe leads on ${joined(leads.map((row) => row.short))}.`;
  return open.length === 0 ? first : `${first} No store nearby leads on ${joined(open.map((row) => row.short))}.`;
}

export type VerdictKind = 'show' | 'more' | 'fewer' | 'entry' | 'swap' | 'price' | 'fine';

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
  show: (category) => `show ${NOUN[category]} prices after the discount`,
  swap: (category) => `change which ${NOUN[category]} you carry`,
  more: (category) => `add ${NOUN[category]}`,
  fewer: (category) => `trim ${NOUN[category]}`,
  entry: (category) => `add low-price ${NOUN[category]}`,
  price: (category) => `lower ${category === 'Flower' ? 'flower' : category === 'Vape' ? 'vape' : NOUN[category].replace(/s$/, '')} prices`,
};
const WORD: Record<VerdictKind, string> = { show: 'Show the real price', swap: 'Change which ones', more: 'Add more', fewer: 'Carry fewer', entry: 'Add a low price', price: 'Lower prices', fine: 'Leave it alone' };
const percentText = shareText;
const menuSize = (store: MenuFitStore): number => FIT_CATEGORIES.reduce((sum, category) => sum + (store.shelf[category]?.products ?? 0), 0);
const ONE: Record<FitCategory, string> = { Flower: 'flower', Vape: 'vape', 'Pre-Rolls': 'pre-roll', Concentrates: 'concentrate', Edibles: 'edible' };
const US = 'Hi-Pointe';
const roundMoney = (value: number): string => `$${Math.round(value)}`;

export const plainForm = (formWeight: string): string => lowerForm(formWeight).replace(/^single pre-roll/, 'pre-roll');

export function bulkOff(bulk: MenuFit['bulk'], formWeight: string): number {
  const grams = Number(/, ([\d.]+) g$/.exec(formWeight)?.[1] ?? 0);
  return formWeight.startsWith('Whole flower') ? (bulk.find((offer) => offer.grams === grams)?.off ?? 0) : 0;
}

export const hereText = (price: number, off: number): string => (off === 0 ? money(price) : `${money(price * (1 - off))} after ${Math.round(off * 100)}% off ${money(price)}`);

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
    const lows = lowGaps(fit, category, ENTRY);
    const [low] = lows;
    const nameOf = (id: number): string => fit.stores.find((store) => store.id === id)?.name ?? '';
    const gaps = fit.gaps.filter((gap) => gap.category === category).map((gap) => {
      const off = bulkOff(fit.bulk, gap.formWeight);
      return { ...gap, off, paid: gap.price * (1 - off) };
    });
    const wide = gaps.filter((gap) => gap.lowest <= gap.paid * (1 - PRICE_GAP));
    const shown = [...gaps].sort((a, b) => b.price - b.lowest - (a.price - a.lowest))[0];
    const base = { category, products: mine.products, share, sold };
    const worth = sold ?? 1 / FIT_CATEGORIES.length;
    const now = fit.state?.categories.find((row) => row.category === category)?.change ?? null;
    const grew = now !== null ? ` Missouri sales of ${NOUN[category]} ${now < 0 ? 'fell' : 'rose'} ${percentText(Math.abs(now))} in the year to ${monthYear(fit.state!.month)}.` : change !== null && change > 0 ? ` District ${fit.sales!.district} sales of ${NOUN[category]} rose ${Math.round(change * 100)}% from ${fit.sales!.fromYear} to ${fit.sales!.year}.` : '';
    const growing = (now ?? change ?? 0) > 0;
    const sellers = sellersIn(fit, category);
    const have = sellers.filter((row) => soldAt(row, home.id) !== null).length;
    const carries = sellers.length === 0 ? '' : ` Hi-Pointe has ${have === 0 ? 'none' : count(have)} of Missouri’s ${count(sellers.length)} best-selling ${category === 'Flower' ? 'flowers' : NOUN[category]}.`;
    const far = mixRows(fit, category).filter((row) => row.far !== null && !(row.split === 'Type' && row.label === 'Drinks'));
    const mixed = far.map((row) => ` ${row.label} are ${percentText(row.own)} of Hi-Pointe’s ${NOUN[category]} and ${percentText(row.share!)} of ${row.area} sales.`).join('');
    const short = shortKind(fit, category);
    const kindGap = short === null ? '' : ` ${count(short.sold)} of the ${count(sellers.length)} are ${short.kind}. Hi-Pointe has ${count(short.products)} of those among its ${count(mine.products)}.`;
    const wanted = fit.missing.filter((row) => row.category === category).slice(0, SHOWN);
    const wantedRows = wanted.map((row) => ({ what: row.brand, here: row.carried ? 'Yes' : 'None', there: `${row.stores === rivals.length ? 'All' : `${row.stores} of`} ${rivals.length} stores, from ${money(row.lowest)}` }));
    const leaders = brandsNotHere(fit, sellers).slice(0, SHOWN);
    const leaderRows = leaders.map(({ brand, sellers: rows, stores }) => {
      const paid = rows.map((row) => row.paid).filter((price) => price > 0);
      const [from, to] = [Math.min(...paid), Math.max(...paid)];
      return {
        what: brand,
        here: `${rows.length} of the top ${sellers.length}${paid.length === 0 ? '' : `, ${money(from)}${from === to ? '' : ` to ${money(to)}`}`}`,
        there: stores.length === 0 ? 'None' : storesText(rivals.filter((store) => stores.includes(store.id)).map((store) => store.name), names).replace(/^./, (letter) => letter.toUpperCase()),
      };
    });
    const wantedHeads: Verdict['heads'] = ['Brand', 'Its other products at Hi-Pointe', `Its ${NOUN[category]} nearby`];
    const brandsOf = category === 'Flower' || category === 'Vape' ? category : category.replace(/s$/, '');
    const shares = (kept: number): Proof => ({
      what: SHARES,
      bars: [
        { who: `${US}’s menu`, value: share, text: percentText(share), home: true },
        { who: `District ${fit.sales!.district} sales`, value: kept, text: percentText(kept), home: false },
      ],
    });
    const made = (kind: VerdictKind, proof: Proof, why: string, detail: Pick<Verdict, 'title' | 'heads' | 'lines'>, note: string, size: number): CategoryVerdict[] => [
      { ...base, kind, word: WORD[kind], proof, does: kind === 'fine' ? '' : DOES[kind](category), why, ...detail, note, weight: size },
    ];

    if (sold !== null && share * SHORT < sold && least > mine.products * FEWER) {
      return made('more', shares(sold), `${category} are ${percentText(share)} of Hi-Pointe’s products and ${percentText(sold)} of dispensary sales in District ${fit.sales!.district}.${grew}`, { title: `${brandsOf} brands to add`, heads: wantedHeads, lines: wantedRows }, 'Start with a brand Hi-Pointe already buys from.', sold - share);
    }
    if (sold !== null && share >= sold * CROWDED && share > Math.max(...theirs.map((row) => row.products / menuSize(row.store)))) {
      return made(
        'fewer',
        shares(sold),
        `${category} are ${percentText(share)} of Hi-Pointe’s products and ${percentText(sold)} of dispensary sales in District ${fit.sales!.district}.${grew}${mixed}${carries}${kindGap}`,
        { title: `Where Hi-Pointe has the most ${NOUN[category]}`, heads: ['Type and size', 'At Hi-Pointe', 'Each nearby store'], lines: fullest(fit, category).slice(0, SHOWN) },
        CHECK_UNITS,
        share - sold,
      );
    }
    if (shown !== undefined && shown.off > 0 && shown.price - shown.paid >= (shown.price - shown.lowest) * CLOSES) {
      const seen = new Set<string>();
      const lines = gaps.filter((gap) => gap.off === shown.off).sort((a, b) => b.price - b.lowest - (a.price - a.lowest)).filter((gap) => !seen.has(gap.brand) && seen.add(gap.brand)).slice(0, SHOWN);
      const there = storeNameParts(shown.lowestAt[0]!).name;
      const left = shown.paid - shown.lowest;
      return made(
        'show',
        {
          what: `${shown.brand} ${plainForm(shown.formWeight)}`,
          bars: [
            { who: 'On the menu', value: shown.price, text: money(shown.price), home: true },
            { who: `After ${Math.round(shown.off * 100)}% off`, value: shown.paid, text: money(shown.paid), home: true },
            { who: there, value: shown.lowest, text: money(shown.lowest), home: false },
          ],
        },
        `The menu says ${money(shown.price)}. Hi-Pointe’s own discount makes it ${money(shown.paid)}${left > 0 ? `, so ${there} is ${roundMoney(left)} lower, not ${roundMoney(shown.price - shown.lowest)}` : `, which is lower than ${there}`}.${fit.priceComplaint === '' ? '' : ` ${fit.priceComplaint}`}${carries}`,
        { title: 'Flower prices to show after the discount', heads: ['Product', 'At Hi-Pointe', 'Lowest nearby'], lines: lines.map((gap) => ({ what: `${gap.brand}, ${plainForm(gap.formWeight)}`, here: hereText(gap.price, gap.off), there: `${money(gap.lowest)} at ${storesText(gap.lowestAt, names)}` })) },
        `Check at the register that the ${Math.round(shown.off * 100)}% comes off this price. If it does, showing it on the menu costs nothing.`,
        FREE + worth,
      );
    }
    if (sold !== null && growing && (leaderRows.length > 0 ? have * 2 < sellers.length : wanted.filter((row) => row.stores * 2 > rivals.length).length >= LINES)) {
      return made(
        'swap',
        shares(sold),
        `The number of ${NOUN[category]} is about right. The question is which ones.${grew}${carries}${mixed}`,
        leaderRows.length > 0
          ? { title: 'Brands behind the best sellers Hi-Pointe does not have', heads: ['Brand', 'In the top 10, and price paid', 'Nearby stores with the brand'], lines: leaderRows }
          : { title: `${brandsOf} brands most nearby stores carry and Hi-Pointe does not`, heads: wantedHeads, lines: wantedRows },
        'Bring one in for each slow seller you take out.',
        worth * Math.min(1, now ?? change ?? 0),
      );
    }
    if (low !== undefined) {
      return made(
        'entry',
        {
          what: `Lowest price: ${low.what.replace(/^./, (letter) => letter.toLowerCase())}`,
          bars: [
            { who: US, value: low.own, text: money(low.own), home: true },
            { who: storeNameParts(nameOf(low.lower[0]!.storeId)).name, value: low.lower[0]!.lowest, text: money(low.lower[0]!.lowest), home: false },
          ],
        },
        `Hi-Pointe’s lowest is ${money(low.own)}. ${low.lower.length} of ${theirs.length} nearby stores start lower on the same type and size.${mixed}${carries}`,
        { title: 'Same type and size, lower start nearby', heads: ['Type and size', 'Lowest at Hi-Pointe', 'Lowest nearby'], lines: lows.slice(0, SHOWN).map((gap) => ({ what: gap.what, here: money(gap.own), there: `${money(gap.lower[0]!.lowest)} at ${storeNameParts(nameOf(gap.lower[0]!.storeId)).name}` })) },
        'A low first price brings in the person who is comparing menus.',
        worth * (low.own / low.lower[0]!.lowest - 1),
      );
    }
    if (wide.length >= LINES) {
      const seen = new Set<string>();
      const lines = [...wide].sort((a, b) => b.paid - b.lowest - (a.paid - a.lowest)).filter((gap) => !seen.has(gap.brand) && seen.add(gap.brand)).slice(0, SHOWN);
      return made(
        'price',
        {
          what: `${lines[0]!.brand} ${plainForm(lines[0]!.formWeight)}`,
          bars: [
            { who: US, value: lines[0]!.paid, text: money(lines[0]!.paid), home: true },
            { who: storeNameParts(lines[0]!.lowestAt[0]!).name, value: lines[0]!.lowest, text: money(lines[0]!.lowest), home: false },
          ],
        },
        `The same products cost less nearby. The widest gap is ${money(lines[0]!.paid - lines[0]!.lowest)}, on ${lines[0]!.brand} ${plainForm(lines[0]!.formWeight)}.${carries}`,
        { title: `Same ${category === 'Flower' ? 'flower' : NOUN[category]}, lower price nearby`, heads: ['Product', 'At Hi-Pointe', 'Lowest nearby'], lines: lines.map((gap) => ({ what: `${gap.brand}, ${plainForm(gap.formWeight)}`, here: hereText(gap.price, gap.off), there: `${money(gap.lowest)} at ${storesText(gap.lowestAt, names)}` })) },
        'Check what each one costs before changing its price.',
        worth * (Math.max(...lines.map((gap) => gap.paid / gap.lowest)) - 1) * (fit.pricedOver.find((row) => row.category === category)?.share ?? 0),
      );
    }
    return made('fine', { what: '', bars: [] }, `${count(mine.products)} products, from ${money(mine.lowest)}. The nearby stores have ${count(least)} to ${count(most)}.`, { title: '', heads: ['', '', ''], lines: [] }, '', 0);
  });
}

export const worstFirst = <V extends Verdict>(all: V[]): V[] => all.filter((verdict) => verdict.kind !== 'fine').sort((a, b) => b.weight - a.weight);

const upper = (text: string): string => text.replace(/^./, (letter) => letter.toUpperCase());

export function menuAnswer(all: Verdict[]): string {
  const first = worstFirst(all).slice(0, SAID);
  const trims = first.filter((verdict) => verdict.kind === 'fewer');
  const said = first.flatMap((verdict) => (verdict.kind !== 'fewer' ? [verdict.does] : verdict === trims[0] ? [`trim ${joined(trims.map((each) => each.does.replace(/^trim /, '')))}`] : []));
  return said.length === 0 ? 'The menu holds up in every category.' : `${said.map(upper).join('. ')}.`;
}

export function drinksVerdict(fit: MenuFit): Verdict | null {
  const home = homeOf(fit);
  const products = fit.drinks.reduce((sum, row) => sum + row.products, 0);
  if (home === undefined || products === 0) return null;
  const share = products / menuSize(home);
  const sold = fit.state?.categories.find((row) => row.category === 'Drinks')?.share;
  if (sold === undefined || share < sold * CROWDED) return null;
  return {
    category: 'Drinks',
    kind: 'fewer',
    word: WORD.fewer,
    does: 'trim drinks',
    proof: {
      what: SHARES,
      bars: [
        { who: `${US}’s menu`, value: share, text: percentText(share), home: true },
        { who: 'Missouri sales', value: sold, text: percentText(sold), home: false },
      ],
    },
    why: `Hi-Pointe lists ${count(products)} drinks, mixes and syrups, counted in edibles too. They were ${percentText(sold)} of Missouri cannabis sales in ${monthYear(fit.state!.month)} (${fit.state!.source}).`,
    title: 'Drinks on the menu now, by brand',
    heads: ['Brand', 'Drinks', 'Prices'],
    lines: fit.drinks.slice(0, DRINK_BRANDS).map((row) => ({ what: row.brand, here: count(row.products), there: row.lowest === row.highest ? money(row.lowest) : `${money(row.lowest)} to ${money(row.highest)}` })),
    note: CHECK_UNITS,
    products,
    share,
    sold,
    weight: share - sold,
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
  return match !== undefined && match.competitorLower * 2 > match.sharedProducts ? `${said} Its menu prices are lower on most of what both sell.` : said;
}

export const complaintsOf = (voice: Pick<StoreVoice, 'complaints'> | undefined): StoreVoice['complaints'] => (voice?.complaints ?? []).slice(0, 2);
export const strongOn = (fit: MenuFit, storeId: number): string => {
  const top = edges(fit, storeId).theirs[0];
  return top === undefined ? '' : `Stronger on ${top.need.short}`;
};
