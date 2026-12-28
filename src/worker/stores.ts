import {
  LIMITS,
  type MenuPage,
  type MenuProduct,
  type PricePointCategory,
  type PricePointGroup,
  type PromotionPage,
  type PromotionRow,
  type StoreSummary,
} from '../shared/api';
import { menuKey, promotionKey } from '../shared/product-key';
import { json } from './http';
import { badRequest, notFound } from './input';

interface StoreRow {
  id: number;
  name: string;
  isHiPointe: number;
  address: string;
  milesFromHiPointe: number;
  servesMedical: number;
  hasPickup: number;
  hasDelivery: number;
  googleRating: number | null;
  googleReviewCount: number | null;
  googleRatingOn: string | null;
  menuCapturedOn: string | null;
  taxArea: string;
  adultUseTaxRate: number;
  medicalTaxRate: number;
}

const STORE_COLUMNS = `id, name, is_hi_pointe AS isHiPointe, address, miles_from_hi_pointe AS milesFromHiPointe, serves_medical AS servesMedical,
  has_pickup AS hasPickup, has_delivery AS hasDelivery, google_rating AS googleRating, google_review_count AS googleReviewCount, google_rating_on AS googleRatingOn,
  menu_captured_on AS menuCapturedOn, tax_area AS taxArea, adult_use_tax_rate AS adultUseTaxRate, medical_tax_rate AS medicalTaxRate`;

export const dollars = (cents: number): number => cents / 100;
export const withTax = (cents: number, rate: number): number => Math.round(cents * (1 + rate)) / 100;

export async function listStores(db: D1Database): Promise<Response> {
  const [stores, counts] = await db.batch([
    db.prepare(`SELECT ${STORE_COLUMNS} FROM stores ORDER BY miles_from_hi_pointe, id`),
    db.prepare(
      `SELECT store_id AS storeId, category, MIN(category_order) AS position, COUNT(*) AS products, SUM(on_promotion) AS onPromotion,
              CASE WHEN MAX(listing_key) = '' THEN NULL ELSE COUNT(promo_cents) - SUM(on_promotion) END AS otherSale
       FROM products GROUP BY store_id, category ORDER BY position, category`,
    ),
  ]);
  const byStore = new Map<number, Array<{ category: string; products: number; onPromotion: number; otherSale: number | null }>>();
  for (const row of (counts?.results ?? []) as Array<{ storeId: number; category: string; products: number; onPromotion: number; otherSale: number | null }>) {
    byStore.set(row.storeId, [...(byStore.get(row.storeId) ?? []), row]);
  }
  const summaries: StoreSummary[] = ((stores?.results ?? []) as unknown as StoreRow[]).map((store) => {
    const categories = byStore.get(store.id) ?? [];
    return {
      ...store,
      isHiPointe: store.isHiPointe === 1,
      servesMedical: store.servesMedical === 1,
      hasPickup: store.hasPickup === 1,
      hasDelivery: store.hasDelivery === 1,
      productsListed: categories.reduce((total, row) => total + row.products, 0),
      productsOnPromotion: categories.reduce((total, row) => total + row.onPromotion, 0),
      productsOnOtherSale: categories.some((row) => row.otherSale === null) ? null : categories.reduce((total, row) => total + row.otherSale!, 0),
      categories: categories.map(({ category, products }) => ({ category, products })),
    };
  });
  return json(summaries);
}

async function findStore(db: D1Database, id: number): Promise<StoreRow | null> {
  return db.prepare(`SELECT ${STORE_COLUMNS} FROM stores WHERE id = ?1`).bind(id).first<StoreRow>();
}

