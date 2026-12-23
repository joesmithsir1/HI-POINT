import type { MenuChange, MenuChangeKind, MenuChanges, MenuChangeStore } from '../shared/api';
import { ONE_PACKAGE } from './edible-match';
import { json } from './http';
import { dollars } from './stores';

export const CHANGE_DAYS = 14;
const MOST_CHANGES = 600;
const MAIN_CATEGORIES = 5;

const LABEL = "CASE WHEN category = 'Edibles' THEN edible_match WHEN form_weight LIKE 'Form not stated%' THEN '' ELSE form_weight END";

const CHANGED = `WITH relisted AS (
    SELECT brand, product_name, form_weight, MIN(list_cents) AS list_cents, MIN(promo_cents) AS promo_cents
    FROM tracked_products WHERE store_id = ?1 AND gone_on = ?2 GROUP BY brand, product_name, form_weight
  ),
  touched AS (
    SELECT listed.listing_key AS listing_key, listed.category AS category, listed.brand AS brand, listed.product_name AS product_name, listed.form_weight AS form_weight,
      listed.list_cents AS list_now, listed.promo_cents AS sale_now, listed.first_seen_on = ?2 AS is_new, relisted.list_cents IS NOT NULL AS is_relisted,
      CASE WHEN listed.first_seen_on = ?2 THEN relisted.list_cents ELSE earlier.list_cents END AS list_before,
      CASE WHEN listed.first_seen_on = ?2 THEN relisted.promo_cents ELSE earlier.promo_cents END AS sale_before
    FROM price_changes AS changed
    JOIN tracked_products AS listed ON listed.store_id = changed.store_id AND listed.listing_key = changed.listing_key AND listed.gone_on IS NULL
    LEFT JOIN price_changes AS earlier ON earlier.store_id = changed.store_id AND earlier.listing_key = changed.listing_key
      AND earlier.on_date = (SELECT MAX(older.on_date) FROM price_changes AS older WHERE older.store_id = changed.store_id AND older.listing_key = changed.listing_key AND older.on_date < ?2)
    LEFT JOIN relisted ON relisted.brand = listed.brand AND relisted.product_name = listed.product_name AND relisted.form_weight = listed.form_weight
    WHERE changed.store_id = ?1 AND changed.on_date = ?2 AND ?2 > (SELECT MIN(first_seen_on) FROM tracked_products WHERE store_id = ?1)
  ),
  found AS (
    SELECT CASE WHEN list_now < list_before THEN 'lower' ELSE 'higher' END AS kind, touched.*, list_before AS cents_before, list_now AS cents_now FROM touched WHERE list_now <> list_before
    UNION ALL
    SELECT CASE WHEN sale_before IS NULL THEN 'sale-started' WHEN sale_now IS NULL THEN 'sale-ended' ELSE 'sale-changed' END, touched.*, sale_before, sale_now
      FROM touched WHERE list_before IS NOT NULL AND sale_now IS NOT sale_before
    UNION ALL
    SELECT 'new', touched.*, NULL, sale_now FROM touched WHERE list_before IS NULL
    UNION ALL
    SELECT 'back', touched.*, NULL, sale_now FROM touched WHERE is_new = 0 AND list_now = list_before AND sale_now IS sale_before
    UNION ALL
    SELECT 'gone', gone.listing_key, gone.category, gone.brand, gone.product_name, gone.form_weight, gone.list_cents, gone.promo_cents, 0, 0, gone.list_cents, gone.promo_cents, gone.promo_cents, NULL
      FROM tracked_products AS gone WHERE gone.store_id = ?1 AND gone.gone_on = ?2
        AND NOT EXISTS (SELECT 1 FROM touched WHERE touched.is_new = 1 AND touched.brand = gone.brand AND touched.product_name = gone.product_name AND touched.form_weight = gone.form_weight)
  ),
  ours AS MATERIALIZED (
    SELECT category, LOWER(brand) AS brand_key, ${LABEL} AS label, MIN(list_cents) AS cents FROM products
    WHERE store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) AND store_id <> ?1 AND ${ONE_PACKAGE} AND weight_agrees = 1 AND TRIM(brand) <> '' AND ${LABEL} <> ''
    GROUP BY category, LOWER(brand), ${LABEL}
  ),
  theirs AS MATERIALIZED (
    SELECT listing_key, ${LABEL} AS label FROM products WHERE store_id = ?1 AND ${ONE_PACKAGE} AND weight_agrees = 1
  )`;

const ORDER = `CASE found.category WHEN 'Flower' THEN 0 WHEN 'Vape' THEN 1 WHEN 'Pre-Rolls' THEN 2 WHEN 'Concentrates' THEN 3 WHEN 'Edibles' THEN 4 ELSE 9 END`;

