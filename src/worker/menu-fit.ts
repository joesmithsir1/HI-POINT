import type { MenuFit, MenuFitStore, NeedId } from '../shared/api';
import { MAIN_CATEGORIES } from './customer-groups';
import { json } from './http';
import { dollars } from './stores';

const SMALL_DOSE_MG = 2.5;
const YEARS_BACK = 2;
const SHARED_ENOUGH = 10;
const MOST_CARRY = 3;

type NeedRow = Record<Exclude<NeedId, 'late'>, number>;

interface ShelfRow extends NeedRow {
  storeId: number;
  category: string;
  categoryOrder: number;
  brand: string;
  products: number;
  lowestCents: number;
}

interface StoreRow {
  id: number;
  name: string;
  isHiPointe: number;
  miles: number;
  menuCapturedOn: string | null;
  hours: string | null;
}

interface GapRow {
  category: string;
  brand: string;
  formWeight: string;
  ownCents: number;
  lowestCents: number;
  store: string;
}

const COUNTED: Array<Exclude<NeedId, 'late'>> = ['ounce', 'vape', 'preRolls', 'strong', 'gram', 'hash', 'drinks', 'cbn', 'small'];

function lowestNearby(rows: GapRow[]): MenuFit['gaps'] {
  const found = new Map<string, MenuFit['gaps'][number]>();
  for (const { ownCents, lowestCents, store, ...row } of rows) {
    const key = JSON.stringify([row.category, row.brand, row.formWeight, ownCents]);
    const [price, lowest] = [dollars(ownCents), dollars(lowestCents)];
    const before = found.get(key);
    if (before === undefined || lowest < before.lowest) found.set(key, { ...row, price, lowest, lowestAt: [store] });
    else if (lowest === before.lowest) before.lowestAt.push(store);
  }
  return [...found.values()];
}

function missingBrands(rows: ShelfRow[], homeId: number): MenuFit['missing'] {
  const own = rows.filter((row) => row.storeId === homeId);
  const carried = new Set(own.map((row) => row.brand.toLowerCase()));
  const listed = new Set(own.map((row) => JSON.stringify([row.category, row.brand.toLowerCase()])));
  const found = new Map<string, MenuFit['missing'][number] & { order: number }>();
  for (const row of rows) {
    const key = JSON.stringify([row.category, row.brand.toLowerCase()]);
    if (row.storeId === homeId || row.categoryOrder >= MAIN_CATEGORIES || row.brand === '' || row.brand === 'No brand listed' || listed.has(key)) continue;
    const before = found.get(key);
    found.set(key, {
      category: row.category,
      brand: before?.brand ?? row.brand,
      stores: (before?.stores ?? 0) + 1,
      products: (before?.products ?? 0) + row.products,
      lowest: Math.min(before?.lowest ?? Infinity, dollars(row.lowestCents)),
      carried: carried.has(row.brand.toLowerCase()),
      order: row.categoryOrder,
    });
  }
  return [...found.values()]
    .filter((row) => row.stores >= MOST_CARRY)
    .sort((a, b) => a.order - b.order || b.stores - a.stores || Number(b.carried) - Number(a.carried) || b.products - a.products || a.brand.localeCompare(b.brand))
    .map(({ order: _order, ...row }) => row);
}

