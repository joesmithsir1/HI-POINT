import type { BestSeller, MenuFit, MenuFitStore, MenuKind, TypeSales } from '../../src/shared/api';
import { count } from './format';
import { money } from './target-moves';

export const OVER = 1.5;
const FAR = 0.05;
export const SELLERS = 10;

type Sold = Pick<MenuFit, 'kinds' | 'selling' | 'best' | 'stores'>;

export const shareText = (value: number): string => `${value < 0.1 ? Number((value * 100).toFixed(1)) : Math.round(value * 100)}%`;
export const productsAt = (row: MenuKind, storeId: number): number => row.at.find((each) => each.storeId === storeId)?.products ?? 0;
const total = (rows: MenuKind[], storeId: number): number => rows.reduce((sum, row) => sum + productsAt(row, storeId), 0);
export const homeId = (fit: Pick<MenuFit, 'stores'>): number => fit.stores.find((store) => store.isHiPointe)?.id ?? 0;

function holds({ split, label }: TypeSales, row: MenuKind): boolean {
  if (split === 'Size') return row.size === label;
  if (split === 'Pack') return row.kind.startsWith('Multi-packs') === (label === 'Multi-packs');
  if (split === 'Infused') return row.kind.endsWith(', infused') === (label === 'Infused');
  return row.kind === label || row.kind.startsWith(`${label},`);
}

export interface MixRow extends TypeSales {
  own: number;
  products: number;
  far: 'over' | 'under' | null;
}

export function mixRows(fit: Sold, category: string): MixRow[] {
  const id = homeId(fit);
  const rows = fit.kinds.filter((row) => row.category === category);
  const all = total(rows, id);
  if (all === 0) return [];
  return fit.selling
    .filter((sale) => sale.category === category)
    .map((sale): MixRow => {
      const products = total(rows.filter((row) => holds(sale, row)), id);
      const own = products / all;
      const { share } = sale;
      const far = share === null || Math.abs(own - share) < FAR ? null : own > share * OVER ? 'over' : own * OVER < share ? 'under' : null;
      return { ...sale, own, products, far };
    });
}

export interface KindGroup {
  kind: string;
  rows: MenuKind[];
}

export function kindGroups(fit: Sold, category: string, stores: MenuFitStore[]): KindGroup[] {
  const everywhere = (rows: MenuKind[]): number => stores.reduce((sum, store) => sum + total(rows, store.id), 0);
  const groups = new Map<string, MenuKind[]>();
  for (const row of fit.kinds.filter((each) => each.category === category)) groups.set(row.kind, [...(groups.get(row.kind) ?? []), row]);
  return [...groups]
    .map(([kind, rows]): KindGroup => ({ kind, rows: rows.sort((a, b) => everywhere([b]) - everywhere([a]) || a.size.localeCompare(b.size, 'en', { numeric: true })) }))
    .sort((a, b) => everywhere(b.rows) - everywhere(a.rows) || a.kind.localeCompare(b.kind));
}

export interface LowGap {
  what: string;
  own: number;
  lower: Array<{ storeId: number; lowest: number }>;
}

export function lowGaps(fit: Sold, category: string, times: number): LowGap[] {
  const id = homeId(fit);
  const falling = new Set(fit.selling.filter((sale) => sale.category === category && sale.split === 'Size' && (sale.change ?? 0) < 0).map((sale) => sale.label));
  const all = total(fit.kinds.filter((row) => row.category === category), id);
  return fit.kinds
    .filter((row) => row.category === category && !falling.has(row.size) && productsAt(row, id) >= all * FAR)
    .flatMap((row): LowGap[] => {
      const own = row.at.find((each) => each.storeId === id)!.lowest;
      const lower = row.at.filter((each) => each.storeId !== id && own > each.lowest * times).sort((a, b) => a.lowest - b.lowest);
      return lower.length < 2 ? [] : [{ what: `${row.kind}, ${row.size}`, own, lower }];
    })
    .sort((a, b) => b.lower.length - a.lower.length || b.own / b.lower[0]!.lowest - a.own / a.lower[0]!.lowest);
}

export const sellersIn = (fit: Sold, category: string): BestSeller[] => fit.best.filter((row) => row.category === category);
export const soldAt = (row: BestSeller, storeId: number): number | null => row.at.find((each) => each.storeId === storeId)?.price ?? null;

export interface SellerBrand {
  brand: string;
  sellers: BestSeller[];
  stores: number[];
}

export function brandsNotHere(fit: Sold, sellers: BestSeller[]): SellerBrand[] {
  const id = homeId(fit);
  const brands = new Map<string, BestSeller[]>();
  for (const row of sellers) if (soldAt(row, id) === null) brands.set(row.brand, [...(brands.get(row.brand) ?? []), row]);
  return [...brands]
    .map(([brand, rows]) => ({ brand, sellers: rows, stores: [...new Set(rows.flatMap((row) => row.brandAt))].filter((store) => store !== id) }))
    .sort((a, b) => b.sellers.length - a.sellers.length || b.stores.length - a.stores.length);
}

export function newBrand(fit: Sold): SellerBrand | null {
  const id = homeId(fit);
  const nearby = fit.stores.filter((store) => !store.isHiPointe && store.hasMenu).length;
  const carried = new Set(fit.best.filter((row) => row.brandAt.includes(id)).map((row) => row.brand));
  return brandsNotHere(fit, fit.best).find((each) => !carried.has(each.brand) && each.sellers.length >= SELLERS / 2 && each.stores.length * 2 > nearby) ?? null;
}

export function shortKind(fit: Sold, category: string): { kind: string; sold: number; products: number } | null {
  const id = homeId(fit);
  const rows = fit.kinds.filter((row) => row.category === category);
  const all = total(rows, id);
  const sellers = sellersIn(fit, category);
  const kinds = [...new Set(sellers.map((row) => row.kind))].map((kind) => ({ kind, sold: sellers.filter((row) => row.kind === kind).length, products: total(rows.filter((row) => row.kind === kind), id) }));
  return kinds.filter((each) => rows.some((row) => row.kind === each.kind) && each.sold * 3 > sellers.length && each.products / all < each.sold / sellers.length / 2).sort((a, b) => b.sold - a.sold)[0] ?? null;
}

export function sellerCounts(fit: Sold): Array<{ store: MenuFitStore; sellers: number }> {
  return fit.stores
    .filter((store) => store.hasMenu)
    .map((store) => ({ store, sellers: fit.best.filter((row) => soldAt(row, store.id) !== null).length }))
    .sort((a, b) => b.sellers - a.sellers || a.store.milesFromHiPointe - b.store.milesFromHiPointe);
}

export const priceRange = (lowest: number, highest: number): string => (lowest === highest ? money(lowest) : `${money(lowest)} to ${money(highest)}`);

export function fullest(fit: Sold, category: string): Array<{ what: string; here: string; there: string }> {
  const id = homeId(fit);
  const nearby = fit.stores.filter((store) => !store.isHiPointe && store.hasMenu);
  return fit.kinds
    .filter((row) => row.category === category && productsAt(row, id) > 1)
    .sort((a, b) => productsAt(b, id) - productsAt(a, id))
    .map((row) => {
      const own = row.at.find((each) => each.storeId === id)!;
      const counts = nearby.map((store) => productsAt(row, store.id));
      const [least, most] = [Math.min(...counts), Math.max(...counts)];
      return { what: `${row.kind}, ${row.size}`, here: `${count(own.products)}, ${priceRange(own.lowest, own.highest)}`, there: least === most ? count(least) : `${count(least)} to ${count(most)}` };
    });
}
