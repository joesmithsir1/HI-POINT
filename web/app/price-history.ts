import type { HistoryLine, HistoryPoint, SaleMoves, StoreSummary } from '../../src/shared/api';
import { addDays, longDate } from './dates';
import { money } from './format';

export type HistoryBasis = 'price' | 'outTheDoorAdultUse' | 'outTheDoorMedical';

export interface HistoryChange {
  onDate: string;
  before: number | null;
  now: number;
  promo: number | null;
}

export interface HistoryPlot {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  days: number;
  ticks: Array<{ value: number; y: number }>;
  dates: Array<{ iso: string; x: number; anchor: 'start' | 'middle' | 'end' }>;
  x: (iso: string) => number;
  y: (value: number) => number;
}

const day = (iso: string): number => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86400000);

export const daysBetween = (from: string, to: string): number => day(to) - day(from);

export function changesOf(line: HistoryLine, basis: HistoryBasis): HistoryChange[] {
  return line.points.map((point, index) => ({
    onDate: point.onDate,
    before: index === 0 ? null : line.points[index - 1]!.list[basis],
    now: point.list[basis],
    promo: point.promo === null ? null : point.promo[basis],
  }));
}

export function listMoves(line: HistoryLine): number {
  return line.points.filter((point, index) => index > 0 && point.list.price !== line.points[index - 1]!.list.price).length;
}

export function priceOn(line: HistoryLine, iso: string): HistoryPoint | null {
  if (iso > line.seenThrough) return null;
  let found: HistoryPoint | null = null;
  for (const point of line.points) if (point.onDate <= iso) found = point;
  return found;
}

export function finding(line: HistoryLine, basis: HistoryBasis): string {
  const first = line.points[0];
  const last = line.points.at(-1);
  if (first === undefined || last === undefined) return 'No price is recorded yet.';
  const gone = line.goneOn === null ? '' : ` It left the menu on ${longDate(line.goneOn)}.`;
  const difference = Math.round((last.list[basis] - first.list[basis]) * 100) / 100;
  const moves = listMoves(line);
  const since = longDate(first.onDate);
  if (moves === 0) return `The list price has been ${money(last.list[basis])} since ${since}.${gone}`;
  const times = moves === 1 ? 'once' : `${moves} times`;
  if (difference === 0) return `The list price changed ${times} since ${since} and is back at ${money(last.list[basis])}.${gone}`;
  return `The list price is ${money(Math.abs(difference))} ${difference < 0 ? 'lower' : 'higher'} than on ${since}. It changed ${times}, from ${money(first.list[basis])} to ${money(last.list[basis])}.${gone}`;
}

const DATE_APART = 160;
const DATE_FROM_END = 156;

function valueTicks(lowest: number, highest: number): number[] {
  const spread = Math.max(highest - lowest, highest * 0.1, 1);
  const rough = spread / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough)!;
  const from = Math.max(0, Math.floor((lowest - spread * 0.1) / step) * step);
  const ticks: number[] = [];
  for (let value = from; ; value += step) {
    ticks.push(Math.round(value * 100) / 100);
    if (value >= highest + spread * 0.05) return ticks;
  }
}

export function plotFor(lines: HistoryLine[], basis: HistoryBasis, width: number, height: number, pad: { top: number; right: number; bottom: number; left: number }): HistoryPlot {
  const shown = lines.flatMap((line) => line.points.flatMap((point) => [point.list[basis], ...(point.promo === null ? [] : [point.promo[basis]])]));
  const first = lines.map((line) => line.points[0]!.onDate).sort()[0]!;
  const last = [first, ...lines.map((line) => line.seenThrough)].sort().at(-1)!;
  const days = Math.max(1, daysBetween(first, last));
  const values = valueTicks(Math.min(...shown), Math.max(...shown));
  const right = Math.max(pad.left + 40, width - pad.right);
  const bottom = height - pad.bottom;
  const x = (iso: string): number => pad.left + (daysBetween(first, iso) / days) * (right - pad.left);
  const y = (value: number): number => bottom - ((value - values[0]!) / (values.at(-1)! - values[0]!)) * (bottom - pad.top);
  const wanted = Math.min(days, Math.max(1, Math.floor((right - pad.left) / DATE_APART)));
  const marks = Array.from({ length: wanted + 1 }, (_, index) => {
    const iso = addDays(first, Math.round((index * days) / wanted));
    return { iso, x: x(iso), anchor: index === 0 ? ('start' as const) : index === wanted ? ('end' as const) : ('middle' as const) };
  });
  const dates = marks.filter((mark) => mark.anchor !== 'middle' || (mark.x - pad.left >= DATE_FROM_END && right - mark.x >= DATE_FROM_END));
  return { width, height, left: pad.left, right, top: pad.top, bottom, days, ticks: values.map((value) => ({ value, y: y(value) })), dates, x, y };
}

export function listPath(line: HistoryLine, basis: HistoryBasis, plot: HistoryPlot): string {
  const steps = line.points.map((point, index) => {
    const at = plot.y(point.list[basis]).toFixed(1);
    return index === 0 ? `M${plot.x(point.onDate).toFixed(1)} ${at}` : `H${plot.x(point.onDate).toFixed(1)} V${at}`;
  });
  return `${steps.join(' ')} H${plot.x(line.seenThrough).toFixed(1)}`;
}

export function promoSpans(line: HistoryLine, basis: HistoryBasis, plot: HistoryPlot): Array<{ from: number; to: number; y: number }> {
  return line.points.flatMap((point, index) => {
    if (point.promo === null) return [];
    const until = line.points[index + 1]?.onDate ?? line.seenThrough;
    const from = plot.x(point.onDate);
    return [{ from, to: Math.max(from + 3, plot.x(until)), y: plot.y(point.promo[basis]) }];
  });
}

export interface SaleHold {
  storeId: number;
  isHiPointe: boolean;
  days: number;
  onSale: number;
  held: number;
}

export function saleHolds(stores: StoreSummary[], moves: SaleMoves[]): SaleHold[] {
  return stores.flatMap((store) => {
    const row = moves.find((each) => each.storeId === store.id);
    const onSale = store.productsOnPromotion + (store.productsOnOtherSale ?? 0);
    return row === undefined || row.days < 1 || onSale === 0 ? [] : [{ storeId: store.id, isHiPointe: store.isHiPointe, days: row.days, onSale, held: Math.max(0, onSale - row.moved) }];
  });
}

export interface HoldAnswer {
  text: string;
  proof: string;
}

export function holdAnswer(holds: SaleHold[]): HoldAnswer {
  const rivals = holds.filter((row) => !row.isHiPointe);
  const days = Math.max(0, ...rivals.map((row) => row.days));
  const compared = rivals.filter((row) => row.days === days);
  const [onSale, held] = [compared.reduce((sum, row) => sum + row.onSale, 0), compared.reduce((sum, row) => sum + row.held, 0)];
  if (onSale === 0) return { text: 'Find what a product has cost', proof: 'How long each store’s sale prices last shows here after its second daily menu.' };
  const moved = onSale - held;
  return {
    text: `${held.toLocaleString('en-US')} of ${onSale.toLocaleString('en-US')} competitor sale prices have not changed in ${days} ${days === 1 ? 'day' : 'days'}.`,
    proof: `Plan against a sale price that holds as that store’s regular price.${moved === 0 ? '' : ` The other ${moved.toLocaleString('en-US')} started or changed in that time.`}`,
  };
}
