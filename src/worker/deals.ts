import { LIMITS, type DealsReport, type StoreDeals } from '../shared/api';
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

export async function listDeals(db: D1Database): Promise<Response> {
  const { results } = await db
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
    .bind(MAIN_CATEGORIES, LIMITS.dealsPerStore)
    .all<DealRow>();

  const stores: StoreDeals[] = [];
  for (const row of results) {
    let store = stores.find((candidate) => candidate.store === row.store);
    if (store === undefined) {
      store = { store: row.store, milesFromHiPointe: row.miles, singleItemsOnPromotion: row.onPromotion, deals: [] };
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
  const report: DealsReport = { capturedOn: results[0]?.capturedOn ?? null, stores };
  return json(report);
}
