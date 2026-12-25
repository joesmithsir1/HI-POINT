import type { StoreMatches } from '../shared/api';
import { MAIN_CATEGORIES } from './customer-groups';
import { json } from './http';
import { dollars } from './stores';

const RENAMED = /\s*\(renamed.*\)$/i;

export async function readStoreMatches(db: D1Database): Promise<Response> {
  const [lower, shelves, names] = await db.batch([
    db.prepare(
      `SELECT store_id AS storeId, category, brand, form_weight AS formWeight, hi_pointe_list_cents AS ownCents, competitor_list_cents AS theirCents
       FROM lower_priced_products WHERE category_order < ?1 ORDER BY store_id, category_order, hi_pointe_list_cents - competitor_list_cents DESC, brand COLLATE NOCASE, form_weight`,
    ).bind(MAIN_CATEGORIES),
    db.prepare(
      `SELECT products.store_id AS storeId, stores.is_hi_pointe AS isHiPointe, products.category AS category, MIN(products.brand) AS brand, COUNT(*) AS products, MIN(products.list_cents) AS lowestCents
       FROM products JOIN stores ON stores.id = products.store_id WHERE products.list_cents > 0 AND products.category_order < ?1 AND products.brand NOT IN ('', 'No brand listed')
       GROUP BY products.store_id, products.category, LOWER(products.brand)`,
    ).bind(MAIN_CATEGORIES),
    db.prepare("SELECT license, trades_as AS name FROM area_dispensaries WHERE trades_as <> '' ORDER BY license"),
  ]);
  const rows = shelves!.results as Array<{ storeId: number; isHiPointe: number; category: string; brand: string; products: number; lowestCents: number }>;
  const keyOf = (row: { category: string; brand: string }): string => JSON.stringify([row.category, row.brand.toLowerCase()]);
  const own = new Set(rows.filter((row) => row.isHiPointe === 1).map(keyOf));
  const sellers = new Map<string, number>();
  for (const row of rows) sellers.set(keyOf(row), (sellers.get(keyOf(row)) ?? 0) + 1);
  const matches: StoreMatches = {
    lower: (lower!.results as Array<{ storeId: number; category: string; brand: string; formWeight: string; ownCents: number; theirCents: number }>).map(({ ownCents, theirCents, ...row }) => ({ ...row, price: dollars(ownCents), theirs: dollars(theirCents) })),
    brands: rows
      .filter((row) => row.isHiPointe === 0 && !own.has(keyOf(row)))
      .map(({ isHiPointe: _own, lowestCents, ...row }) => ({ ...row, lowest: dollars(lowestCents), stores: sellers.get(keyOf(row))! }))
      .sort((a, b) => b.stores - a.stores || b.products - a.products || a.brand.localeCompare(b.brand)),
    names: Object.fromEntries((names!.results as Array<{ license: string; name: string }>).map((row) => [row.license, row.name.replace(RENAMED, '')])),
  };
  return json(matches);
}