async function pricePoints(db: D1Database, store: StoreRow): Promise<Response> {
  const { results } = await db
    .prepare(
      `SELECT category, form_weight AS formWeight, is_promotional AS isPromotional, price_cents AS priceCents, product_count AS products
       FROM price_points WHERE store_id = ?1
       ORDER BY category_order, category, form_weight, is_promotional, price_cents`,
    )
    .bind(store.id)
    .all<{ category: string; formWeight: string; isPromotional: number; priceCents: number; products: number }>();
  const categories: PricePointCategory[] = [];
  for (const row of results) {
    let category = categories.at(-1);
    if (category === undefined || category.category !== row.category) {
      category = { category: row.category, groups: [] };
      categories.push(category);
    }
    let group = category.groups.at(-1);
    if (group === undefined || group.formWeight !== row.formWeight) {
      group = { formWeight: row.formWeight, list: [], promotional: [] };
      category.groups.push(group);
    }
    (row.isPromotional === 1 ? group.promotional : group.list).push({
      price: dollars(row.priceCents),
      outTheDoorAdultUse: withTax(row.priceCents, store.adultUseTaxRate),
      outTheDoorMedical: withTax(row.priceCents, store.medicalTaxRate),
      products: row.products,
    });
  }
  for (const category of categories) category.groups = inFormThenWeightOrder(category.groups);
  return json(categories);
}

const AMOUNT = /, ([0-9]+(?:\.[0-9]+)?) (?:g|mg)\b/;

function inFormThenWeightOrder(groups: PricePointGroup[]): PricePointGroup[] {
  const keyed = groups.map((group) => {
    const amount = AMOUNT.exec(group.formWeight);
    return {
      group,
      form: amount === null ? group.formWeight : group.formWeight.replace(amount[0], ''),
      amount: amount === null ? 0 : Number(amount[1]),
      products: group.list.reduce((total, point) => total + point.products, 0),
    };
  });
  const formProducts = new Map<string, number>();
  for (const entry of keyed) formProducts.set(entry.form, (formProducts.get(entry.form) ?? 0) + entry.products);
  return keyed
    .sort(
      (a, b) =>
        formProducts.get(b.form)! - formProducts.get(a.form)! || a.form.localeCompare(b.form) || a.amount - b.amount || a.group.formWeight.localeCompare(b.group.formWeight),
    )
    .map((entry) => entry.group);
}

function pageNumber(value: string | null): number | null {
  if (value === null) return 1;
  return /^[1-9][0-9]{0,3}$/.test(value) ? Number(value) : null;
}

function pageSize(value: string | null): number | null {
  if (value === null) return LIMITS.pageSize;
  return [LIMITS.phonePageSize, LIMITS.exportPageSize].find((size) => value === String(size)) ?? null;
}

const EVERY_ROW = -1;

function pageOfProducts<Row>(rows: Row[], keyOf: (row: Row) => string, page: number, size: number): { total: number; rows: Row[] } {
  const products = new Map<string, Row[]>();
  for (const row of rows) {
    const key = keyOf(row);
    products.set(key, [...(products.get(key) ?? []), row]);
  }
  return { total: products.size, rows: [...products.values()].slice((page - 1) * size, page * size).flat() };
}

