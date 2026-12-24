import type { EdiblePrice, LowerPricedProduct } from '../../src/shared/api';

export type EdibleBasis = 'price' | 'outTheDoorAdultUse' | 'outTheDoorMedical';

export interface Priced extends EdiblePrice {
  paid: number;
}

export interface AmountRow {
  thcMg: number;
  hiPointe: Priced;
  competitor: Priced;
}

const SAME_PRICE = 1;

const lowest = (rows: Priced[]): Priced | undefined => [...rows].sort((a, b) => a.paid - b.paid)[0];

export function besideAt(prices: EdiblePrice[], competitor: string, basis: EdibleBasis): AmountRow[] {
  const rows = prices.filter((row) => !row.promotional && (row.isHiPointe || row.store === competitor)).map((row) => ({ ...row, paid: row[basis] }));
  return [...new Set(rows.map((row) => row.thcMg))]
    .sort((a, b) => a - b)
    .flatMap((thcMg) => {
      const same = rows.filter((row) => row.thcMg === thcMg);
      const [ours, theirs] = [lowest(same.filter((row) => row.isHiPointe)), lowest(same.filter((row) => !row.isHiPointe))];
      return ours === undefined || theirs === undefined ? [] : [{ thcMg, hiPointe: ours, competitor: theirs }];
    });
}

export function standingAt({ hiPointe, competitor }: AmountRow): 'lower' | 'same' | 'higher' {
  const gap = hiPointe.paid - competitor.paid;
  return Math.abs(gap) <= SAME_PRICE ? 'same' : gap < 0 ? 'lower' : 'higher';
}

export const piecesText = (pieces: number | null): string => (pieces === null || pieces <= 1 ? '' : `${pieces} pieces`);

export const describedAt = (row: Priced): string => [row.productName, piecesText(row.pieces)].filter((part) => part !== '').join(', ');

export function piecesNote({ category, pieces }: Pick<LowerPricedProduct, 'category' | 'pieces'>): string {
  if (category !== 'Edibles') return '';
  const [ours, theirs] = [piecesText(pieces.hiPointe), piecesText(pieces.competitor)];
  if (ours === theirs) return ours === '' ? '' : `, ${ours}`;
  return `. ${[ours === '' ? '' : `Hi-Pointe: ${ours}`, theirs === '' ? '' : `Competitor: ${theirs}`].filter((part) => part !== '').join('. ')}`;
}
