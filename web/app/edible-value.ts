import type { EdiblePrice, LowerPricedProduct } from '../../src/shared/api';

export type EdibleBasis = 'price' | 'outTheDoorAdultUse' | 'outTheDoorMedical';

export interface Priced extends EdiblePrice {
  paid: number;
  perHundred: number;
}

export interface AmountRow {
  thcMg: number;
  stores: Priced[];
  hiPointe: Priced | null;
  competitor: Priced | null;
}

const SAME_PRICE = 1;
export const ALL_KINDS = 'all';
const KIND_ORDER = ['Gummies and chews', 'Chocolate', 'Drinks', 'Syrups', 'Capsules and tablets', 'Other'];

export const kindsIn = (prices: EdiblePrice[]): string[] => KIND_ORDER.filter((kind) => prices.some((row) => row.kind === kind));

export function pricesFor(prices: EdiblePrice[], kind: string, promotional: boolean, basis: EdibleBasis): Priced[] {
  return prices
    .filter((row) => row.promotional === promotional && (kind === ALL_KINDS || row.kind === kind))
    .map((row) => ({ ...row, paid: row[basis], perHundred: (row[basis] / row.thcMg) * 100 }));
}

const firstPerStore = (rows: Priced[]): Priced[] => {
  const found = new Map<string, Priced>();
  for (const row of rows) if (!found.has(row.store)) found.set(row.store, row);
  return [...found.values()];
};

export const bestByStore = (rows: Priced[]): Priced[] => firstPerStore([...rows].sort((a, b) => a.perHundred - b.perHundred || b.thcMg - a.thcMg));

export function amountRows(rows: Priced[]): AmountRow[] {
  return [...new Set(rows.map((row) => row.thcMg))]
    .sort((a, b) => a - b)
    .map((thcMg) => {
      const stores = firstPerStore(rows.filter((row) => row.thcMg === thcMg).sort((a, b) => a.paid - b.paid || a.milesFromHiPointe - b.milesFromHiPointe));
      return { thcMg, stores, hiPointe: stores.find((row) => row.isHiPointe) ?? null, competitor: stores.find((row) => !row.isHiPointe) ?? null };
    })
    .filter((row) => row.stores.length > 1 || row.hiPointe !== null);
}

export function standingAt(row: AmountRow): 'lower' | 'same' | 'higher' | 'alone' | 'absent' {
  if (row.hiPointe === null) return 'absent';
  if (row.competitor === null) return 'alone';
  const gap = row.hiPointe.paid - row.competitor.paid;
  return Math.abs(gap) <= SAME_PRICE ? 'same' : gap < 0 ? 'lower' : 'higher';
}

export const piecesText = (pieces: number | null): string => (pieces === null || pieces <= 1 ? '' : `${pieces} pieces`);

export function piecesNote({ category, pieces }: Pick<LowerPricedProduct, 'category' | 'pieces'>): string {
  if (category !== 'Edibles') return '';
  const [ours, theirs] = [piecesText(pieces.hiPointe), piecesText(pieces.competitor)];
  if (ours === theirs) return ours === '' ? '' : `, ${ours}`;
  return `. ${[ours === '' ? '' : `Hi-Pointe: ${ours}`, theirs === '' ? '' : `Competitor: ${theirs}`].filter((part) => part !== '').join('. ')}`;
}

export function valueFinding(rows: AmountRow[], best: Priced[]): string {
  const first = best[0];
  if (first === undefined) return '';
  const both = rows.filter((row) => row.hiPointe !== null && row.competitor !== null);
  const count = (standing: string): number => both.filter((row) => standingAt(row) === standing).length;
  const place = best.findIndex((row) => row.isHiPointe);
  const lead = `${first.store} has the most THC for the money: ${first.thcMg.toLocaleString('en-US')} mg for $${first.paid.toFixed(2)}.`;
  const ours = place < 0 ? ' Hi-Pointe has none of these.' : place === 0 ? '' : ` Hi-Pointe is number ${place + 1} of ${best.length}.`;
  return `${lead}${ours}${both.length === 0 ? '' : ` Of the ${both.length} amounts of THC that Hi-Pointe and a competitor both sell, Hi-Pointe has the lowest price on ${count('lower')}, the same on ${count('same')}, and a competitor is lower on ${count('higher')}.`}`;
}