async function menu(db: D1Database, store: StoreRow, query: URLSearchParams): Promise<Response> {
  const page = pageNumber(query.get('page'));
  const size = pageSize(query.get('size'));
  const category = query.get('category') ?? '';
  const search = (query.get('search') ?? '').trim();
  if (page === null || size === null || category.length > 40 || search.length > LIMITS.searchText) return badRequest();
  const together = query.get('by') === 'product';
  const pattern = `%${search.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
  const where = `store_id = ?1 AND (?2 = '' OR category = ?2) AND (brand || ' ' || product_name) LIKE ?3 ESCAPE '\\'`;
  const [count, rows] = await db.batch([
    together ? db.prepare('SELECT 0 AS total') : db.prepare(`SELECT COUNT(*) AS total FROM products WHERE ${where}`).bind(store.id, category, pattern),
    db
      .prepare(
        `SELECT id, listing_key AS listingKey, category, brand, product_name AS productName, form, weight_or_size AS weightOrSize, extract_tier AS extractTier,
                flower_grade AS flowerGrade, strain_type AS strainType, thc, thc_unit AS thcUnit, is_single AS isSingle, pack_count AS packCount,
                list_cents AS listCents, promo_cents AS promoCents, list_out_the_door_adult_use_cents AS adultUseCents,
                list_out_the_door_medical_cents AS medicalCents
         FROM products WHERE ${where}
         ORDER BY category_order, category, brand COLLATE NOCASE, product_name COLLATE NOCASE, CAST(weight_or_size AS REAL), id
         LIMIT ?4 OFFSET ?5`,
      )
      .bind(store.id, category, pattern, together ? EVERY_ROW : size, together ? 0 : (page - 1) * size),
  ]);
  type Row = Omit<MenuProduct, 'isSingle' | 'listPrice' | 'promoPrice' | 'listOutTheDoorAdultUse' | 'listOutTheDoorMedical'> & {
    isSingle: number;
    listCents: number;
    promoCents: number | null;
    adultUseCents: number;
    medicalCents: number;
  };
  const products: MenuProduct[] = ((rows?.results ?? []) as Row[]).map(({ listCents, promoCents, adultUseCents, medicalCents, isSingle, ...product }) => ({
    ...product,
    isSingle: isSingle === 1,
    listPrice: dollars(listCents),
    promoPrice: promoCents === null ? null : dollars(promoCents),
    listOutTheDoorAdultUse: dollars(adultUseCents),
    listOutTheDoorMedical: dollars(medicalCents),
  }));
  if (together) {
    const shown = pageOfProducts(products, menuKey, page, size);
    return json({ total: shown.total, page, pageSize: size, products: shown.rows } satisfies MenuPage);
  }
  const result: MenuPage = { total: (count?.results[0] as { total: number } | undefined)?.total ?? 0, page, pageSize: size, products };
  return json(result);
}

async function promotions(db: D1Database, store: StoreRow, query: URLSearchParams): Promise<Response> {
  const page = pageNumber(query.get('page'));
  const size = pageSize(query.get('size'));
  const category = query.get('category') ?? '';
  if (page === null || size === null || category.length > 40) return badRequest();
  const together = query.get('by') === 'product';
  const where = `store_id = ?1 AND (?2 = '' OR category = ?2)`;
  const [count, rows] = await db.batch([
    together ? db.prepare('SELECT 0 AS total') : db.prepare(`SELECT COUNT(*) AS total FROM promotions WHERE ${where}`).bind(store.id, category),
    db
      .prepare(
        `SELECT id, category, brand, product_name AS productName, form_weight AS formWeight, is_single AS isSingle, list_cents AS listCents,
                promo_cents AS promoCents, percent_off AS percentOff, on_promotion AS onPromotion, promo_out_the_door_adult_use_cents AS adultUseCents,
                promo_out_the_door_medical_cents AS medicalCents
         FROM promotions WHERE ${where}
         ORDER BY category_order, category, percent_off DESC, list_cents - promo_cents DESC, product_name COLLATE NOCASE, id
         LIMIT ?3 OFFSET ?4`,
      )
      .bind(store.id, category, together ? EVERY_ROW : size, together ? 0 : (page - 1) * size),
  ]);
  type Row = Pick<PromotionRow, 'id' | 'category' | 'brand' | 'productName' | 'formWeight' | 'percentOff'> & {
    isSingle: number;
    onPromotion: number;
    listCents: number;
    promoCents: number;
    adultUseCents: number;
    medicalCents: number;
  };
  const list: PromotionRow[] = ((rows?.results ?? []) as Row[]).map(({ listCents, promoCents, adultUseCents, medicalCents, isSingle, onPromotion, ...row }) => ({
    ...row,
    isSingle: isSingle === 1,
    onPromotion: onPromotion === 1,
    listPrice: dollars(listCents),
    promoPrice: dollars(promoCents),
    outTheDoorAdultUse: dollars(adultUseCents),
    outTheDoorMedical: dollars(medicalCents),
  }));
  if (together) {
    const shown = pageOfProducts(list, promotionKey, page, size);
    return json({ total: shown.total, page, pageSize: size, promotions: shown.rows } satisfies PromotionPage);
  }
  const result: PromotionPage = { total: (count?.results[0] as { total: number } | undefined)?.total ?? 0, page, pageSize: size, promotions: list };
  return json(result);
}

const STORE_PATH = /^\/api\/stores\/([1-9][0-9]{0,6})\/(price-points|menu|promotions)$/;

export async function storeRoute(db: D1Database, path: string, query: URLSearchParams): Promise<Response> {
  if (path === '/api/stores') return listStores(db);
  const match = STORE_PATH.exec(path);
  if (match === null) return notFound();
  const store = await findStore(db, Number(match[1]));
  if (store === null) return notFound();
  if (match[2] === 'price-points') return pricePoints(db, store);
  if (match[2] === 'menu') return menu(db, store, query);
  return promotions(db, store, query);
}
