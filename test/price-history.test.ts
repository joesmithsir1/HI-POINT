import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { HistoryLine, PriceHistory, PriceHistorySearch, SaleMoves, StoreSummary } from '../src/shared/api';
import { readMenu } from '../src/worker/menu-reads';
import { historyForWords, HOLD_DAYS, readSaleMoves } from '../src/worker/price-history';
import { changesOf, finding, holdAnswer, listMoves, listPath, plotFor, priceOn, promoSpans, saleHolds, type SaleHold } from '../web/app/price-history';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { FEED, serving, type FeedProduct } from './support/menus';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let db: D1Database;
let site: TestSite;
let token: string;
const ids = new Map<string, number>();

const flower = (id: string, name: string, price: number, sale: number | null = null, change: FeedProduct = {}): FeedProduct => ({
  listing_id: id, category: 'Flower', form: 'Whole flower', form_weight: 'Whole flower, 3.5 g', weight_or_size: '3.5 g', extract_tier: '', flower_grade: 'Whole flower', infused: null, oil_type: null,
  brand: 'Test Brand', product_name: name, strain: name, strain_type: 'Hybrid', thc: 25, thc_unit: '%', single: true, pack_count: null, list_price: price, sale_price: sale, on_promotion_flag: sale !== null, ...change,
});
const steady = Array.from({ length: 8 }, (_, index) => flower(`steady-${index}`, `Steady ${index}`, 30, null, { brand: 'Other Brand' }));
const load = (key: string, date: string, products: FeedProduct[]): Promise<void> =>
  readMenu(db, serving({ [`menu?store_id=${key}`]: { store_id: key, menu_date: date, product_count: products.length + steady.length, products: [...products, ...steady] } }).fetch, FEED, key, date);
const get = async <T>(path: string): Promise<T> => {
  const response = await site.signedIn(token, path);
  expect(response.status, path).toBe(200);
  return response.json();
};
const search = (store: string, more = ''): Promise<PriceHistorySearch> => get(`/api/price-history?store=${ids.get(store)}${more}`);
async function history(store: string, name: string): Promise<PriceHistory> {
  const { listings } = await search(store, `&search=${encodeURIComponent(name)}`);
  const row = listings.find((each) => each.productName === name)!;
  return get(`/api/price-history/product?store=${row.storeId}&product=${encodeURIComponent(row.listingKey)}`);
}

