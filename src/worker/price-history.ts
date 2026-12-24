import { LIMITS, type HistoryPoint, type PriceHistory, type PriceHistorySearch, type SaleMoves, type TrackedListing } from '../shared/api';
import { json } from './http';
import { badRequest, notFound } from './input';
import { categoryOrder } from './menu-reads';
import { savedAnswer } from './saved-answers';
import { dollars, withTax } from './stores';

const MAX_KEY = 400;
const ROWS_JOINED = 200;
const WORD_LISTINGS = 40;
export const HOLD_DAYS = 7;
const LISTED = `tracked.store_id AS storeId, tracked.listing_key AS listingKey, tracked.category AS category, tracked.brand AS brand, tracked.product_name AS productName,
  tracked.form_weight AS formWeight, tracked.list_cents AS listCents, tracked.promo_cents AS promoCents, tracked.first_seen_on AS firstSeenOn, tracked.gone_on AS goneOn`;

interface ListedRow extends Omit<TrackedListing, 'listPrice' | 'promoPrice'> {
  listCents: number;
  promoCents: number | null;
}

interface StoreRow {
  id: number;
  name: string;
  isHiPointe: number;
  menuCapturedOn: string | null;
  adultUse: number;
  medical: number;
}

interface PointRow {
  storeId: number;
  listingKey: string;
  onDate: string;
  listCents: number;
  promoCents: number | null;
}

const sameProduct = (row: ListedRow): string => JSON.stringify([row.storeId, row.category, row.brand.toLowerCase(), row.productName, row.formWeight]);

export function joinRelisted(rows: ListedRow[]): ListedRow[][] {
  const lines: ListedRow[][] = [];
  const open = new Map<string, ListedRow[][]>();
  for (const row of [...rows].sort((a, b) => a.firstSeenOn.localeCompare(b.firstSeenOn))) {
    const known = open.get(sameProduct(row)) ?? [];
    const earlier = known.find((line) => line.at(-1)!.goneOn !== null && line.at(-1)!.goneOn! <= row.firstSeenOn);
    if (earlier !== undefined) {
      earlier.push(row);
      continue;
    }
    const line = [row];
    lines.push(line);
    open.set(sameProduct(row), [...known, line]);
  }
  return lines;
}

const nameKey = (row: ListedRow): string => JSON.stringify([row.brand, row.productName, row.formWeight]);
const listing = ({ listCents, promoCents, ...row }: ListedRow): TrackedListing => ({ ...row, listPrice: dollars(listCents), promoPrice: promoCents === null ? null : dollars(promoCents) });

async function search(db: D1Database, query: URLSearchParams, version: string): Promise<Response> {
  const store = Number(query.get('store') ?? '0');
  const category = query.get('category') ?? '';
  const words = (query.get('search') ?? '').trim();
  if (!Number.isInteger(store) || store < 1 || category.length > 40 || words.length > LIMITS.searchText) return badRequest();
  if (words === '') return savedAnswer(db, version, `/api/price-history?store=${store}&category=${category}`, (reader) => listings(reader, store, category, ''));
  return listings(db, store, category, words);
}

