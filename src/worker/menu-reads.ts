import type { Fetcher } from './ai-providers';
import { EDIBLE_DOUBTS, EDIBLE_MATCHES, EDIBLE_THC, ONE_PACKAGE } from './edible-match';
import { ReadFailure } from './league-reads';
import { changeStatements } from './menu-changes';
import { answersChanged } from './saved-answers';

export interface MenuFeed {
  address: string;
  key: string;
}

export const MENU_HOUR = 14;
export const MAX_MENU_CHARACTERS = 1_900_000;
const MAX_LIST_CHARACTERS = 200_000;
const WAIT_MS = 20_000;
const SAME_PRICE_CENTS = 100;
const PRICE_PER_GRAM_LIMIT = 3.5;
const LOWEST_TAX = 0.04;
const HIGHEST_TAX = 0.35;

const CATEGORIES = ['Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles'];
const OTHER_CATEGORIES = ['CBD', 'Tinctures', 'Topicals'];
const OTHER_ORDER = 9;
export const categoryOrder = (category: string): number => (CATEGORIES.includes(category) ? CATEGORIES.indexOf(category) : OTHER_ORDER);
const EXTRACTS = ['Distillate', 'Live resin', 'Cured resin', 'Live rosin', 'Hash', 'RSO'];
const OILS = [...EXTRACTS, 'Liquid diamond'];
const GRADES = ['Whole flower', 'Small buds', 'Ground / shake', 'Infused flower'];
const NAME_WEIGHTS = '[1,1.25,1.5,2,3,3.5]';

const quoted = (words: string[]): string => words.map((word) => `'${word}'`).join(', ');
const field = (name: string): string => `json_extract(item.value, '$.${name}')`;
const text = (name: string): string => `TRIM(COALESCE(${field(name)}, ''))`;
const cents = (name: string): string => `CAST(ROUND(${field(name)} * 100) AS INTEGER)`;
const withTax = (price: string, rate: string): string => `CAST(ROUND(${price} * (1 + stores.${rate})) AS INTEGER)`;

const ITEMS = `menu_incoming, json_each(menu_incoming.body, '$.products') AS item`;
const EXTRACT = `COALESCE(NULLIF(${text('oil_type')}, ''), NULLIF(${text('extract_tier')}, ''), CASE ${text('category')} WHEN 'Vape' THEN 'Distillate' ELSE '' END)`;
const ONE_ROLL = `${text('form')} = 'Multi-packs' AND COALESCE(${field('pack_count')}, 0) < 2 AND CAST(${text('weight_or_size')} AS REAL) <= 2`;
const FORM_WEIGHT = `CASE WHEN ${ONE_ROLL} THEN REPLACE(${text('form_weight')}, 'Multi-pack', 'Single pre-roll') WHEN ${text('oil_type')} <> '' AND ${text('extract_tier')} <> '' THEN REPLACE(${text('form_weight')}, ${text('extract_tier')}, ${text('oil_type')}) ELSE ${text('form_weight')} END`;

const STRAIN = `${text('category')} = 'Flower' AND ${text('strain')} <> '' AND LOWER(${text('strain')}) <> LOWER(${text('brand')})`;

const CHECK = `SELECT json_extract(body, '$.store_id') AS storeId, json_extract(body, '$.menu_date') AS menuDate, json_extract(body, '$.product_count') AS stated, checked.*
  FROM menu_incoming, (
    SELECT COUNT(*) AS found,
      COUNT(DISTINCT NULLIF(${text('listing_id')}, '')) AS listings,
      TOTAL(${text('category')} NOT IN (${quoted([...CATEGORIES, ...OTHER_CATEGORIES])})) AS badCategory,
      TOTAL(${text('category')} IN (${quoted(CATEGORIES)}) AND ${text('form_weight')} = '') AS noFormWeight,
      TOTAL(json_type(item.value, '$.list_price') IS NULL OR json_type(item.value, '$.list_price') NOT IN ('integer', 'real') OR ${field('list_price')} <= 0) AS badPrice,
      TOTAL(json_type(item.value, '$.sale_price') IS NOT NULL AND json_type(item.value, '$.sale_price') <> 'null'
        AND (json_type(item.value, '$.sale_price') NOT IN ('integer', 'real') OR ${field('sale_price')} <= 0 OR ${cents('sale_price')} >= ${cents('list_price')})) AS badSale,
      TOTAL(${text('category')} IN ('Vape', 'Concentrates') AND ${text('extract_tier')} NOT IN ('', ${quoted(EXTRACTS)})) AS badExtract,
      TOTAL(${text('oil_type')} NOT IN ('', ${quoted(OILS)})) AS badOil,
      TOTAL(${text('category')} = 'Flower' AND ${text('flower_grade')} NOT IN (${quoted(GRADES)})) AS badGrade,
      TOTAL(${text('category')} = 'Pre-Rolls' AND COALESCE(json_type(item.value, '$.infused'), '') NOT IN ('true', 'false')) AS badInfused,
      TOTAL(COALESCE(json_type(item.value, '$.single'), '') NOT IN ('true', 'false')) AS badSingle,
      TOTAL(${text('product_name')} = '') AS noName,
      COUNT(DISTINCT CASE WHEN ${STRAIN} THEN LOWER(${text('strain')}) END) AS strains
    FROM ${ITEMS} WHERE menu_incoming.store_id = ?1
  ) AS checked WHERE menu_incoming.store_id = ?1`;