beforeAll(async () => {
  database = await openLocalDatabase();
  db = database.db;
  await clearTables(db);
  site = createSite(db);
  await addAccount(db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  for (const row of (await db.prepare('SELECT id, feed_key AS name FROM stores').all<{ id: number; name: string }>()).results) ids.set(row.name, row.id);
  for (const table of ['lower_priced_products', 'head_to_head_categories', 'products']) await db.prepare(`DELETE FROM ${table}`).run();
  await load('hi-pointe', '2026-12-22', [flower('a', 'Cut twice', 40), flower('b', 'Never moved', 25), flower('c', 'Relisted', 50), flower('d', 'Leaves', 60)]);
  await load('hi-pointe', '2026-12-23', [flower('a', 'Cut twice', 36), flower('b', 'Never moved', 25, 20), flower('c2', 'Relisted', 45), flower('d', 'Leaves', 60)]);
  await load('hi-pointe', '2026-12-27', [flower('a', 'Cut twice', 30), flower('b', 'Never moved', 25), flower('c2', 'Relisted', 45)]);
  await load('codes-hampton', '2026-12-22', [flower('x', 'Their flower', 38), flower('y', 'Another size', 70, null, { form_weight: 'Whole flower, 7 g', weight_or_size: '7 g' })]);
  await load('codes-hampton', '2026-12-26', [flower('x', 'Their flower', 34), flower('y', 'Another size', 70, null, { form_weight: 'Whole flower, 7 g', weight_or_size: '7 g' })]);
}, 60_000);

afterAll(() => database.close());

describe('price history', () => {
  it('requires signing in and refuses a request it cannot read', async () => {
    expect((await site.request('/api/price-history?store=1')).status).toBe(401);
    for (const path of ['/api/price-history', '/api/price-history?store=x', '/api/price-history/product?store=1', `/api/price-history?store=1&search=${'a'.repeat(200)}`]) expect((await site.signedIn(token, path)).status, path).toBe(400);
    expect((await site.signedIn(token, '/api/price-history/product?store=1&product=none')).status).toBe(404);
    expect((await site.signedIn(token, '/api/price-history/else')).status).toBe(404);
  });

  it('lists a store’s products with the most changed first, and a relisted product once', async () => {
    const all = await search('hi-pointe', '&search=test%20brand');
    expect(all.listings.map((row) => [row.productName, row.changes, row.listPrice, row.goneOn])).toEqual([
      ['Cut twice', 2, 30, null],
      ['Never moved', 2, 25, null],
      ['Relisted', 0, 45, null],
      ['Leaves', 0, 60, '2026-12-27'],
    ]);
    expect(all.total).toBe(4);
    expect((await search('hi-pointe', '&category=Vape')).total).toBe(0);
    expect((await search('hi-pointe', '&search=%25')).total).toBe(0);
  });

  it('gives every list price by date, before tax and out the door, with promotional prices apart', async () => {
    const { chosen } = await history('hi-pointe', 'Cut twice');
    expect(chosen.points.map((point) => [point.onDate, point.list.price, point.promo])).toEqual([
      ['2026-12-22', 40, null],
      ['2026-12-23', 36, null],
      ['2026-12-27', 30, null],
    ]);
    const store = (await db.prepare('SELECT adult_use_tax_rate AS adult, medical_tax_rate AS medical FROM stores WHERE is_hi_pointe = 1').first<{ adult: number; medical: number }>())!;
    expect(chosen.points[0]!.list).toEqual({ price: 40, outTheDoorAdultUse: Math.round(4000 * (1 + store.adult)) / 100, outTheDoorMedical: Math.round(4000 * (1 + store.medical)) / 100 });
    expect([chosen.isHiPointe, chosen.seenThrough]).toEqual([true, '2026-12-27']);
    expect(finding(chosen, 'price')).toBe('The list price is $10.00 lower than on December 22, 2026. It changed 2 times, from $40.00 to $30.00.');

    const sale = (await history('hi-pointe', 'Never moved')).chosen;
    expect(sale.points.map((point) => [point.onDate, point.list.price, point.promo?.price ?? null])).toEqual([
      ['2026-12-22', 25, null],
      ['2026-12-23', 25, 20],
      ['2026-12-27', 25, null],
    ]);
    expect(listMoves(sale)).toBe(0);
    expect(finding(sale, 'price')).toBe('The list price has been $25.00 since December 22, 2026.');
    expect(changesOf(sale, 'price').map((change) => [change.before, change.now, change.promo])).toEqual([[null, 25, null], [25, 25, 20], [25, 25, null]]);
  });

  it('joins a product that was relisted under a new listing, and says when one left the menu', async () => {
    const relisted = (await history('hi-pointe', 'Relisted')).chosen;
    expect(relisted.points.map((point) => [point.onDate, point.list.price])).toEqual([['2026-12-22', 50], ['2026-12-23', 45]]);
    expect(finding(relisted, 'price')).toContain('$5.00 lower than on December 22, 2026. It changed once');
    const gone = (await history('hi-pointe', 'Leaves')).chosen;
    expect([gone.seenThrough, finding(gone, 'price')]).toEqual(['2026-12-27', 'The list price has been $60.00 since December 22, 2026. It left the menu on December 27, 2026.']);
  });

  it('puts beside it only the same brand, form and weight at other stores', async () => {
    const { beside } = await history('hi-pointe', 'Cut twice');
    expect(beside.map((line) => [line.store, line.productName, line.points.map((point) => point.list.price)])).toEqual([['CODES (Hampton Avenue)', 'Their flower', [38, 34]]]);
    expect((await history('codes-hampton', 'Another size')).beside).toEqual([]);
  });

  it('answers the assistant by brand or product', async () => {
    const found = JSON.parse(await historyForWords(db, ['cut twice'])) as Array<{ product: string; prices: Array<{ from: string; listPrice: number }> }>;
    expect(found.map((row) => row.product)).toEqual(['Cut twice']);
    expect(found[0]!.prices.map((price) => price.listPrice)).toEqual([40, 36, 30]);
    expect(await historyForWords(db, [])).toBe('[]');
  });
});

describe('the price chart', () => {
  it('holds each price until the day it changed, on one scale for every store', async () => {
    const { chosen, beside } = await history('hi-pointe', 'Cut twice');
    const plot = plotFor([chosen, ...beside], 'price', 600, 200, { top: 10, right: 10, bottom: 20, left: 50 });
    expect(plot.x('2026-12-22')).toBe(50);
    expect(plot.x('2026-12-27')).toBe(590);
    expect(plot.y(40)).toBeLessThan(plot.y(30));
    expect(plot.ticks[0]!.value).toBeLessThanOrEqual(30);
    expect(plot.ticks.at(-1)!.value).toBeGreaterThanOrEqual(40);
    expect(listPath(chosen, 'price', plot)).toBe(`M50.0 ${plot.y(40).toFixed(1)} H158.0 V${plot.y(36).toFixed(1)} H590.0 V${plot.y(30).toFixed(1)} H590.0`);
    expect([priceOn(chosen, '2026-12-25')!.list.price, priceOn(chosen, '2026-12-21'), priceOn(chosen, '2026-12-28')]).toEqual([36, null, null]);
    const sale = (await history('hi-pointe', 'Never moved')).chosen;
    expect(promoSpans(sale, 'price', plot)).toEqual([{ from: plot.x('2026-12-23'), to: plot.x('2026-12-27'), y: plot.y(20) }]);
  });

  it('draws a product seen on one day only', () => {
    const price = { price: 12, outTheDoorAdultUse: 14, outTheDoorMedical: 13 };
    const line = { points: [{ onDate: '2026-12-22', list: price, promo: null }], seenThrough: '2026-12-22', goneOn: null } as unknown as HistoryLine;
    const plot = plotFor([line], 'price', 300, 100, { top: 5, right: 5, bottom: 15, left: 40 });
    expect(listPath(line, 'price', plot)).not.toMatch(/NaN|Infinity/);
    expect(new Set(plot.dates.map((mark) => mark.iso)).size).toBe(plot.dates.length);
  });
});

describe('sale prices that hold', () => {
  const holds = async (store: string): Promise<SaleHold | undefined> => saleHolds(await get<StoreSummary[]>('/api/stores'), await (await readSaleMoves(db)).json()).find((row) => row.storeId === ids.get(store));
  const menu = (raised = false, newest = 15): FeedProduct[] => [flower('s1', 'Held', 40, 30), flower('s2', 'Cut again', 40, newest), flower('s3', 'List moved', raised ? 44 : 40, 30), flower('s4', 'No sale', 40)];

  it('counts a sale price as held only when neither price has moved since the first day compared', async () => {
    await load('good-day-farm-cwe', '2027-01-01', menu(false, 20));
    expect(await holds('good-day-farm-cwe')).toBeUndefined();
    await load('good-day-farm-cwe', '2027-01-04', menu(true));
    expect(await holds('good-day-farm-cwe')).toMatchObject({ days: 3, onSale: 3, held: 1 });
    await load('good-day-farm-cwe', '2027-01-05', [...menu(true), flower('s5', 'Started', 40, 10)]);
    expect(await holds('good-day-farm-cwe')).toMatchObject({ days: 4, onSale: 4, held: 1 });
  });

  it('looks back no more than a week, so an older change no longer counts', async () => {
    await load('good-day-farm-cwe', '2027-01-13', [...menu(true), flower('s5', 'Started', 40, 10)]);
    expect(await holds('good-day-farm-cwe')).toMatchObject({ days: HOLD_DAYS, onSale: 4, held: 4 });
    expect(await get<SaleMoves[]>('/api/price-history/sales')).toEqual(await (await readSaleMoves(db)).json());
  });

  it('is said for the competitors with the same number of days, never Hi-Pointe', () => {
    const row = (storeId: number, days: number, onSale: number, held: number): SaleHold => ({ storeId, isHiPointe: storeId === 1, days, onSale, held });
    expect(holdAnswer([row(1, 7, 90, 90), row(2, 7, 1000, 800), row(3, 7, 200, 100), row(4, 2, 50, 50)])).toEqual({ text: '900 of 1,200 competitor sale prices have not changed in 7 days.', proof: 'Plan against a sale price that holds as that store’s regular price. The other 300 started or changed in that time.' });
    expect(holdAnswer([row(2, 1, 5, 5)])).toEqual({ text: '5 of 5 competitor sale prices have not changed in 1 day.', proof: 'Plan against a sale price that holds as that store’s regular price.' });
    expect(holdAnswer([row(1, 7, 90, 90)]).text).toBe('Find what a product has cost');
  });
});