async function listings(db: D1Database, store: number, category: string, words: string): Promise<Response> {
  const pattern = `%${words.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
  const { results } = await db
    .prepare(
      `SELECT ${LISTED}, tracked.changes AS changes
       FROM tracked_products AS tracked
       WHERE tracked.store_id = ?1 AND (?2 = '' OR tracked.category = ?2) AND (tracked.brand || ' ' || tracked.product_name) LIKE ?3 ESCAPE '\\'
       ORDER BY tracked.changes DESC, tracked.gone_on IS NOT NULL, tracked.brand COLLATE NOCASE, tracked.product_name COLLATE NOCASE, tracked.form_weight`,
    )
    .bind(store, category, pattern)
    .all<ListedRow>();
  const onMenu = new Set(results.filter((row) => row.goneOn === null).map(nameKey));
  const found = results.filter((row) => row.goneOn === null || !onMenu.has(nameKey(row)));
  const answer: PriceHistorySearch = { total: found.length, listings: found.slice(0, LIMITS.historyResults).map(listing) };
  return json(answer);
}

async function one(db: D1Database, query: URLSearchParams): Promise<Response> {
  const store = Number(query.get('store') ?? '0');
  const key = query.get('product') ?? '';
  if (!Number.isInteger(store) || store < 1 || key === '' || key.length > MAX_KEY) return badRequest();
  const [found, stores] = await db.batch([
    db.prepare(`SELECT ${LISTED}, 0 AS changes FROM tracked_products AS tracked WHERE tracked.store_id = ?1 AND tracked.listing_key = ?2`).bind(store, key),
    db.prepare('SELECT id, name, is_hi_pointe AS isHiPointe, menu_captured_on AS menuCapturedOn, adult_use_tax_rate AS adultUse, medical_tax_rate AS medical FROM stores ORDER BY miles_from_hi_pointe, id'),
  ]);
  const chosen = found!.results[0] as ListedRow | undefined;
  if (chosen === undefined) return notFound();
  const compared = chosen.brand.trim() !== '' && !chosen.formWeight.startsWith('Form not stated');
  const { results: others } = await db
    .prepare(
      `WITH same AS (
         SELECT listed.store_id AS store_id, listed.listing_key AS listing_key
         FROM stores CROSS JOIN products AS listed ON listed.store_id = stores.id AND listed.category_order = ?7
         WHERE listed.brand = ?2 COLLATE NOCASE AND listed.category = ?3 AND listed.form_weight = ?4 AND (CASE WHEN listed.store_id = ?1 THEN listed.product_name = ?5 ELSE ?6 END)
         UNION
         SELECT store_id, listing_key FROM tracked_products
         WHERE gone_on IS NOT NULL AND form_weight = ?4 AND category = ?3 AND brand = ?2 COLLATE NOCASE AND (CASE WHEN store_id = ?1 THEN product_name = ?5 ELSE ?6 END)
       )
       SELECT ${LISTED}, 0 AS changes FROM same CROSS JOIN tracked_products AS tracked ON tracked.store_id = same.store_id AND tracked.listing_key = same.listing_key
       ORDER BY tracked.store_id, tracked.first_seen_on LIMIT ${ROWS_JOINED}`,
    )
    .bind(store, chosen.brand, chosen.category, chosen.formWeight, chosen.productName, compared ? 1 : 0, categoryOrder(chosen.category))
    .all<ListedRow>();
  const joined = joinRelisted(others);
  const mine = joined.find((line) => line.some((row) => row.storeId === store && row.listingKey === key)) ?? [chosen];
  const beside = joined
    .filter((line) => line[0]!.storeId !== store)
    .sort((x, y) => Number(x.at(-1)!.goneOn !== null) - Number(y.at(-1)!.goneOn !== null) || x.at(-1)!.listCents - y.at(-1)!.listCents)
    .slice(0, LIMITS.historyBeside);
  const lineRows = [mine, ...beside];
  const { results: points } = await db
    .prepare(
      `SELECT store_id AS storeId, listing_key AS listingKey, on_date AS onDate, list_cents AS listCents, promo_cents AS promoCents FROM price_changes
       WHERE (store_id, listing_key) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?1)) ORDER BY on_date`,
    )
    .bind(JSON.stringify(lineRows.flat().map((row) => [row.storeId, row.listingKey])))
    .all<PointRow>();
  const byStore = new Map((stores!.results as unknown as StoreRow[]).map((row) => [row.id, row]));
  const priced = (cents: number, shop: StoreRow): HistoryPoint['list'] => ({ price: dollars(cents), outTheDoorAdultUse: withTax(cents, shop.adultUse), outTheDoorMedical: withTax(cents, shop.medical) });
  const lines = lineRows.map((parts) => {
    const row = parts.at(-1)!;
    const keys = new Set(parts.map((part) => part.listingKey));
    const shop = byStore.get(row.storeId)!;
    return {
      ...listing({ ...row, firstSeenOn: parts[0]!.firstSeenOn }),
      store: shop.name,
      isHiPointe: shop.isHiPointe === 1,
      seenThrough: row.goneOn ?? shop.menuCapturedOn ?? row.firstSeenOn,
      points: points
        .filter((point) => point.storeId === row.storeId && keys.has(point.listingKey))
        .map((point): HistoryPoint => ({ onDate: point.onDate, list: priced(point.listCents, shop), promo: point.promoCents === null ? null : priced(point.promoCents, shop) })),
    };
  });
  const answer: PriceHistory = { chosen: lines[0]!, beside: lines.slice(1) };
  return json(answer);
}

export async function readSaleMoves(db: D1Database): Promise<Response> {
  const { results } = await db
    .prepare(
      `WITH began AS MATERIALIZED (
         SELECT id, menu_captured_on AS until, MAX(DATE(menu_captured_on, ?1), (SELECT MIN(on_date) FROM price_changes INDEXED BY price_changes_store_date WHERE store_id = stores.id)) AS since FROM stores WHERE menu_captured_on IS NOT NULL
       )
       SELECT id AS storeId, CAST(JULIANDAY(until) - JULIANDAY(since) AS INTEGER) AS days,
         (SELECT COUNT(DISTINCT changed.listing_key) FROM price_changes AS changed INDEXED BY price_changes_store_date CROSS JOIN tracked_products AS tracked ON tracked.store_id = changed.store_id AND tracked.listing_key = changed.listing_key
          WHERE changed.store_id = began.id AND changed.on_date > began.since AND tracked.gone_on IS NULL AND tracked.promo_cents IS NOT NULL) AS moved
       FROM began WHERE since IS NOT NULL ORDER BY id`,
    )
    .bind(`-${HOLD_DAYS} days`)
    .all<SaleMoves>();
  return json(results);
}

export async function historyForWords(db: D1Database, words: string[]): Promise<string> {
  if (words.length === 0) return '[]';
  const score = words.map((_, index) => `(tracked.brand || ' ' || tracked.product_name LIKE ?${index + 1} ESCAPE '\\')`).join(' + ');
  const { results } = await db
    .prepare(
      `SELECT stores.name AS store, tracked.category AS category, tracked.brand AS brand, tracked.product_name AS product, tracked.form_weight AS formAndWeight, tracked.gone_on AS leftTheMenuOn,
         (SELECT json_group_array(json_object('from', on_date, 'listPrice', list_cents / 100.0, 'promotionalPrice', promo_cents / 100.0)) FROM price_changes
          WHERE price_changes.store_id = tracked.store_id AND price_changes.listing_key = tracked.listing_key) AS prices
       FROM tracked_products AS tracked JOIN stores ON stores.id = tracked.store_id
       WHERE ${score} > 0 ORDER BY ${score} DESC, stores.miles_from_hi_pointe, tracked.list_cents LIMIT ${WORD_LISTINGS}`,
    )
    .bind(...words.map((word) => `%${word.replace(/[\\%_]/g, (character) => `\\${character}`)}%`))
    .all<Record<string, unknown> & { prices: string }>();
  return JSON.stringify(results.map((row) => ({ ...row, prices: JSON.parse(row.prices) as unknown })));
}

export async function priceHistoryRoute(db: D1Database, path: string, query: URLSearchParams, version: string): Promise<Response> {
  if (path === '/api/price-history') return search(db, query, version);
  if (path === '/api/price-history/product') return one(db, query);
  if (path === '/api/price-history/sales') return savedAnswer(db, version, path, readSaleMoves);
  return notFound();
}