export function changeStatements(db: D1Database, storeId: number, date: string): D1PreparedStatement[] {
  return [
    db.prepare('DELETE FROM menu_changes WHERE store_id = ?1 AND (on_date >= ?2 OR on_date <= DATE(?2, ?3))').bind(storeId, date, `-${CHANGE_DAYS} days`),
    db
      .prepare(
        `INSERT INTO menu_changes (store_id, on_date, kind, category, category_order, brand, product_name, form_weight, cents_before, cents_now, list_cents, hi_pointe_cents)
         ${CHANGED}
         SELECT ?1, ?2, found.kind, found.category, ${ORDER}, found.brand, found.product_name, found.form_weight, found.cents_before, found.cents_now, found.list_now, ours.cents
         FROM found
         LEFT JOIN theirs ON theirs.listing_key = found.listing_key
         LEFT JOIN ours ON ours.category = found.category AND ours.brand_key = LOWER(found.brand)
           AND ours.label = CASE WHEN found.kind <> 'gone' THEN theirs.label WHEN found.category = 'Edibles' THEN '' ELSE found.form_weight END`,
      )
      .bind(storeId, date),
  ];
}

interface StoreRow {
  id: number;
  name: string;
  isHiPointe: number;
  milesFromHiPointe: number;
  menuAsOf: string | null;
  since: string | null;
  tracked: number;
}

interface ChangeRow extends Omit<MenuChange, 'store' | 'before' | 'now' | 'listPrice' | 'hiPointeListPrice'> {
  storeId: number;
  before: number | null;
  now: number | null;
  listCents: number;
  hiPointeCents: number | null;
}

export async function readMenuChanges(db: D1Database, days: 'newest' | 'all'): Promise<Response> {
  const shown = days === 'newest' ? 'menu_changes.on_date = stores.menu_captured_on' : '1 = 1';
  const [stores, counts, rows] = await db.batch([
    db.prepare(
      `SELECT id, name, is_hi_pointe AS isHiPointe, miles_from_hi_pointe AS milesFromHiPointe, menu_captured_on AS menuAsOf, previous_menu_on AS since,
         EXISTS (SELECT 1 FROM tracked_products WHERE store_id = stores.id AND first_seen_on < stores.menu_captured_on) AS tracked
       FROM stores WHERE menu_captured_on IS NOT NULL ORDER BY is_hi_pointe, miles_from_hi_pointe, id`,
    ),
    db.prepare(
      `SELECT menu_changes.store_id AS storeId, kind, COUNT(*) AS products, COUNT(hi_pointe_cents) AS alsoHere FROM menu_changes JOIN stores ON stores.id = menu_changes.store_id
       WHERE ${shown} AND category_order < ?1 GROUP BY menu_changes.store_id, kind`,
    ).bind(MAIN_CATEGORIES),
    db
      .prepare(
        `SELECT menu_changes.id AS id, menu_changes.store_id AS storeId, on_date AS onDate, kind, category, brand, product_name AS productName, form_weight AS formWeight,
           cents_before AS before, cents_now AS now, list_cents AS listCents, hi_pointe_cents AS hiPointeCents
         FROM menu_changes JOIN stores ON stores.id = menu_changes.store_id
         WHERE ${shown} AND category_order < ?1
         ORDER BY on_date DESC, hi_pointe_cents IS NULL, stores.is_hi_pointe, ABS(COALESCE(cents_now, 0) - COALESCE(cents_before, 0)) DESC, category_order, product_name LIMIT ?2`,
      )
      .bind(MAIN_CATEGORIES, MOST_CHANGES),
  ]);
  const storeRows = (stores?.results ?? []) as unknown as StoreRow[];
  const nameOf = new Map(storeRows.map((store) => [store.id, store.name]));
  const countRows = (counts?.results ?? []) as Array<{ storeId: number; kind: MenuChangeKind; products: number; alsoHere: number }>;
  const inDollars = (cents: number | null): number | null => (cents === null ? null : dollars(cents));
  const report: MenuChanges = {
    days: CHANGE_DAYS,
    stores: storeRows.map(
      (store): MenuChangeStore => ({
        store: store.name,
        isHiPointe: store.isHiPointe === 1,
        milesFromHiPointe: store.milesFromHiPointe,
        menuAsOf: store.menuAsOf!,
        since: store.tracked === 1 ? store.since : null,
        counts: countRows.filter((row) => row.storeId === store.id).map(({ kind, products, alsoHere }) => ({ kind, products, alsoHere })),
      }),
    ),
    changes: ((rows?.results ?? []) as unknown as ChangeRow[]).map(({ storeId, before, now, listCents, hiPointeCents, ...row }) => ({
      ...row,
      store: nameOf.get(storeId) ?? '',
      before: inDollars(before),
      now: inDollars(now),
      listPrice: dollars(listCents),
      hiPointeListPrice: inDollars(hiPointeCents),
    })),
  };
  return json(report);
}
