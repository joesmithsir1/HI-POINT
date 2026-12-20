import { LIMITS, type CarriedDeal, type DealsReport, type StoreDeal, type StoreDeals } from '../shared/api';
import { json } from './http';

interface DealRow {
  id: number;
  store: string;
  miles: number;
  onPromotion: number;
  category: string;
  brand: string;
  productName: string;
  formWeight: string;
  listCents: number;
  promoCents: number;
  percentOff: number;
  adultUseCents: number;
  medicalCents: number;
  capturedOn: string;
}

const MAIN_CATEGORIES = 5;

interface MenuRow {
  id: number;
  storeId: number;
  category: string;
  categoryOrder: number;
  brand: string;
  productName: string;
  form: string;
  weightOrSize: string;
  extractTier: string;
  flowerGrade: string;
  listCents: number;
  promoCents: number | null;
  adultUseCents: number | null;
  medicalCents: number | null;
}

const MENU_COLUMNS = `id, store_id AS storeId, category, category_order AS categoryOrder, brand, product_name AS productName, form,
  weight_or_size AS weightOrSize, extract_tier AS extractTier, flower_grade AS flowerGrade, list_cents AS listCents, promo_cents AS promoCents,
  promo_out_the_door_adult_use_cents AS adultUseCents, promo_out_the_door_medical_cents AS medicalCents`;

const branded = (row: MenuRow): boolean => row.brand.trim() !== '';

const sameProduct = (row: MenuRow): string =>
  [row.category, row.brand.toLowerCase(), row.form, row.weightOrSize, row.extractTier, row.flowerGrade].join('\u0001');

const percentOff = (row: MenuRow): number => Math.round(((row.listCents - row.promoCents!) / row.listCents) * 100);

function largestFirst(a: MenuRow, b: MenuRow): number {
  return (
    percentOff(b) - percentOff(a) ||
    b.listCents - b.promoCents! - (a.listCents - a.promoCents!) ||
    a.storeId - b.storeId ||
    a.categoryOrder - b.categoryOrder ||
    a.productName.localeCompare(b.productName) ||
    a.id - b.id
  );
}

