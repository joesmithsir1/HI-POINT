import type { EdiblePrice, EdibleValue } from '../shared/api';
import { json } from './http';
import { dollars, withTax } from './stores';

const NAMED = "LOWER(products.product_name || ' ' || products.form_weight || ' ' || products.form)";
const KIND = `CASE
  WHEN ${NAMED} LIKE '%chocolate%' THEN 'Chocolate'
  WHEN ${NAMED} LIKE '%syrup%' THEN 'Syrups'
  WHEN ${NAMED} LIKE '%drink%' OR ${NAMED} LIKE '%beverage%' OR ${NAMED} LIKE '%soda%' OR ${NAMED} LIKE '%shot%' THEN 'Drinks'
  WHEN ${NAMED} LIKE '%gumm%' OR ${NAMED} LIKE '%pearl%' OR ${NAMED} LIKE '%gumdrop%' OR ${NAMED} LIKE '%chew%' THEN 'Gummies and chews'
  WHEN ${NAMED} LIKE '%capsule%' OR ${NAMED} LIKE '%tablet%' THEN 'Capsules and tablets'
  ELSE 'Other' END`;

type PriceRow = Omit<EdiblePrice, 'isHiPointe' | 'promotional' | 'price' | 'outTheDoorAdultUse' | 'outTheDoorMedical'> & { isHiPointe: number; promotional: number; cents: number; adultUseRate: number; medicalRate: number };

const priced = (column: 'list_cents' | 'promo_cents', promotional: 0 | 1): string => `SELECT stores.id AS storeId, stores.name AS store, stores.is_hi_pointe AS isHiPointe, stores.miles_from_hi_pointe AS milesFromHiPointe,
    stores.menu_captured_on AS menuAsOf, stores.adult_use_tax_rate AS adultUseRate, stores.medical_tax_rate AS medicalRate, ${KIND} AS kind, products.thc_mg AS thcMg, ${promotional} AS promotional,
    products.brand AS brand, products.product_name AS productName, CASE WHEN products.pack_count > 1 THEN products.pack_count END AS pieces, products.${column} AS cents
  FROM products JOIN stores ON stores.id = products.store_id
  WHERE products.category = 'Edibles' AND products.thc_mg > 0 AND products.${column} > 0${promotional === 1 ? ' AND products.on_promotion = 1' : ''}`;

export async function readEdibleValue(db: D1Database): Promise<Response> {
  const [prices, leftOut] = await db.batch([
    db.prepare(
      `WITH priced AS (${priced('list_cents', 0)} UNION ALL ${priced('promo_cents', 1)}),
       ranked AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY storeId, kind, thcMg, promotional ORDER BY cents, productName) AS place,
         COUNT(*) OVER (PARTITION BY storeId, kind, thcMg, promotional) AS packages FROM priced)
       SELECT store, isHiPointe, milesFromHiPointe, menuAsOf, adultUseRate, medicalRate, kind, thcMg, promotional, brand, productName, pieces, cents, packages
       FROM ranked WHERE place = 1 ORDER BY promotional, cents / thcMg, milesFromHiPointe, productName`,
    ),
    db.prepare(
      `SELECT stores.name AS store, brand, product_name AS productName, weight_or_size AS listed, CASE WHEN pack_count > 1 THEN pack_count END AS pieces, list_cents AS cents
       FROM products JOIN stores ON stores.id = products.store_id
       WHERE category = 'Edibles' AND thc_mg IS NULL ORDER BY stores.miles_from_hi_pointe, stores.id, brand, product_name`,
    ),
  ]);
  const value: EdibleValue = {
    prices: ((prices?.results ?? []) as unknown as PriceRow[]).map(({ cents, adultUseRate, medicalRate, isHiPointe, promotional, ...row }) => ({
      ...row,
      isHiPointe: isHiPointe === 1,
      promotional: promotional === 1,
      price: dollars(cents),
      outTheDoorAdultUse: withTax(cents, adultUseRate),
      outTheDoorMedical: withTax(cents, medicalRate),
    })),
    leftOut: ((leftOut?.results ?? []) as Array<{ store: string; brand: string; productName: string; listed: string; pieces: number | null; cents: number }>).map(({ cents, ...row }) => ({ ...row, price: dollars(cents) })),
  };
  return json(value);
}
