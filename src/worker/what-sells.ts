import type { BestSeller, MenuFit, MenuKind, TypeSales } from '../shared/api';
import { MAIN_CATEGORIES } from './customer-groups';
import { dollars } from './stores';

const named = (words: string): string => words.split(' ').map((word) => `LOWER(product_name) LIKE '%${word}%'`).join(' OR ');

export const KIND = `CASE category
  WHEN 'Vape' THEN CASE WHEN form LIKE 'Cartridges%' THEN 'Cartridges' ELSE form END || CASE WHEN extract_tier = '' THEN '' ELSE ', ' || LOWER(extract_tier) END
  WHEN 'Pre-Rolls' THEN CASE WHEN form = 'Single pre-rolls' THEN 'Singles' WHEN form = 'Blunts' AND pack_count > 1 THEN 'Blunt packs' ELSE form END || CASE WHEN COALESCE(infused, ${named('infused hash rosin diamond kief')}) THEN ', infused' ELSE ', not infused' END
  WHEN 'Concentrates' THEN CASE WHEN extract_tier = 'RSO' THEN 'RSO and FECO syringes' ELSE COALESCE(NULLIF(extract_tier, ''), form) END
  WHEN 'Edibles' THEN CASE
    WHEN form = 'Ratio' AND (${named('capsule tablet drops')}) THEN 'Capsules'
    WHEN form = 'Ratio' AND (${named('drink beverage syrup')}) THEN 'Drinks'
    WHEN form = 'Ratio' AND (${named('taffy chew')}) THEN 'Chews'
    WHEN form = 'Ratio' AND (${named('cookie brownie')}) THEN 'Baked goods'
    WHEN form = 'Ratio' AND (${named('chocolate')}) THEN 'Chocolate'
    WHEN form IN ('Ratio', 'Gummy') THEN 'Gummies'
    WHEN form IN ('Drink', 'Syrup') THEN 'Drinks'
    WHEN form = 'Capsule' THEN 'Capsules'
    WHEN form = 'Chew' THEN 'Chews'
    WHEN form = 'Baked good' THEN 'Baked goods'
    WHEN form = 'Sublingual' THEN 'Sublinguals'
    ELSE form END
  ELSE form END`;

const WEIGHT = "CASE WHEN category = 'Edibles' THEN COALESCE(CAST(CAST(ROUND(thc_mg) AS INTEGER) AS TEXT) || ' mg', 'THC not listed') WHEN weight_agrees = 0 THEN 'Size not confirmed' ELSE weight_or_size END";

export const SIZE = `${WEIGHT} || CASE WHEN category_order < 3 AND weight_agrees = 1 AND pack_count > 1 THEN ', ' || pack_count || '-pack' ELSE '' END`;

export const typeSalesRows = (db: D1Database): D1PreparedStatement => db.prepare('SELECT category, split, label, share, change, area, period, source, url FROM type_sales ORDER BY position');

export const stateSalesRows = (db: D1Database): D1PreparedStatement =>
  db.prepare('SELECT month, category, sales_millions AS sales, sales_millions / total_millions AS share, change, source, url FROM state_category_sales WHERE month = (SELECT MAX(month) FROM state_category_sales)');

export const bestSellerRows = (db: D1Database): D1PreparedStatement =>
  db.prepare('SELECT category, rank, brand, brand_match AS brandMatch, product, name_match AS nameMatch, kind, size, paid_cents AS paidCents, as_of AS asOf, source, url FROM best_sellers ORDER BY category, rank');

interface SellerRow extends Omit<BestSeller, 'paid' | 'at' | 'brandAt'> {
  brandMatch: string;
  nameMatch: string;
  paidCents: number;
}

interface CarriedRow {
  storeId: number;
  category: string;
  brand: string;
  name: string;
  size: string;
  cents: number;
}

const matcher = (like: string): RegExp => new RegExp(`^${like.split('%').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, 's');

export interface KindRow {
  category: string;
  categoryOrder: number;
  kind: string;
  size: string;
  storeId: number;
  products: number;
  lowestCents: number;
  highestCents: number;
}

export function menuKinds(found: KindRow[]): MenuKind[] {
  const kinds = new Map<string, Map<number, { products: number; lowest: number; highest: number }>>();
  for (const row of found) {
    if (row.categoryOrder >= MAIN_CATEGORIES) continue;
    const key = JSON.stringify([row.category, row.kind, row.size]);
    const stores = kinds.get(key) ?? new Map();
    const before = stores.get(row.storeId) ?? { products: 0, lowest: Infinity, highest: 0 };
    stores.set(row.storeId, { products: before.products + row.products, lowest: Math.min(before.lowest, row.lowestCents), highest: Math.max(before.highest, row.highestCents) });
    kinds.set(key, stores);
  }
  return [...kinds].map(([key, stores]) => {
    const [category, kind, size] = JSON.parse(key) as [string, string, string];
    return { category, kind, size, at: [...stores].map(([storeId, each]) => ({ storeId, products: each.products, lowest: dollars(each.lowest), highest: dollars(each.highest) })) };
  });
}

export const typeSales = (found: unknown[]): TypeSales[] => found as TypeSales[];

export function stateSales(found: unknown[]): MenuFit['state'] {
  const rows = found as Array<{ month: string; category: string; sales: number; share: number; change: number; source: string; url: string }>;
  const [first] = rows;
  return first === undefined ? null : { month: first.month, source: first.source, url: first.url, categories: rows.map(({ category, sales, share, change }) => ({ category, sales, share, change })) };
}

export async function bestSellers(db: D1Database, found: unknown[]): Promise<BestSeller[]> {
  const rows = found as SellerRow[];
  const brands = [...new Set(rows.map((row) => row.brandMatch))];
  if (brands.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT store_id AS storeId, category, LOWER(brand) AS brand, LOWER(product_name) AS name, ${WEIGHT} AS size, list_cents AS cents FROM products
       WHERE category_order < ?1 AND list_cents > 0 AND (${brands.map((_brand, index) => `LOWER(brand) LIKE ?${index + 2}`).join(' OR ')})`,
    )
    .bind(MAIN_CATEGORIES, ...brands.map((brand) => `${brand}%`))
    .all<CarriedRow>();
  return rows.map(({ brandMatch, nameMatch, paidCents, ...row }) => {
    const shelf = results.filter((each) => each.category === row.category && each.brand.startsWith(brandMatch));
    const named = matcher(nameMatch);
    const lowest = new Map<number, number>();
    for (const each of shelf) if ((row.size === '' || each.size === row.size) && named.test(each.name)) lowest.set(each.storeId, Math.min(lowest.get(each.storeId) ?? Infinity, each.cents));
    return { ...row, paid: dollars(paidCents), at: [...lowest].map(([storeId, cents]) => ({ storeId, price: dollars(cents) })), brandAt: [...new Set(shelf.map((each) => each.storeId))] };
  });
}