interface CheckRow {
  storeId: string | null;
  menuDate: string | null;
  stated: number | null;
  found: number;
  listings: number;
  badCategory: number;
  noFormWeight: number;
  badPrice: number;
  badSale: number;
  badExtract: number;
  badOil: number;
  badGrade: number;
  badInfused: number;
  badSingle: number;
  noName: number;
  strains: number;
}

const PROBLEMS: Array<[keyof CheckRow, string]> = [
  ['badCategory', 'an unknown category'],
  ['noFormWeight', 'no form and weight'],
  ['badPrice', 'no list price'],
  ['badSale', 'a sale price that is not below the list price'],
  ['badExtract', 'an unknown extract tier'],
  ['badOil', 'an unknown oil type'],
  ['badGrade', 'an unknown flower grade'],
  ['badInfused', 'no infused value'],
  ['badSingle', 'no single value'],
  ['noName', 'no name'],
];

interface StoreRow {
  id: number;
  capturedOn: string | null;
  products: number;
  strains: number;
  fromFeed: number;
}

export async function ask(fetcher: Fetcher, feed: MenuFeed, path: string, limit: number): Promise<string> {
  let response: Response;
  try {
    response = await fetcher(`${feed.address}/api/v1/hub/stl/${path}`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${feed.key}` },
      redirect: 'manual',
      signal: AbortSignal.timeout(WAIT_MS),
    });
  } catch {
    throw new ReadFailure('no answer');
  }
  if (response.status !== 200) throw new ReadFailure(`answered ${response.status}`);
  const body = await response.text();
  if (body.length > limit) throw new ReadFailure('the answer was too long');
  return body;
}

const isDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

function problemWith(row: CheckRow, key: string, store: StoreRow, today: string): string | null {
  if (row.storeId !== key) return 'the menu was for a different store';
  if (!isDate(row.menuDate) || row.menuDate > today) return 'the menu date could not be read';
  if (row.found === 0) return 'the menu was empty';
  if (row.stated !== row.found) return `the menu had ${row.found} products and said ${row.stated}`;
  if (row.listings !== row.found) return `${row.found - row.listings} listings had a repeated or missing id`;
  for (const [column, words] of PROBLEMS) if (Number(row[column]) > 0) return `${Number(row[column])} products had ${words}`;
  if (row.found * 2 < store.products) return `the menu had ${row.found} products, less than half of the last ${store.products}`;
  return null;
}

const COMPARED_AS = "CASE WHEN category = 'Edibles' THEN edible_match WHEN form_weight LIKE 'Form not stated%' THEN '' ELSE form_weight END";

const COMPARED = `lowest AS MATERIALIZED (
    SELECT store_id, category, category_order, LOWER(brand) AS brand_key, MIN(brand) AS brand, ${COMPARED_AS} AS form_weight, MIN(list_cents) AS cents, CASE WHEN category = 'Edibles' THEN pack_count END AS pieces
    FROM products
    WHERE store_id IN (SELECT id FROM stores WHERE is_hi_pointe = 1 UNION SELECT id FROM compared_now) AND category_order < ${CATEGORIES.length} AND ${ONE_PACKAGE} AND weight_agrees = 1 AND TRIM(brand) <> '' AND ${COMPARED_AS} <> ''
    GROUP BY store_id, category, category_order, LOWER(brand), ${COMPARED_AS}
  ),
  pairs AS (
    SELECT theirs.store_id AS store_id, MIN(home.menu_captured_on, stores.menu_captured_on) AS captured_on, ours.category AS category, ours.category_order AS category_order,
      ours.brand AS brand, ours.form_weight AS form_weight, ours.cents AS ours, theirs.cents AS theirs, ours.pieces AS our_pieces, theirs.pieces AS their_pieces
    FROM stores AS home
    JOIN lowest AS ours ON ours.store_id = home.id
    JOIN lowest AS theirs ON theirs.category = ours.category AND theirs.brand_key = ours.brand_key AND theirs.form_weight = ours.form_weight
    JOIN stores ON stores.id = theirs.store_id
    WHERE home.is_hi_pointe = 1 AND stores.is_hi_pointe = 0
  )`;

const COMPARED_NOW = `compared_now AS MATERIALIZED (
    SELECT id FROM stores WHERE is_hi_pointe = 0 AND (id = ?1 OR ?1 = (SELECT id FROM stores WHERE is_hi_pointe = 1))
      AND EXISTS (SELECT 1 FROM products WHERE products.store_id = stores.id AND listing_key <> '')
      AND EXISTS (SELECT 1 FROM products WHERE products.store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) AND listing_key <> '')
  )`;

export function comparisonStatements(db: D1Database, storeId: number): D1PreparedStatement[] {
  const run = (sql: string): D1PreparedStatement => db.prepare(sql).bind(storeId);
  return [
    run(`WITH ${COMPARED_NOW} DELETE FROM head_to_head_categories WHERE store_id IN (SELECT id FROM compared_now)`),
    run(`WITH ${COMPARED_NOW} DELETE FROM lower_priced_products WHERE store_id IN (SELECT id FROM compared_now)`),
    run(
      `INSERT INTO head_to_head_categories (store_id, captured_on, category, category_order, shared_products, hi_pointe_lower, same_price, competitor_lower)
       WITH ${COMPARED_NOW}, ${COMPARED}
       SELECT store_id, captured_on, category, category_order, COUNT(*), SUM(theirs - ours > ${SAME_PRICE_CENTS}), SUM(ABS(theirs - ours) <= ${SAME_PRICE_CENTS}), SUM(ours - theirs > ${SAME_PRICE_CENTS})
       FROM pairs WHERE store_id IN (SELECT id FROM compared_now) GROUP BY store_id, captured_on, category, category_order`,
    ),
    run(
      `INSERT INTO lower_priced_products (store_id, captured_on, category, category_order, brand, form_weight, hi_pointe_list_cents, competitor_list_cents, hi_pointe_pieces, competitor_pieces)
       WITH ${COMPARED_NOW}, ${COMPARED}
       SELECT store_id, captured_on, category, category_order, brand, form_weight, ours, theirs, our_pieces, their_pieces FROM pairs WHERE ours - theirs > ${SAME_PRICE_CENTS} AND store_id IN (SELECT id FROM compared_now)`,
    ),
  ];
}

function strainStatements(db: D1Database, storeId: number, date: string): D1PreparedStatement[] {
  return [
    db.prepare('DELETE FROM flower_strains WHERE store_id = ?1').bind(storeId),
    db
      .prepare(
        `INSERT INTO flower_strains (store_id, captured_on, strain, listings)
         SELECT menu_incoming.store_id, ?2, MIN(${text('strain')}), COUNT(*) FROM ${ITEMS} WHERE menu_incoming.store_id = ?1 AND ${STRAIN} GROUP BY LOWER(${text('strain')})`,
      )
      .bind(storeId, date),
  ];
}

function menuStatements(db: D1Database, storeId: number, date: string, strains: boolean): D1PreparedStatement[] {
  const run = (sql: string): D1PreparedStatement => db.prepare(sql).bind(storeId);
  const dated = (sql: string): D1PreparedStatement => db.prepare(sql).bind(storeId, date);
  const LABEL = "CASE WHEN form_weight = '' THEN product_name WHEN category = 'Edibles' THEN REPLACE(form_weight, weight_or_size, package_size) ELSE form_weight END";
  const points = (promotional: 0 | 1, price: string): D1PreparedStatement =>
    dated(
      `INSERT INTO price_points (store_id, captured_on, category, category_order, form_weight, is_promotional, price_cents, product_count)
       SELECT store_id, ?2, category, category_order, ${LABEL}, ${promotional}, ${price}, COUNT(*) FROM products
       WHERE store_id = ?1 AND ${ONE_PACKAGE} AND ${price} IS NOT NULL GROUP BY store_id, category, category_order, ${LABEL}, ${price}`,
    );
  return [
    run('DELETE FROM products WHERE store_id = ?1'),
    dated(
      `INSERT INTO products (store_id, captured_on, category, category_order, form, weight_or_size, extract_tier, flower_grade, brand, product_name, strain_type, thc, thc_unit,
         is_single, pack_count, list_cents, promo_cents, list_out_the_door_adult_use_cents, list_out_the_door_medical_cents, promo_out_the_door_adult_use_cents,
         promo_out_the_door_medical_cents, listing_key, form_weight, infused, on_promotion, weight_agrees)
       SELECT stores.id, ?2, ${text('category')},
         CASE ${text('category')} ${CATEGORIES.map((name, order) => `WHEN '${name}' THEN ${order}`).join(' ')} ELSE ${OTHER_ORDER} END,
         CASE WHEN ${ONE_ROLL} THEN 'Single pre-rolls' ELSE ${text('form')} END, ${text('weight_or_size')}, ${EXTRACT}, ${text('flower_grade')}, ${text('brand')}, ${text('product_name')}, ${text('strain_type')},
         CAST(${field('thc')} AS REAL), ${text('thc_unit')}, CASE WHEN ${ONE_ROLL} THEN 1 ELSE ${field('single')} END, ${field('pack_count')}, ${cents('list_price')}, ${cents('sale_price')},
         ${withTax(cents('list_price'), 'adult_use_tax_rate')}, ${withTax(cents('list_price'), 'medical_tax_rate')},
         ${withTax(cents('sale_price'), 'adult_use_tax_rate')}, ${withTax(cents('sale_price'), 'medical_tax_rate')},
         ${text('listing_id')}, ${FORM_WEIGHT}, ${field('infused')},
         CASE WHEN ${field('sale_price')} IS NOT NULL AND ${field('on_promotion_flag')} = 1 THEN 1 ELSE 0 END,
         CASE WHEN ${text('category')} IN ('Vape', 'Concentrates', 'Pre-Rolls') AND ${field('single')} = 1 AND EXISTS (
           SELECT 1 FROM json_each('${NAME_WEIGHTS}') AS named
           WHERE named.value > CAST(${text('weight_or_size')} AS REAL) + 0.011 AND LOWER(' ' || ${text('product_name')} || ' ') LIKE '% ' || named.value || 'g %'
         ) THEN 0 ELSE 1 END
       FROM stores JOIN menu_incoming ON menu_incoming.store_id = stores.id, json_each(menu_incoming.body, '$.products') AS item
       WHERE stores.id = ?1`,
    ),
    run(
      `UPDATE products SET weight_agrees = 0
       FROM (SELECT brand, product_name, flower_grade, MIN(list_cents / CAST(weight_or_size AS REAL)) AS lowest, MAX(list_cents / CAST(weight_or_size AS REAL)) AS highest
         FROM products WHERE store_id = ?1 AND category_order = 0 AND is_single = 1 AND CAST(weight_or_size AS REAL) > 0
         GROUP BY brand, product_name, flower_grade HAVING COUNT(DISTINCT weight_or_size) > 1) AS sizes
       WHERE products.store_id = ?1 AND products.category_order = 0 AND products.is_single = 1 AND products.brand = sizes.brand AND products.product_name = sizes.product_name AND products.flower_grade = sizes.flower_grade
         AND (sizes.highest * CAST(products.weight_or_size AS REAL) > ${PRICE_PER_GRAM_LIMIT} * products.list_cents OR products.list_cents > ${PRICE_PER_GRAM_LIMIT} * sizes.lowest * CAST(products.weight_or_size AS REAL))`,
    ),
    run(`${EDIBLE_THC} AND products.store_id = ?1`),
    run(`${EDIBLE_DOUBTS} AND products.store_id = ?1`),
    run(`${EDIBLE_MATCHES} AND products.store_id = ?1`),
    dated(
      `INSERT INTO price_changes (store_id, listing_key, on_date, list_cents, promo_cents)
       SELECT products.store_id, products.listing_key, ?2, products.list_cents, products.promo_cents
       FROM products LEFT JOIN tracked_products AS known ON known.store_id = products.store_id AND known.listing_key = products.listing_key
       WHERE products.store_id = ?1 AND (known.listing_key IS NULL OR known.gone_on IS NOT NULL OR known.list_cents <> products.list_cents OR known.promo_cents IS NOT products.promo_cents)
       ON CONFLICT (store_id, listing_key, on_date) DO UPDATE SET list_cents = excluded.list_cents, promo_cents = excluded.promo_cents`,
    ),
    dated(
      `INSERT INTO tracked_products (store_id, listing_key, category, brand, product_name, form_weight, list_cents, promo_cents, first_seen_on)
       SELECT store_id, listing_key, category, brand, product_name, form_weight, list_cents, promo_cents, ?2 FROM products WHERE store_id = ?1
       ON CONFLICT (store_id, listing_key) DO UPDATE SET category = excluded.category, brand = excluded.brand, product_name = excluded.product_name,
         form_weight = excluded.form_weight, list_cents = excluded.list_cents, promo_cents = excluded.promo_cents, gone_on = NULL,
         changes = (SELECT COUNT(*) FROM price_changes WHERE price_changes.store_id = tracked_products.store_id AND price_changes.listing_key = tracked_products.listing_key) - 1
       WHERE gone_on IS NOT NULL OR list_cents <> excluded.list_cents OR promo_cents IS NOT excluded.promo_cents OR product_name <> excluded.product_name
         OR brand <> excluded.brand OR category <> excluded.category OR form_weight <> excluded.form_weight`,
    ),
    dated(
      `UPDATE tracked_products SET gone_on = ?2 WHERE store_id = ?1 AND gone_on IS NULL
         AND listing_key NOT IN (SELECT listing_key FROM products WHERE store_id = ?1)`,
    ),
    run('DELETE FROM promotions WHERE store_id = ?1'),
    run(
      `INSERT INTO promotions (store_id, captured_on, category, category_order, brand, product_name, form_weight, is_single, list_cents, promo_cents, percent_off,
         promo_out_the_door_adult_use_cents, promo_out_the_door_medical_cents, on_promotion)
       SELECT store_id, captured_on, category, category_order, brand, product_name, form_weight, is_single, list_cents, promo_cents,
         CAST(ROUND((list_cents - promo_cents) * 100.0 / list_cents) AS INTEGER), promo_out_the_door_adult_use_cents, promo_out_the_door_medical_cents, on_promotion
       FROM products WHERE store_id = ?1 AND promo_cents IS NOT NULL`,
    ),
    run('DELETE FROM price_points WHERE store_id = ?1'),
    points(0, 'list_cents'),
    points(1, 'promo_cents'),
    ...(strains ? strainStatements(db, storeId, date) : []),
    dated('UPDATE stores SET previous_menu_on = CASE WHEN menu_captured_on < ?2 THEN menu_captured_on ELSE previous_menu_on END, menu_captured_on = ?2 WHERE id = ?1'),
    ...changeStatements(db, storeId, date),
    ...comparisonStatements(db, storeId),
    answersChanged(db),
    run('DELETE FROM menu_incoming WHERE store_id = ?1'),
  ];
}

export async function readMenu(db: D1Database, fetcher: Fetcher, feed: MenuFeed, key: string, today: string): Promise<void> {
  const store = await db
    .prepare(
      `SELECT id, menu_captured_on AS capturedOn, (SELECT COUNT(*) FROM products WHERE store_id = stores.id) AS products,
         (SELECT COUNT(*) FROM flower_strains WHERE store_id = stores.id) AS strains,
         EXISTS (SELECT 1 FROM products WHERE store_id = stores.id AND listing_key <> '') AS fromFeed FROM stores WHERE feed_key = ?1`,
    )
    .bind(key)
    .first<StoreRow>();
  if (store === null) throw new ReadFailure(`no store ${key}`);
  const body = await ask(fetcher, feed, `menu?store_id=${encodeURIComponent(key)}`, MAX_MENU_CHARACTERS);
  const clear = db.prepare('DELETE FROM menu_incoming WHERE store_id = ?1').bind(store.id);
  const [, , checked] = await db.batch([clear, db.prepare('INSERT INTO menu_incoming (store_id, body) VALUES (?1, ?2)').bind(store.id, body), db.prepare(CHECK).bind(store.id)]);
  const row = checked?.results[0] as unknown as CheckRow | undefined;
  const problem = row === undefined ? 'the menu could not be read' : problemWith(row, key, store, today);
  if (problem !== null) {
    await clear.run();
    throw new ReadFailure(problem);
  }
  const date = row!.menuDate!;
  if (store.capturedOn !== null && date < store.capturedOn) {
    await clear.run();
    throw new ReadFailure(`the menu was dated ${date}, before the one already here`);
  }
  if (date === store.capturedOn && date < today && store.fromFeed === 1) {
    await clear.run();
    throw new ReadFailure(`the newest menu is dated ${date}`);
  }
  await db.batch(menuStatements(db, store.id, date, row!.strains * 2 >= store.strains));
  if (date < today) throw new ReadFailure(`the newest menu is dated ${date}`);
}

type Row = Record<string, unknown>;

function parsed(body: string): Row {
  let answer: unknown;
  try {
    answer = JSON.parse(body);
  } catch {
    throw new ReadFailure('the answer could not be read');
  }
  if (typeof answer !== 'object' || answer === null) throw new ReadFailure('the answer could not be read');
  return answer as Row;
}

function rowsOf(answer: Row, name: string): Row[] {
  const list = answer[name];
  if (!Array.isArray(list) || list.length === 0) throw new ReadFailure(`the answer had no ${name}`);
  return list as Row[];
}

const numberIn = (value: unknown, low: number, high: number): number | null => (typeof value === 'number' && value >= low && value <= high ? value : null);
const wordsIn = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' && value.length <= 200 ? value.trim() : null);
const flag = (value: unknown): 0 | 1 | null => (value === true ? 1 : value === false ? 0 : null);

const TAXED: Array<[table: string, columns: Array<[after: string, before: string, rate: string]>]> = [
  ['products', [
    ['list_out_the_door_adult_use_cents', 'list_cents', 'adult_use_tax_rate'],
    ['list_out_the_door_medical_cents', 'list_cents', 'medical_tax_rate'],
    ['promo_out_the_door_adult_use_cents', 'promo_cents', 'adult_use_tax_rate'],
    ['promo_out_the_door_medical_cents', 'promo_cents', 'medical_tax_rate'],
  ]],
  ['promotions', [
    ['promo_out_the_door_adult_use_cents', 'promo_cents', 'adult_use_tax_rate'],
    ['promo_out_the_door_medical_cents', 'promo_cents', 'medical_tax_rate'],
  ]],
];

export const taxStatements = (db: D1Database): D1PreparedStatement[] =>
  TAXED.map(([table, columns]) => {
    const taxed = columns.map(([after, before, rate]) => [after, withTax(`${table}.${before}`, rate)] as const);
    return db.prepare(
      `UPDATE ${table} SET ${taxed.map(([after, price]) => `${after} = ${price}`).join(', ')} FROM stores
       WHERE stores.id = ${table}.store_id AND (${taxed.map(([after, price]) => `${table}.${after} IS NOT ${price}`).join(' OR ')})`,
    );
  });

export async function readStores(db: D1Database, fetcher: Fetcher, feed: MenuFeed, today: string): Promise<void> {
  const stores = rowsOf(parsed(await ask(fetcher, feed, 'stores', MAX_LIST_CHARACTERS)), 'stores').map((store) => {
    const adultUse = numberIn(store.adult_use_tax_rate, LOWEST_TAX, HIGHEST_TAX);
    const medical = numberIn(store.medical_tax_rate, LOWEST_TAX, HIGHEST_TAX);
    const taxed = adultUse !== null && medical !== null && medical <= adultUse;
    return {
      key: wordsIn(store.store_id),
      rating: numberIn(store.google_rating, 1, 5),
      reviews: numberIn(store.google_review_count, 0, 1_000_000),
      medical: flag(store.serves_medical),
      pickup: flag(store.has_pickup),
      delivery: flag(store.has_delivery),
      adultUseTax: taxed ? adultUse : null,
      medicalTax: taxed ? medical : null,
    };
  });
  const { results } = await db.prepare('SELECT feed_key AS key FROM stores WHERE feed_key IS NOT NULL').all<{ key: string }>();
  await db.batch([
    db
      .prepare(
        `UPDATE stores SET
           google_rating_on = CASE WHEN COALESCE(read.value ->> 'rating', google_rating) IS NOT google_rating OR COALESCE(read.value ->> 'reviews', google_review_count) IS NOT google_review_count THEN ?2 ELSE google_rating_on END,
           google_rating = COALESCE(read.value ->> 'rating', google_rating), google_review_count = COALESCE(CAST(read.value ->> 'reviews' AS INTEGER), google_review_count),
           serves_medical = COALESCE(read.value ->> 'medical', serves_medical), has_pickup = COALESCE(read.value ->> 'pickup', has_pickup), has_delivery = COALESCE(read.value ->> 'delivery', has_delivery),
           adult_use_tax_rate = COALESCE(read.value ->> 'adultUseTax', adult_use_tax_rate), medical_tax_rate = COALESCE(read.value ->> 'medicalTax', medical_tax_rate)
         FROM json_each(?1) AS read WHERE stores.feed_key = read.value ->> 'key'`,
      )
      .bind(JSON.stringify(stores), today),
    ...taxStatements(db),
    answersChanged(db),
  ]);
  const known = new Set(results.map((store) => store.key));
  const problems = [
    ['without', results.filter((store) => !stores.some((read) => read.key === store.key)).map((store) => store.key)],
    ['without a tax rate for', stores.filter((store) => store.key !== null && known.has(store.key) && store.adultUseTax === null).map((store) => store.key)],
    ['and not yet on the site:', stores.filter((store) => store.key === null || !known.has(store.key)).map((store) => store.key ?? 'a store with no id')],
  ].flatMap(([words, keys]) => (keys!.length === 0 ? [] : [`${words as string} ${(keys as string[]).join(', ')}`]));
  if (problems.length > 0) throw new ReadFailure(`saved, ${problems.join('; ')}`);
}

interface MarketStore {
  name: string;
  listings: number;
  share: number;
  low: number | null;
  high: number | null;
  strains: number;
}

export async function readMarket(db: D1Database, fetcher: Fetcher, feed: MenuFeed, today: string): Promise<void> {
  const answer = parsed(await ask(fetcher, feed, 'market', MAX_LIST_CHARACTERS));
  const date = answer.menu_date;
  if (!isDate(date) || date > today) throw new ReadFailure('the market date could not be read');
  const [names, places] = await db.batch([
    db.prepare('SELECT name_received AS received, name FROM market_names'),
    db.prepare('SELECT name, (SELECT MAX(captured_on) FROM stl_market) AS capturedOn FROM stl_dispensaries ORDER BY position'),
  ]);
  const nameOf = new Map(((names?.results ?? []) as Array<{ received: string; name: string }>).map((row) => [row.received, row.name]));
  const known = (places?.results ?? []) as Array<{ name: string; capturedOn: string }>;
  const unknown = new Set<string>();
  const knownNames = new Set(known.map((row) => row.name));
  if (known[0] !== undefined && date < known[0].capturedOn) throw new ReadFailure(`the market figures were dated ${date}, before the ones already here`);
  const readName = (value: unknown): string => {
    const words = wordsIn(value);
    if (words === null) throw new ReadFailure('a dispensary had no name');
    return nameOf.get(words) ?? words;
  };
  const count = (value: unknown, low: number, high: number, what: string): number => {
    const found = numberIn(value, low, high);
    if (found === null) throw new ReadFailure(`${what} could not be read`);
    return Math.round(found);
  };
  const received: MarketStore[] = rowsOf(answer, 'dispensaries').map((row) => {
    const low = numberIn(row.discount_low_percent, 0, 100);
    const high = numberIn(row.discount_high_percent, 0, 100);
    const pair = low !== null && high !== null;
    return {
      name: readName(row.name),
      listings: count(row.listings, 1, 100_000, 'a product count'),
      share: count(row.share_with_sale_price_percent, 0, 100, 'a sale share'),
      low: pair ? Math.round(low) : null,
      high: pair ? Math.round(high) : null,
      strains: count(row.flower_strains, 0, 10_000, 'a strain count'),
    };
  });
  const stores = received.filter((store) => {
    if (!knownNames.has(store.name)) unknown.add(store.name);
    return knownNames.has(store.name);
  });
  if (new Set(stores.map((store) => store.name)).size !== stores.length) throw new ReadFailure('the market had the same dispensary twice');
  if (stores.length * 4 < knownNames.size * 3) throw new ReadFailure(`the market had ${stores.length} of the ${knownNames.size} dispensaries`);
  const categories = rowsOf(answer, 'categories').map((row) => ({ name: wordsIn(row.category), percent: count(row.share_percent, 0, 100, 'a category share'), listings: count(row.listings, 0, 1_000_000, 'a category count') }));
  if (CATEGORIES.some((name) => !categories.some((row) => row.name === name))) throw new ReadFailure('the market was missing a category');
  const brands = rowsOf(answer, 'common_brands').map((row) => ({ brand: wordsIn(row.brand), stores: count(row.dispensaries, 1, 1000, 'a brand count') }));
  const prices = rowsOf(answer, 'flower_prices').flatMap((row) => {
    const weight = wordsIn(row.weight);
    const grams = weight === null ? null : /^([0-9.]+) ?g$/.exec(weight);
    if (grams === null) throw new ReadFailure('a flower weight could not be read');
    return (['lowest', 'highest'] as const).map((standing) => ({
      grams: Number(grams![1]),
      cents: Math.round((numberIn(row[`${standing}_price`], 0.01, 10_000) ?? Number.NaN) * 100),
      product: wordsIn(row[`${standing}_product`]) ?? 'Not named',
      soldAt: readName(row[`${standing}_store`]),
      standing,
    }));
  });
  if (prices.some((price) => Number.isNaN(price.cents)) || brands.some((row) => row.brand === null)) throw new ReadFailure('the market figures were missing a price or a brand');
  prices.sort((a, b) => a.grams - b.grams);
  const listings = count(answer.total_listings, 1, 10_000_000, 'the product total');
  const brandCount = count(answer.total_brands, 1, 100_000, 'the brand total');
  const asList = (rows: unknown[]): string => JSON.stringify(rows);
  await db.batch([
    db
      .prepare(
        `INSERT INTO stl_market (captured_on, listings, brands, common_brands, common_brand_dispensaries, dispensaries_read)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT (captured_on) DO UPDATE SET listings = excluded.listings, brands = excluded.brands, common_brands = excluded.common_brands, common_brand_dispensaries = excluded.common_brand_dispensaries,
           dispensaries_read = excluded.dispensaries_read`,
      )
      .bind(date, listings, brandCount, brands.length, Math.min(...brands.map((row) => row.stores)), received.length),
    db
      .prepare(
        `UPDATE stl_dispensaries SET listings = read.value ->> 'listings', promotion_percent = read.value ->> 'share', discount_low_percent = read.value ->> 'low',
           discount_high_percent = read.value ->> 'high', flower_strains = read.value ->> 'strains', captured_on = ?2, is_read = 1
         FROM json_each(?1) AS read WHERE stl_dispensaries.name = read.value ->> 'name'`,
      )
      .bind(asList(stores), date),
    db.prepare("UPDATE stl_categories SET percent = read.value ->> 'percent', listings = read.value ->> 'listings' FROM json_each(?1) AS read WHERE stl_categories.category = read.value ->> 'name'").bind(asList(categories)),
    db.prepare('DELETE FROM stl_common_brands'),
    db.prepare("INSERT INTO stl_common_brands (position, brand) SELECT key + 1, value ->> 'brand' FROM json_each(?1)").bind(asList(brands)),
    db.prepare('DELETE FROM stl_flower_prices'),
    db
      .prepare("INSERT INTO stl_flower_prices (position, weight, cents, product, sold_at, standing) SELECT key + 1, (value ->> 'grams') || ' g', value ->> 'cents', value ->> 'product', value ->> 'soldAt', value ->> 'standing' FROM json_each(?1)")
      .bind(asList(prices)),
    answersChanged(db),
  ]);
  if (date < today) throw new ReadFailure(`the newest market figures are dated ${date}`);
  if (unknown.size > 0) throw new ReadFailure(`saved, without ${[...unknown].join(', ')}, not yet on the site`);
  const there = new Set(stores.map((store) => store.name));
  const reasons = new Map((Array.isArray(answer.missing_dispensaries) ? (answer.missing_dispensaries as Row[]) : []).map((row) => [nameOf.get(wordsIn(row?.name) ?? '') ?? wordsIn(row?.name), wordsIn(row?.reason)]));
  const missing = known.filter((row) => !there.has(row.name)).map((row) => `${row.name}${reasons.get(row.name) == null ? '' : ` (${reasons.get(row.name)})`}`);
  if (missing.length > 0) throw new ReadFailure(`saved, without today's menu from ${missing.join(', ')}`);
}
