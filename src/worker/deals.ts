import { LIMITS, type CarriedDeal, type DealsReport, type StoreDeal, type StoreDeals } from '../shared/api';
import { ONE_PACKAGE } from './edible-match';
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
}

const MAIN_CATEGORIES = 5;

interface OfferRow {
  id: number;
  storeId: number;
  category: string;
  brand: string;
  productName: string;
  form: string;
  weightOrSize: string;
  listCents: number;
  promoCents: number;
  percentOff: number;
  adultUseCents: number | null;
  medicalCents: number | null;
  pieces: number | null;
}

const piecesIn = (row: { pieces: number | null }): string => (row.pieces !== null && row.pieces > 1 ? `, ${row.pieces} pieces` : '');

interface CarriedRow extends OfferRow {
  products: number;
  listed: string;
  promoted: string;
}

interface StandingRow {
  storeId: number;
  deepest: number;
  alsoHere: number;
  noSaleHere: number;
  lowerSale: number;
}

const SAME_PRODUCT = ['category', 'brand_key', 'compared_as', 'extract_tier', 'flower_grade', 'infused'].map((column) => `ours.${column} IS offers.${column}`).join(' AND ') + ' AND offers.weight_agrees = 1';

const COMPARED_AS = "CASE WHEN category = 'Edibles' THEN edible_match ELSE form || ', ' || weight_or_size END";

const PERCENT_OFF = 'CAST(ROUND((list_cents - promo_cents) * 1.0 / list_cents * 100) AS INTEGER)';

const OFFERS = `offers AS MATERIALIZED (
    SELECT id, store_id, category, category_order, brand, LOWER(brand) AS brand_key, product_name, form, weight_or_size, package_size, pack_count, ${COMPARED_AS} AS compared_as, extract_tier, flower_grade, infused, weight_agrees, list_cents, promo_cents,
           promo_out_the_door_adult_use_cents, promo_out_the_door_medical_cents, ${PERCENT_OFF} AS percent_off
    FROM products
    WHERE store_id IN (SELECT id FROM stores WHERE is_hi_pointe = 0) AND on_promotion = 1 AND ${ONE_PACKAGE} AND category_order < ?1 AND list_cents > promo_cents
  )`;

const OURS = `ours AS MATERIALIZED (
    SELECT category, LOWER(brand) AS brand_key, ${COMPARED_AS} AS compared_as, extract_tier, flower_grade, infused, COUNT(*) AS products, JSON_GROUP_ARRAY(list_cents) AS listed,
      JSON_GROUP_ARRAY(promo_cents) AS promoted, MIN(promo_cents) AS lowest_sale
    FROM products
    WHERE store_id IN (SELECT id FROM stores WHERE is_hi_pointe = 1) AND ${ONE_PACKAGE} AND category_order < ?1 AND TRIM(brand) <> '' AND weight_agrees = 1 AND ${COMPARED_AS} <> ''
    GROUP BY category, LOWER(brand), ${COMPARED_AS}, extract_tier, flower_grade, infused
  )`;

const OFFER_COLUMNS = `offers.id AS id, offers.store_id AS storeId, offers.category AS category, offers.brand AS brand, offers.product_name AS productName, offers.form AS form,
  CASE WHEN offers.category = 'Edibles' AND offers.package_size <> '' THEN offers.package_size ELSE offers.weight_or_size END AS weightOrSize, CASE WHEN offers.category = 'Edibles' THEN offers.pack_count END AS pieces, offers.list_cents AS listCents, offers.promo_cents AS promoCents, offers.percent_off AS percentOff,
  offers.promo_out_the_door_adult_use_cents AS adultUseCents, offers.promo_out_the_door_medical_cents AS medicalCents`;

const LARGEST_FIRST = 'offers.percent_off DESC, offers.list_cents - offers.promo_cents DESC, offers.store_id, offers.category_order, offers.product_name COLLATE NOCASE, offers.id';

