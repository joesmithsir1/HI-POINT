import type { MenuFit, MenuFitStore, NeedId } from '../shared/api';
import { MAIN_CATEGORIES } from './customer-groups';
import { json } from './http';
import { buyingRows, localBuying, priceComplaint, priceComplaintRow } from './local-buying';
import { dollars } from './stores';
import { bestSellerRows, bestSellers, KIND, menuKinds, SIZE, stateSales, stateSalesRows, typeSales, typeSalesRows, type KindRow } from './what-sells';

const SMALL_DOSE_MG = 2.5;
const LOW_OUNCE_CENTS = 20000;
const CHEAP_OUNCE_CENTS = 15000;
const OUNCE_OFF = String.raw`COALESCE((SELECT CAST(gives AS REAL) / 100 FROM house_promotions WHERE removed_at IS NULL AND kind = 'bulk' AND name LIKE '1 ounce of flower' AND gives LIKE '%\% off' ESCAPE '\' LIMIT 1), 0)`;
const YEARS_BACK = 2;
const SHARED_ENOUGH = 10;
const MOST_CARRY = 3;

type NeedRow = Record<Exclude<NeedId, 'late'>, number>;

interface ShelfRow extends NeedRow, KindRow {
  brand: string;
  cheapOunce: number;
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

export function bulkOffers(offers: Array<{ name: string; gives: string }>): MenuFit['bulk'] {
  return offers.flatMap(({ name, gives }) => {
    const size = /^([\d.]+) (grams?|ounce) of flower$/i.exec(name);
    const off = /^(\d+)% off$/.exec(gives);
    return size === null || off === null ? [] : [{ grams: Number(size[1]) * (size[2]!.toLowerCase() === 'ounce' ? 28 : 1), off: Number(off[1]) / 100 }];
  });
}

function byBrand(rows: ShelfRow[]): ShelfRow[] {
  const found = new Map<string, ShelfRow>();
  for (const row of rows) {
    const key = JSON.stringify([row.storeId, row.category, row.brand.toLowerCase()]);
    const before = found.get(key);
    if (before === undefined) {
      found.set(key, { ...row });
      continue;
    }
    before.products += row.products;
    before.lowestCents = Math.min(before.lowestCents, row.lowestCents);
    if (row.brand < before.brand) before.brand = row.brand;
    for (const need of COUNTED) before[need] += row[need];
  }
  return [...found.values()];
}

function ounceBands(rows: ShelfRow[]): MenuFit['ounces'] {
  const stores = new Map<number, ShelfRow[]>();
  for (const row of rows) if (row.kind === 'Whole flower' && row.size === '28 g') stores.set(row.storeId, [...(stores.get(row.storeId) ?? []), row]);
  return [...stores].map(([storeId, mine]) => {
    const total = (read: (row: ShelfRow) => number): number => mine.reduce((sum, row) => sum + read(row), 0);
    const [low, upTo] = [total((row) => row.cheapOunce), total((row) => row.ounce)];
    return { storeId, low, middle: upTo - low, high: total((row) => row.products) - upTo, lowest: dollars(Math.min(...mine.map((row) => row.lowestCents))), highest: dollars(Math.max(...mine.map((row) => row.highestCents))) };
  });
}

function cheapOunces(rows: ShelfRow[], homeId: number): MenuFit['ounceBrands'] {
  return rows
    .filter((row) => row.storeId === homeId && row.cheapOunce > 0)
    .map((row) => ({ brand: row.brand, products: row.cheapOunce }))
    .sort((a, b) => b.products - a.products || a.brand.localeCompare(b.brand));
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
  const [stores, shelves, sales, gaps, bulk, strains, over, drinks, buying, complaint, selling, state, best] = await db.batch([
    db.prepare(
      `SELECT stores.id AS id, stores.name AS name, stores.is_hi_pointe AS isHiPointe, stores.miles_from_hi_pointe AS miles, stores.menu_captured_on AS menuCapturedOn,
         (SELECT dispensary_details.hours FROM dispensaries JOIN area_dispensaries ON area_dispensaries.license = dispensaries.license
            JOIN dispensary_details ON dispensary_details.dispensary_id = area_dispensaries.id WHERE dispensaries.store_id = stores.id) AS hours
       FROM stores ORDER BY stores.miles_from_hi_pointe, stores.id`,
    ),
    db.prepare(
      `SELECT store_id AS storeId, category, category_order AS categoryOrder, ${KIND} AS kind, ${SIZE} AS size, MIN(brand) AS brand, COUNT(*) AS products, MIN(list_cents) AS lowestCents, MAX(list_cents) AS highestCents,
         TOTAL(form = 'Whole flower' AND weight_or_size = '28 g' AND list_cents * CASE WHEN store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) THEN 1 - ${OUNCE_OFF} ELSE 1 END <= ${LOW_OUNCE_CENTS}) AS ounce,
         TOTAL(form = 'Whole flower' AND weight_or_size = '28 g' AND list_cents * CASE WHEN store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) THEN 1 - ${OUNCE_OFF} ELSE 1 END <= ${CHEAP_OUNCE_CENTS}) AS cheapOunce,
         TOTAL(category = 'Vape' AND form LIKE 'Cartridges%' AND weight_or_size = '1 g' AND list_cents <= 4000) AS vape,
         TOTAL(category = 'Pre-Rolls') AS preRolls,
         TOTAL(form = 'Whole flower' AND weight_or_size = '3.5 g' AND thc_unit = '%' AND thc >= 25 AND list_cents <= 3000) AS strong,
         TOTAL(category = 'Flower' AND weight_or_size = '1 g') AS gram,
         TOTAL(category = 'Concentrates' AND extract_tier = 'Hash') AS hash,
         TOTAL(category = 'Edibles' AND form = 'Drink') AS drinks,
         TOTAL(category = 'Edibles' AND product_name LIKE '%CBN%') AS cbn,
         TOTAL(category = 'Edibles' AND pack_count > 0 AND thc_mg / pack_count <= ${SMALL_DOSE_MG}) AS small
       FROM products WHERE list_cents > 0 GROUP BY store_id, category_order, category, LOWER(brand), kind, size`,
    ),
    db.prepare(
      `SELECT now.district AS district, now.year AS year, now.category AS category, now.share AS share, before.year AS fromYear, now.sales_millions / before.sales_millions - 1 AS change
       FROM district_category_sales AS now JOIN districts ON districts.district = now.district AND districts.holds_hi_pointe = 1
       LEFT JOIN district_category_sales AS before ON before.district = now.district AND before.category = now.category AND before.year = now.year - ${YEARS_BACK}
       WHERE now.year = (SELECT MAX(year) FROM district_category_sales) AND now.category_order <= ?1 ORDER BY now.category_order`,
    ).bind(MAIN_CATEGORIES),
    db.prepare(
      `SELECT lines.category AS category, lines.brand AS brand, lines.form_weight AS formWeight, lines.hi_pointe_list_cents AS ownCents, lines.competitor_list_cents AS lowestCents, stores.name AS store
       FROM lower_priced_products AS lines JOIN stores ON stores.id = lines.store_id
       ORDER BY lines.category_order, stores.miles_from_hi_pointe, stores.id, lines.brand, lines.form_weight`,
    ),
    db.prepare("SELECT name, gives FROM house_promotions WHERE removed_at IS NULL AND kind = 'bulk' ORDER BY position"),
    db.prepare('SELECT store_id AS storeId, strain FROM flower_strains ORDER BY strain COLLATE NOCASE'),
    db.prepare(`SELECT category, MAX(competitor_lower * 1.0 / shared_products) AS share FROM head_to_head_categories WHERE shared_products >= ${SHARED_ENOUGH} GROUP BY category_order, category`),
    db.prepare(
      `SELECT MIN(brand) AS brand, COUNT(*) AS products, MIN(list_cents) AS lowest, MAX(list_cents) AS highest FROM products
       WHERE store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) AND category = 'Edibles' AND form = 'Drink' AND list_cents > 0 GROUP BY LOWER(brand) ORDER BY products DESC, brand`,
    ),
    buyingRows(db),
    priceComplaintRow(db),
    typeSalesRows(db),
    stateSalesRows(db),
    bestSellerRows(db),
  ]);
  const splitRows = shelves!.results as unknown as ShelfRow[];
  const shelfRows = byBrand(splitRows);
  const salesRows = sales!.results as Array<{ district: number; year: number; category: string; share: number; fromYear: number | null; change: number | null }>;
  const storeRows = stores!.results as unknown as StoreRow[];
  const homeId = storeRows.find((store) => store.isHiPointe === 1)?.id ?? 0;
  const strainRows = strains!.results as Array<{ storeId: number; strain: string }>;
  const strainsOf = new Map<number, Set<string>>();
  for (const { storeId, strain } of strainRows) strainsOf.set(storeId, (strainsOf.get(storeId) ?? new Set()).add(strain.toLowerCase()));
  const bulkRows = bulkOffers(bulk!.results as Array<{ name: string; gives: string }>);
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
    missing: missingBrands(shelfRows, homeId),
    pricedOver: over!.results as unknown as MenuFit['pricedOver'],
    bulk: bulkRows,
    ounces: ounceBands(splitRows),
    ounceBrands: cheapOunces(splitRows, homeId),
    buying: localBuying(buying!.results),
    priceComplaint: priceComplaint(complaint!.results),
    onlyHere: strainRows.filter((row) => row.storeId === homeId && ![...strainsOf].some(([id, list]) => id !== homeId && list.has(row.strain.toLowerCase()))).map((row) => row.strain),
    drinks: (drinks!.results as MenuFit['drinks']).map((row) => ({ ...row, lowest: dollars(row.lowest), highest: dollars(row.highest) })),
    kinds: menuKinds(splitRows),
    selling: typeSales(selling!.results),
    best: await bestSellers(db, best!.results),
    state: stateSales(state!.results),
  };
  return json(fit);
}