export async function readMenuFit(db: D1Database): Promise<Response> {
  const [stores, shelves, sales, gaps, crowded, bulk, strains, over, drinks] = await db.batch([
    db.prepare(
      `SELECT stores.id AS id, stores.name AS name, stores.is_hi_pointe AS isHiPointe, stores.miles_from_hi_pointe AS miles, stores.menu_captured_on AS menuCapturedOn,
         (SELECT dispensary_details.hours FROM dispensaries JOIN area_dispensaries ON area_dispensaries.license = dispensaries.license
            JOIN dispensary_details ON dispensary_details.dispensary_id = area_dispensaries.id WHERE dispensaries.store_id = stores.id) AS hours
       FROM stores ORDER BY stores.miles_from_hi_pointe, stores.id`,
    ),
    db.prepare(
      `SELECT store_id AS storeId, category, category_order AS categoryOrder, MIN(brand) AS brand, COUNT(*) AS products, MIN(list_cents) AS lowestCents,
         TOTAL(form = 'Whole flower' AND weight_or_size = '28 g' AND list_cents <= 20000) AS ounce,
         TOTAL(category = 'Vape' AND list_cents <= 2500) AS vape,
         TOTAL(category = 'Pre-Rolls') AS preRolls,
         TOTAL(form = 'Whole flower' AND weight_or_size = '3.5 g' AND thc_unit = '%' AND thc >= 25 AND list_cents <= 3000) AS strong,
         TOTAL(category = 'Flower' AND weight_or_size = '1 g') AS gram,
         TOTAL(category = 'Concentrates' AND extract_tier = 'Hash') AS hash,
         TOTAL(category = 'Edibles' AND form = 'Drink') AS drinks,
         TOTAL(category = 'Edibles' AND product_name LIKE '%CBN%') AS cbn,
         TOTAL(category = 'Edibles' AND pack_count > 0 AND thc_mg / pack_count <= ${SMALL_DOSE_MG}) AS small
       FROM products WHERE list_cents > 0 GROUP BY store_id, category_order, category, LOWER(brand)`,
    ),
    db.prepare(
      `SELECT now.district AS district, now.year AS year, now.category AS category, now.share AS share, before.year AS fromYear, now.sales_millions / before.sales_millions - 1 AS change
       FROM district_category_sales AS now JOIN districts ON districts.district = now.district AND districts.holds_hi_pointe = 1
       LEFT JOIN district_category_sales AS before ON before.district = now.district AND before.category = now.category AND before.year = now.year - ${YEARS_BACK}
       WHERE now.year = (SELECT MAX(year) FROM district_category_sales) AND now.category_order < ?1 ORDER BY now.category_order`,
    ).bind(MAIN_CATEGORIES),
    db.prepare(
      `SELECT lines.category AS category, lines.brand AS brand, lines.form_weight AS formWeight, lines.hi_pointe_list_cents AS ownCents, lines.competitor_list_cents AS lowestCents, stores.name AS store
       FROM lower_priced_products AS lines JOIN stores ON stores.id = lines.store_id
       ORDER BY lines.category_order, stores.miles_from_hi_pointe, stores.id, lines.brand, lines.form_weight`,
    ),
    db.prepare(
      `SELECT category, COALESCE(NULLIF(extract_tier, ''), form) || ', ' || weight_or_size AS formWeight, list_cents AS cents, COUNT(*) AS products FROM products
       WHERE store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) AND category_order < ?1 AND category <> 'Flower' AND list_cents > 0
       GROUP BY category_order, category, formWeight, list_cents HAVING COUNT(*) > 2 ORDER BY category_order, products DESC, formWeight, list_cents`,
    ).bind(MAIN_CATEGORIES),
    db.prepare("SELECT name, gives FROM house_promotions WHERE removed_at IS NULL AND kind = 'bulk' ORDER BY position"),
    db.prepare('SELECT store_id AS storeId, strain FROM flower_strains ORDER BY strain COLLATE NOCASE'),
    db.prepare(`SELECT category, MAX(competitor_lower * 1.0 / shared_products) AS share FROM head_to_head_categories WHERE shared_products >= ${SHARED_ENOUGH} GROUP BY category_order, category`),
    db.prepare(
      `SELECT MIN(brand) AS brand, COUNT(*) AS products, MIN(list_cents) AS lowest, MAX(list_cents) AS highest FROM products
       WHERE store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) AND category = 'Edibles' AND form = 'Drink' AND list_cents > 0 GROUP BY LOWER(brand) ORDER BY products DESC, brand`,
    ),
  ]);
  const shelfRows = shelves!.results as unknown as ShelfRow[];
  const salesRows = sales!.results as Array<{ district: number; year: number; category: string; share: number; fromYear: number | null; change: number | null }>;
  const storeRows = stores!.results as unknown as StoreRow[];
  const homeId = storeRows.find((store) => store.isHiPointe === 1)?.id ?? 0;
  const strainRows = strains!.results as Array<{ storeId: number; strain: string }>;
  const strainsOf = new Map<number, Set<string>>();
  for (const { storeId, strain } of strainRows) strainsOf.set(storeId, (strainsOf.get(storeId) ?? new Set()).add(strain.toLowerCase()));
  const fit: MenuFit = {
    capturedOn: storeRows.find((store) => store.isHiPointe === 1)?.menuCapturedOn ?? null,
    stores: storeRows.map((store): MenuFitStore => {
      const mine = shelfRows.filter((row) => row.storeId === store.id);
      return {
        id: store.id,
        name: store.name,
        isHiPointe: store.isHiPointe === 1,
        milesFromHiPointe: store.miles,
        hasMenu: store.menuCapturedOn !== null && mine.length > 0,
        hours: store.hours === null || store.hours === '' ? null : (JSON.parse(store.hours) as string[]),
        needs: Object.fromEntries(COUNTED.map((need) => [need, mine.reduce((sum, row) => sum + row[need], 0)])) as NeedRow,
        shelf: Object.fromEntries(
          [...new Set(mine.map((row) => row.category))].map((category) => {
            const rows = mine.filter((row) => row.category === category);
            return [category, { products: category === 'Flower' ? (strainsOf.get(store.id)?.size ?? 0) : rows.reduce((sum, row) => sum + row.products, 0), lowest: dollars(Math.min(...rows.map((row) => row.lowestCents))) }];
          }),
        ),
      };
    }),
    sales: salesRows.length === 0 ? null : { district: salesRows[0]!.district, year: salesRows[0]!.year, fromYear: salesRows[0]!.fromYear, categories: salesRows.map(({ category, share, change }) => ({ category, share, change })) },
    gaps: lowestNearby(gaps!.results as unknown as GapRow[]),
    crowded: (crowded!.results as Array<{ category: string; formWeight: string; cents: number; products: number }>).map(({ cents, ...row }) => ({ ...row, price: dollars(cents) })),
    missing: missingBrands(shelfRows, homeId),
    pricedOver: over!.results as unknown as MenuFit['pricedOver'],
    ounceDiscount: Number(/^(\d+)% off/.exec((bulk!.results as Array<{ name: string; gives: string }>).find((offer) => /^1 ounce of flower$/i.test(offer.name))?.gives ?? '')?.[1] ?? 0) / 100,
    onlyHere: strainRows.filter((row) => row.storeId === homeId && ![...strainsOf].some(([id, list]) => id !== homeId && list.has(row.strain.toLowerCase()))).map((row) => row.strain),
    drinks: (drinks!.results as MenuFit['drinks']).map((row) => ({ ...row, lowest: dollars(row.lowest), highest: dollars(row.highest) })),
  };
  return json(fit);
}