export async function listDeals(db: D1Database): Promise<Response> {
  const [top, storeRows, counts, promoted, ours] = await db.batch([
    db
      .prepare(
        `SELECT * FROM (
           SELECT promotions.id AS id, stores.name AS store, stores.miles_from_hi_pointe AS miles,
                  COUNT(*) OVER (PARTITION BY promotions.store_id) AS onPromotion,
                  ROW_NUMBER() OVER (
                    PARTITION BY promotions.store_id
                    ORDER BY promotions.percent_off DESC, promotions.list_cents - promotions.promo_cents DESC, promotions.category_order, promotions.product_name
                  ) AS position,
                  promotions.category AS category, promotions.brand AS brand, promotions.product_name AS productName,
                  promotions.form_weight AS formWeight, promotions.list_cents AS listCents, promotions.promo_cents AS promoCents,
                  promotions.percent_off AS percentOff, promotions.promo_out_the_door_adult_use_cents AS adultUseCents,
                  promotions.promo_out_the_door_medical_cents AS medicalCents, promotions.captured_on AS capturedOn
           FROM promotions JOIN stores ON stores.id = promotions.store_id
           WHERE stores.is_hi_pointe = 0 AND promotions.is_single = 1 AND promotions.category_order < ?1
         )
         WHERE position <= ?2
         ORDER BY miles, position`,
      )
      .bind(MAIN_CATEGORIES, LIMITS.dealsPerStore),
    db.prepare('SELECT id, name, is_hi_pointe AS isHiPointe FROM stores ORDER BY miles_from_hi_pointe'),
    db.prepare('SELECT store_id AS storeId, COUNT(*) AS listed, COUNT(promo_cents) AS promoted FROM products GROUP BY store_id'),
    db
      .prepare(
        `SELECT ${MENU_COLUMNS} FROM products
         WHERE store_id IN (SELECT id FROM stores WHERE is_hi_pointe = 0) AND promo_cents IS NOT NULL AND is_single = 1 AND category_order < ?1 AND list_cents > promo_cents`,
      )
      .bind(MAIN_CATEGORIES),
    db
      .prepare(
        `SELECT ${MENU_COLUMNS} FROM products
         WHERE store_id IN (SELECT id FROM stores WHERE is_hi_pointe = 1) AND is_single = 1 AND category_order < ?1`,
      )
      .bind(MAIN_CATEGORIES),
  ]);
  const results = (top?.results ?? []) as unknown as DealRow[];
  const storeList = (storeRows?.results ?? []) as Array<{ id: number; name: string; isHiPointe: number }>;
  const countOf = new Map(((counts?.results ?? []) as Array<{ storeId: number; listed: number; promoted: number }>).map((row) => [row.storeId, row]));
  const nameOf = new Map(storeList.map((store) => [store.id, store.name]));
  const onOffer = ((promoted?.results ?? []) as unknown as MenuRow[]).sort(largestFirst);
  const carriedHere = new Map<string, MenuRow[]>();
  for (const row of ((ours?.results ?? []) as unknown as MenuRow[]).filter(branded)) carriedHere.set(sameProduct(row), [...(carriedHere.get(sameProduct(row)) ?? []), row]);

  const stores: StoreDeals[] = [];
  for (const row of results) {
    let store = stores.find((candidate) => candidate.store === row.store);
    if (store === undefined) {
      const id = storeList.find((candidate) => candidate.name === row.store)!.id;
      const mine = onOffer.filter((offer) => offer.storeId === id);
      store = {
        store: row.store,
        milesFromHiPointe: row.miles,
        singleItemsOnPromotion: row.onPromotion,
        productsListed: countOf.get(id)?.listed ?? 0,
        productsOnPromotion: countOf.get(id)?.promoted ?? 0,
        deepestPercentOff: mine.length === 0 ? 0 : percentOff(mine[0]!),
        alsoAtHiPointe: mine.filter((offer) => carriedHere.has(sameProduct(offer))).length,
        deals: [],
      };
      stores.push(store);
    }
    store.deals.push({
      id: row.id,
      category: row.category,
      brand: row.brand,
      productName: row.productName,
      formWeight: row.formWeight,
      listPrice: row.listCents / 100,
      promoPrice: row.promoCents / 100,
      percentOff: row.percentOff,
      outTheDoorAdultUse: row.adultUseCents / 100,
      outTheDoorMedical: row.medicalCents / 100,
    });
  }

  const deal = (row: MenuRow): StoreDeal => ({
    id: row.id,
    store: nameOf.get(row.storeId) ?? '',
    category: row.category,
    brand: row.brand,
    productName: row.productName,
    formWeight: `${row.form}, ${row.weightOrSize}`,
    listPrice: row.listCents / 100,
    promoPrice: row.promoCents! / 100,
    percentOff: percentOff(row),
    outTheDoorAdultUse: (row.adultUseCents ?? 0) / 100,
    outTheDoorMedical: (row.medicalCents ?? 0) / 100,
  });
  const prices = (cents: Array<number | null>): number[] =>
    [...new Set(cents.filter((value): value is number => value !== null))].sort((a, b) => a - b).map((value) => value / 100);
  const carriedRows = onOffer.filter((offer) => carriedHere.has(sameProduct(offer)));
  const carried: CarriedDeal[] = carriedRows.slice(0, LIMITS.carriedDeals).map((row) => {
    const here = carriedHere.get(sameProduct(row))!;
    return {
      ...deal(row),
      hiPointeProducts: here.length,
      hiPointeListPrices: prices(here.map((product) => product.listCents)),
      hiPointePromoPrices: prices(here.map((product) => product.promoCents)),
    };
  });
  const home = storeList.find((store) => store.isHiPointe === 1);
  const report: DealsReport = {
    capturedOn: results[0]?.capturedOn ?? null,
    stores,
    hiPointe: home === undefined ? null : { productsListed: countOf.get(home.id)?.listed ?? 0, productsOnPromotion: countOf.get(home.id)?.promoted ?? 0 },
    largest: onOffer.slice(0, LIMITS.largestDeals).map(deal),
    carried,
    carriedTotal: carriedRows.length,
  };
  return json(report);
}
