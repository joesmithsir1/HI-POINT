import type { MenuProduct, PromotionRow, StoreSummary } from '../../src/shared/api';
import { menuKey, promotionKey, splitFormWeight, titleOf } from '../../src/shared/product-key';

export type PriceBasis = 'list' | 'adultUse' | 'medical';

export const PRICE_BASES: Array<{ id: PriceBasis; label: string }> = [
  { id: 'list', label: 'Before tax' },
  { id: 'adultUse', label: 'With adult-use tax' },
  { id: 'medical', label: 'With medical tax' },
];

export interface ShelfSize {
  size: string;
  list: number;
  sale: number | null;
  percent: number | null;
  listingKey: string;
}

export interface ShelfProduct {
  key: string;
  name: string;
  category: string;
  detail: string;
  sizes: ShelfSize[];
}

type Rates = Pick<StoreSummary, 'adultUseTaxRate' | 'medicalTaxRate'>;

export function priceOn(basis: PriceBasis, price: number, rates: Rates): number {
  const rate = basis === 'list' ? 0 : basis === 'adultUse' ? rates.adultUseTaxRate : rates.medicalTaxRate;
  return Math.round(Math.round(price * 100) * (1 + rate)) / 100;
}

const amountOf = (size: string): number => Number(/^[\d.]+/.exec(size)?.[0] ?? 0);
const words = (parts: string[]): string => parts.filter((part) => part !== '' && part !== 'Not stated').join(', ');
const UNSIZED = ['unit', 'pack', ''];

function gathered<Row>(rows: Row[], keyOf: (row: Row) => string, first: (row: Row) => Omit<ShelfProduct, 'key' | 'sizes'>, sizeOf: (row: Row) => ShelfSize): ShelfProduct[] {
  const products = new Map<string, ShelfProduct>();
  for (const row of rows) {
    const key = keyOf(row);
    const product = products.get(key) ?? { key, ...first(row), sizes: [] };
    const size = sizeOf(row);
    if (!product.sizes.some((each) => each.size === size.size && each.list === size.list && each.sale === size.sale)) product.sizes.push(size);
    products.set(key, product);
  }
  for (const product of products.values()) product.sizes.sort((a, b) => amountOf(a.size) - amountOf(b.size) || a.list - b.list);
  return [...products.values()];
}

const packOf = (isSingle: boolean, packCount: number | null): string => (isSingle ? '' : packCount === null ? 'pack or bundle' : `pack of ${packCount}`);

export const menuShelf = (rows: MenuProduct[]): ShelfProduct[] =>
  gathered(
    rows,
    menuKey,
    (row) => ({
      name: titleOf(row.brand, row.productName),
      category: row.category,
      detail: words([row.form, row.extractTier === row.form ? '' : row.extractTier, row.strainType, packOf(row.isSingle, row.packCount), row.thc === null ? '' : `${row.thc}${row.thcUnit === '%' ? '%' : ' mg'} THC`]),
    }),
    (row) => ({ size: UNSIZED.includes(row.weightOrSize) ? '' : row.weightOrSize, list: row.listPrice, sale: row.promoPrice, percent: row.promoPrice === null ? null : Math.round((1 - row.promoPrice / row.listPrice) * 100), listingKey: row.listingKey }),
  );

export const promotionShelf = (rows: PromotionRow[]): ShelfProduct[] =>
  gathered(
    rows,
    promotionKey,
    (row) => ({ name: titleOf(row.brand, row.productName), category: row.category, detail: words([splitFormWeight(row.formWeight).form, packOf(row.isSingle, null), row.onPromotion ? '' : 'sale price, not marked as a promotion']) }),
    (row) => ({ size: splitFormWeight(row.formWeight).size, list: row.listPrice, sale: row.promoPrice, percent: row.percentOff, listingKey: '' }),
  );