export async function listDeals(db: D1Database): Promise<Response> {
  const [top, storeRows, counts, standingRows, largestRows, carriedRows] = await db.batch([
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
                  promotions.promo_out_the_door_medical_cents AS medicalCents
           FROM promotions JOIN stores ON stores.id = promotions.store_id
           WHERE stores.is_hi_pointe = 0 AND promotions.on_promotion = 1 AND (promotions.is_single = 1 OR promotions.category = 'Edibles') AND promotions.category_order < ?1
         )
         WHERE position <= ?2
         ORDER BY miles, position`,
      )
      .bind(MAIN_CATEGORIES, LIMITS.dealsPerStore),
    db.prepare('SELECT id, name, is_hi_pointe AS isHiPointe, menu_captured_on AS menuAsOf FROM stores ORDER BY miles_from_hi_pointe, id'),
    db.prepare("SELECT store_id AS storeId, COUNT(*) AS listed, SUM(on_promotion) AS promoted, CASE WHEN MAX(listing_key) = '' THEN NULL ELSE COUNT(promo_cents) - SUM(on_promotion) END AS otherSale FROM products GROUP BY store_id"),
    db
      .prepare(
        `WITH ${OFFERS}, ${OURS}
         SELECT offers.store_id AS storeId, MAX(offers.percent_off) AS deepest, COUNT(ours.products) AS alsoHere,
           SUM(ours.products IS NOT NULL AND ours.lowest_sale IS NULL) AS noSaleHere, COALESCE(SUM(ours.lowest_sale > offers.promo_cents), 0) AS lowerSale
         FROM offers LEFT JOIN ours ON ${SAME_PRODUCT}
         GROUP BY offers.store_id`,
      )
      .bind(MAIN_CATEGORIES),
    db.prepare(`WITH ${OFFERS} SELECT ${OFFER_COLUMNS} FROM offers ORDER BY ${LARGEST_FIRST} LIMIT ?2`).bind(MAIN_CATEGORIES, LIMITS.largestDeals),
    db
      .prepare(
        `WITH ${OFFERS}, ${OURS}
         SELECT ${OFFER_COLUMNS}, ours.products AS products, ours.listed AS listed, ours.promoted AS promoted
         FROM offers JOIN ours ON ${SAME_PRODUCT}
         ORDER BY ${LARGEST_FIRST} LIMIT ?2`,
      )
      .bind(MAIN_CATEGORIES, LIMITS.carriedDeals),
  ]);
  const results = (top?.results ?? []) as unknown as DealRow[];
  const storeList = (storeRows?.results ?? []) as Array<{ id: number; name: string; isHiPointe: number; menuAsOf: string | null }>;
  const countOf = new Map(((counts?.results ?? []) as Array<{ storeId: number; listed: number; promoted: number; otherSale: number | null }>).map((row) => [row.storeId, row]));
  const nameOf = new Map(storeList.map((store) => [store.id, store.name]));
  const standingOf = new Map(((standingRows?.results ?? []) as unknown as StandingRow[]).map((row) => [row.storeId, row]));

  const stores: StoreDeals[] = [];
  for (const row of results) {
    let store = stores.find((candidate) => candidate.store === row.store);
    if (store === undefined) {
      const { id, menuAsOf } = storeList.find((candidate) => candidate.name === row.store)!;
      store = {
        store: row.store,
        milesFromHiPointe: row.miles,
        singleItemsOnPromotion: row.onPromotion,
        productsListed: countOf.get(id)?.listed ?? 0,
        productsOnPromotion: countOf.get(id)?.promoted ?? 0,
        productsOnOtherSale: countOf.get(id)?.otherSale ?? null,
        menuAsOf,
        deepestPercentOff: standingOf.get(id)?.deepest ?? 0,
        alsoAtHiPointe: standingOf.get(id)?.alsoHere ?? 0,
        noSaleAtHiPointe: standingOf.get(id)?.noSaleHere ?? 0,
        lowerThanHiPointeSale: standingOf.get(id)?.lowerSale ?? 0,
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

  const deal = (row: OfferRow): StoreDeal => ({
    id: row.id,
    store: nameOf.get(row.storeId) ?? '',
    category: row.category,
    brand: row.brand,
    productName: row.productName,
    formWeight: `${row.form}, ${row.weightOrSize}${piecesIn(row)}`,
    listPrice: row.listCents / 100,
    promoPrice: row.promoCents / 100,
    percentOff: row.percentOff,
    outTheDoorAdultUse: (row.adultUseCents ?? 0) / 100,
    outTheDoorMedical: (row.medicalCents ?? 0) / 100,
  });
  const prices = (cents: Array<number | null>): number[] =>
    [...new Set(cents.filter((value): value is number => value !== null))].sort((a, b) => a - b).map((value) => value / 100);
  const carried: CarriedDeal[] = ((carriedRows?.results ?? []) as unknown as CarriedRow[]).map((row) => ({
    ...deal(row),
    hiPointeProducts: row.products,
    hiPointeListPrices: prices(JSON.parse(row.listed) as number[]),
    hiPointePromoPrices: prices(JSON.parse(row.promoted) as Array<number | null>),
  }));
  const home = storeList.find((store) => store.isHiPointe === 1);
  const report: DealsReport = {
    capturedOn: storeList.reduce<string | null>((oldest, store) => (store.menuAsOf !== null && (oldest === null || store.menuAsOf < oldest) ? store.menuAsOf : oldest), null),
    stores,
    hiPointe: home === undefined ? null : { productsListed: countOf.get(home.id)?.listed ?? 0, productsOnPromotion: countOf.get(home.id)?.promoted ?? 0, productsOnOtherSale: countOf.get(home.id)?.otherSale ?? null, menuAsOf: home.menuAsOf },
    largest: ((largestRows?.results ?? []) as unknown as OfferRow[]).map(deal),
    carried,
    carriedTotal: [...standingOf.values()].reduce((sum, row) => sum + row.alsoHere, 0),
  };
  return json(report);
}
