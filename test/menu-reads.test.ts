import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { menuAddress, readLine } from '../scripts/live-settings';
import { ROOT } from '../scripts/tools';
import { storeViews } from '../web/app/sections';
import { standingFindings } from '../web/app/standing';
import type { CustomerGroups, DealsReport, EdibleValue, HeadToHead, PromotionPage, SiteStatus, StLouisMarket, StoreSummary } from '../src/shared/api';
import { readHeadToHead } from '../src/worker/competitors';
import { readCustomerGroups } from '../src/worker/customer-groups';
import { dueJob, EVENT_JOBS, JOBS, RETRY_SECONDS, runJob, STATE_JOBS } from '../src/worker/daily-reads';
import { listDeals } from '../src/worker/deals';
import { readEdibleValue } from '../src/worker/edible-value';
import { EDIBLE_DOUBTS, EDIBLE_MATCHES, EDIBLE_THC } from '../src/worker/edible-match';
import { readMarket, readMenu, readStores, taxStatements } from '../src/worker/menu-reads';
import { named, READER_NAME, runScheduled } from '../src/worker/scheduled';
import { readStLouisMarket } from '../src/worker/st-louis';
import { readStatus } from '../src/worker/status';
import { listStores, storeRoute } from '../src/worker/stores';
import { openLocalDatabase, type LocalDatabase } from './support/local-database';
import { FEED, menuFrom, serving, type FeedMenu } from './support/menus';

const at = (time: string): number => Date.parse(time) / 1000;
const TWO_TEN = at('2026-12-22T20:10:00Z');
const TODAY = '2026-12-22';
const LOADED = ['hi-pointe', 'codes-hampton', 'kind-goods-hampton', 'good-day-farm-clayton', 'key-richmond-heights', 'good-day-farm-cwe'];
const ADDED = ['root-66-dogtown', 'swade-delmar'];
const KEYS = [...LOADED.slice(0, 2), ...ADDED, ...LOADED.slice(2)];

let database: LocalDatabase;
let db: D1Database;
const menus = new Map<string, FeedMenu>();

beforeAll(async () => {
  database = await openLocalDatabase();
  db = database.db;
  for (const key of LOADED) menus.set(key, await menuFrom(db, key, TODAY));
  for (const [place, key] of ADDED.entries()) {
    const products = LOADED.flatMap((from) => menus.get(from)!.products.filter((_, index) => index % 10 === place).map((product) => ({ ...product, listing_id: `${from}-${product.listing_id as string}` })));
    menus.set(key, { store_id: key, menu_date: TODAY, product_count: products.length, products });
  }
});

afterAll(async () => {
  await database.close();
});

const stores = async (): Promise<StoreSummary[]> => (await listStores(db)).json();
const headToHead = async (): Promise<HeadToHead[]> => (await readHeadToHead(db)).json();
const deals = async (): Promise<DealsReport> => (await listDeals(db)).json();
const market = async (): Promise<StLouisMarket> => (await readStLouisMarket(db)).json();
const rows = async <T>(sql: string): Promise<T[]> => (await db.prepare(sql).all<T>()).results;
const read = (key: string, menu: unknown, today = TODAY): Promise<void> => readMenu(db, serving({ [`menu?store_id=${key}`]: menu }).fetch, FEED, key, today);
const copy = (key: string): FeedMenu => structuredClone(menus.get(key)!);
const saved = (key: string) => rows(`SELECT product_name, list_cents, promo_cents, captured_on FROM products WHERE store_id = (SELECT id FROM stores WHERE feed_key = '${key}') ORDER BY id LIMIT 40`);

describe('the comparisons loaded today', () => {
  it('do not claim a count of other sale prices that December 19 never recorded', async () => {
    expect((await stores()).filter((store) => store.menuCapturedOn !== null).map((store) => store.productsOnOtherSale)).toEqual(LOADED.map(() => null));
    const report = await deals();
    expect([report.hiPointe!.productsOnOtherSale, ...report.stores.map((store) => store.productsOnOtherSale)]).toEqual(LOADED.map(() => null));
  });

  it('never set a liquid diamond vape against another oil, or a half gram against a full one', async () => {
    const lower = await rows<{ brand: string; label: string }>("SELECT brand, form_weight AS label FROM lower_priced_products WHERE category = 'Vape'");
    expect(lower.map((row) => row.brand)).not.toContain('Rove');
    expect(lower.map((row) => row.brand)).not.toContain('Timeless');
    expect(lower.filter((row) => row.label.includes('Liquid diamond'))).toEqual([{ brand: 'Proper Cannabis', label: 'Cartridges, Liquid diamond, 0.5 g' }]);
    expect(await rows("SELECT product_name AS name FROM products WHERE weight_agrees = 0 ORDER BY 1")).toHaveLength(4);
  });

  it('count prices within $1 as the same, as the pages say', async () => {
    expect(await rows('SELECT id FROM lower_priced_products WHERE hi_pointe_list_cents - competitor_list_cents <= 100')).toEqual([]);
    for (const match of await headToHead()) {
      expect([match.name, match.lowerPriced.length]).toEqual([match.name, match.competitorLower]);
      expect(match.hiPointeLower + match.samePrice + match.competitorLower).toBe(match.sharedProducts);
    }
  });
});

describe('a menu that is not right', () => {
  const spoiled: Array<[string, string, (menu: FeedMenu) => unknown]> = [
    ['a count that does not match', 'said 5', (menu) => ({ ...menu, product_count: 5 })],
    ['another store', 'different store', (menu) => ({ ...menu, store_id: 'codes-hampton' })],
    ['a date still to come', 'date could not be read', (menu) => ({ ...menu, menu_date: '2026-12-23' })],
    ['an older date', 'before the one already here', (menu) => ({ ...menu, menu_date: '2026-12-18' })],
    ['no products', 'empty', (menu) => ({ ...menu, product_count: 0, products: [] })],
    ['a repeated id', 'repeated or missing id', (menu) => ({ ...menu, products: menu.products.map((product, index) => (index === 1 ? { ...product, listing_id: menu.products[0]!.listing_id } : product)) })],
    ['half the products gone', 'less than half', (menu) => ({ ...menu, products: menu.products.slice(0, 300), product_count: 300 })],
    ['words that are not data', 'malformed', () => '<html>Sign in</html>'],
  ];
  const wrong: Array<[string, string, Record<string, unknown>, (product: Record<string, unknown>) => boolean]> = [
    ['category', 'an unknown category', { category: 'Topical' }, () => true],
    ['form and weight', 'no form and weight', { form_weight: '' }, (product) => product.category === 'Flower'],
    ['missing list price', 'no list price', { list_price: null }, () => true],
    ['list price in words', 'no list price', { list_price: '35' }, () => true],
    ['sale price equal to list', 'a sale price that is not below', { list_price: 20, sale_price: 20 }, () => true],
    ['extract tier', 'an unknown extract tier', { extract_tier: 'Live' }, (product) => product.category === 'Vape'],
    ['oil type', 'an unknown oil type', { oil_type: 'wax' }, (product) => product.category === 'Vape'],
    ['flower grade', 'an unknown flower grade', { flower_grade: 'Flower' }, (product) => product.category === 'Flower'],
    ['infused', 'no infused value', { infused: null }, (product) => product.category === 'Pre-Rolls'],
    ['single', 'no single value', { single: 'single' }, () => true],
    ['name', 'no name', { product_name: ' ' }, () => true],
  ];
  for (const [title, problem, change, which] of wrong) {
    spoiled.push([
      `a wrong ${title}`,
      `1 products had ${problem}`,
      (menu) => {
        const index = menu.products.findIndex(which);
        return { ...menu, products: menu.products.map((product, place) => (place === index ? { ...product, ...change } : product)) };
      },
    ]);
  }

  it.each(spoiled)('is refused for %s, and the last good menu stays', async (_title, problem, spoil) => {
    const before = await saved('hi-pointe');
    await expect(read('hi-pointe', spoil(copy('hi-pointe')))).rejects.toThrow(problem);
    expect(await saved('hi-pointe')).toEqual(before);
    expect(await rows('SELECT store_id FROM menu_incoming')).toEqual([]);
  });

  it('is refused when the answer is not 200, too long, or never comes', async () => {
    const asking = (answer: () => Response) => readMenu(db, serving({ 'menu?store_id=hi-pointe': answer }).fetch, FEED, 'hi-pointe', TODAY);
    await expect(asking(() => new Response('', { status: 401 }))).rejects.toThrow('answered 401');
    await expect(asking(() => new Response('x'.repeat(1_900_001)))).rejects.toThrow('too long');
    await expect(
      asking(() => {
        throw new Error('down');
      }),
    ).rejects.toThrow('no answer');
  });
});

describe('the day the menus are turned on', () => {
  it('asks for nothing without the setting, and nothing before 2 PM Central', async () => {
    for (const job of [...JOBS, ...EVENT_JOBS, ...STATE_JOBS]) await db.prepare('INSERT INTO scheduled_reads (job, last_ok_on, last_ok_at, last_tried_at) VALUES (?1, ?2, ?3, ?3)').bind(job.name, TODAY, TWO_TEN - 9 * 3600).run();
    expect(await dueJob(db, TWO_TEN)).toBeNull();
    expect(await dueJob(db, at('2026-12-22T19:50:00Z'), FEED)).toBeNull();
    expect((await dueJob(db, TWO_TEN, FEED))?.name).toBe('menu-hi-pointe');
  });

  it('reads one store per run, Hi-Pointe first and then nearest first, and leaves every third run to the news', async () => {
    const feed = serving(Object.fromEntries(KEYS.map((key) => [`menu?store_id=${key}`, menus.get(key)])));
    const order: string[] = [];
    for (let run = 0; run < 15; run += 1) order.push(await runScheduled(db, TWO_TEN + run * 600, feed.fetch, FEED));
    expect(order.filter((_, run) => (run + 1) % 3 === 0)).toEqual(['news', 'news', 'news', 'news', 'news']);
    expect(order.filter((name) => name !== 'news')).toEqual([...KEYS.map((key) => `menu-${key}`), 'menu-stores', 'menu-market']);
    const asked = feed.asked.filter((request) => request.url.startsWith(FEED.address));
    expect(asked[0]).toEqual({ url: 'https://menus.example/api/v1/hub/stl/menu?store_id=hi-pointe', authorization: 'Bearer test-key' });
    expect(await rows("SELECT job, last_error AS error FROM scheduled_reads WHERE job LIKE 'menu-%' AND last_error <> '' ORDER BY job")).toEqual([
      { job: 'menu-market', error: 'answered 404' },
      { job: 'menu-stores', error: 'answered 404' },
    ]);
    expect((await stores()).map((store) => store.menuCapturedOn)).toEqual(KEYS.map(() => TODAY));
  });

  it('gives the same menus, prices and shared products as the ones loaded by hand', async () => {
    const fresh = await openLocalDatabase();
    const compare = async (sql: string): Promise<void> => {
      const older = sql.replace(' WHERE ', ' WHERE store_id < 7 AND ').replace('FROM promotions ORDER', 'FROM promotions WHERE store_id < 7 ORDER');
      expect((await db.prepare(older).all()).results).toEqual((await fresh.db.prepare(older).all()).results);
    };
    await compare(`SELECT store_id, category, form, weight_or_size, extract_tier, flower_grade, brand, product_name, thc, is_single, pack_count, list_cents, promo_cents,
      on_promotion FROM products WHERE product_name NOT LIKE '%Vlasic%' ORDER BY store_id, product_name, weight_or_size, list_cents, promo_cents, brand LIMIT 4000`);
    await compare("SELECT store_id, category, form_weight, is_promotional, price_cents, product_count FROM price_points WHERE category IN ('Flower', 'Vape') ORDER BY 1, 2, 3, 4, 5");
    await compare("SELECT store_id, category, shared_products, hi_pointe_lower, same_price, competitor_lower FROM head_to_head_categories WHERE category IN ('Flower', 'Vape') ORDER BY 1, 2");
    await compare("SELECT store_id, brand, form_weight, hi_pointe_list_cents, competitor_list_cents FROM lower_priced_products WHERE category IN ('Flower', 'Vape') ORDER BY 1, 2, 3, 4");
    await compare('SELECT store_id, product_name, list_cents, promo_cents FROM promotions ORDER BY 1, 2, 3, 4');
    const taxed = (await fresh.db.prepare("SELECT product_name AS name, list_out_the_door_medical_cents AS cents FROM products WHERE product_name LIKE 'Vibe - King Louis XIII - Deli%' AND list_cents = 50000").first<{ name: string; cents: number }>())!;
    const [now] = await rows<{ cents: number; off: number }>(
      `SELECT list_out_the_door_medical_cents AS cents, (SELECT COUNT(*) FROM products JOIN stores ON stores.id = store_id
         WHERE ABS(list_out_the_door_medical_cents - list_cents * (1 + medical_tax_rate)) > 0.51 OR ABS(list_out_the_door_adult_use_cents - list_cents * (1 + adult_use_tax_rate)) > 0.51) AS off
       FROM products WHERE product_name = '${taxed.name}' AND list_cents = 50000`,
    );
    expect([taxed.cents, now!.cents, now!.off]).toEqual([56839, 56840, 0]);
    await fresh.close();
  });

  it('starts the price history with every product once', async () => {
    const [counts] = await rows<{ products: number; tracked: number; changes: number }>(
      'SELECT (SELECT COUNT(*) FROM products) AS products, (SELECT COUNT(*) FROM tracked_products) AS tracked, (SELECT COUNT(*) FROM price_changes) AS changes',
    );
    expect([counts!.tracked, counts!.changes]).toEqual([counts!.products, counts!.products]);
  });
});

describe('the days after', () => {
  const NEXT = '2026-12-23';

  it('keeps only what changed, marks what is gone, and brings back what returns', async () => {
    const menu = copy('codes-hampton');
    menu.menu_date = NEXT;
    const [raised, lowered, removed] = menu.products as [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>];
    raised.list_price = 41;
    lowered.sale_price = 9.5;
    menu.products.splice(2, 1);
    menu.product_count = menu.products.length;
    await read('codes-hampton', menu, NEXT);
    const changes = await rows(`SELECT listing_key AS listing, list_cents AS list, promo_cents AS promo FROM price_changes WHERE on_date = '${NEXT}' ORDER BY listing_key`);
    expect(changes).toEqual([
      { listing: raised.listing_id, list: 4100, promo: null },
      { listing: lowered.listing_id, list: Math.round((lowered.list_price as number) * 100), promo: 950 },
    ]);
    expect(await rows('SELECT listing_key AS listing, gone_on AS gone FROM tracked_products WHERE gone_on IS NOT NULL')).toEqual([{ listing: removed.listing_id, gone: NEXT }]);
    const back = copy('codes-hampton');
    back.menu_date = '2026-12-24';
    await read('codes-hampton', back, '2026-12-24');
    expect(await rows('SELECT listing_key FROM tracked_products WHERE gone_on IS NOT NULL')).toEqual([]);
    expect(await rows("SELECT listing_key FROM price_changes WHERE on_date = '2026-12-24'")).toHaveLength(3);
  });

  it("dates a comparison by the older of the two menus, and shows each store's own date", async () => {
    expect((await headToHead()).find((match) => match.name.startsWith('CODES'))!.capturedOn).toBe(TODAY);
    const report = await deals();
    expect(report.stores.find((store) => store.store.startsWith('CODES'))!.menuAsOf).toBe('2026-12-24');
    expect([report.hiPointe!.menuAsOf, report.capturedOn]).toEqual([TODAY, TODAY]);
  });

  it('counts a sale price that is not marked as a promotion on its own', async () => {
    const before = (await stores())[0]!;
    const carried = (await deals()).carriedTotal;
    const menu = copy('hi-pointe');
    const plain = menu.products.filter((product) => product.category === 'Flower' && product.sale_price === null).slice(0, 12);
    for (const product of plain) Object.assign(product, { sale_price: (product.list_price as number) / 2, on_promotion_flag: false });
    await read('hi-pointe', menu);
    const after = (await stores())[0]!;
    expect([before.productsOnOtherSale, after.productsOnPromotion, after.productsOnOtherSale]).toEqual([0, before.productsOnPromotion, 12]);
    const page = (await (await storeRoute(db, `/api/stores/${after.id}/promotions`, new URLSearchParams({ category: 'Flower' }))).json()) as PromotionPage;
    expect(page.promotions.filter((row) => !row.onPromotion)).toHaveLength(12);
    const report = await deals();
    expect([report.hiPointe!.productsOnPromotion, report.hiPointe!.productsOnOtherSale, report.carriedTotal]).toEqual([before.productsOnPromotion, 12, carried]);
    for (const store of report.stores) expect(store.noSaleAtHiPointe + store.lowerThanHiPointeSale, store.store).toBeLessThanOrEqual(store.alsoAtHiPointe);
  });

  it("leaves a competitor's unmarked sale price out of the promotions", async () => {
    const codes = async () => (await deals()).stores.find((store) => store.store.startsWith('CODES'))!;
    const before = await codes();
    const menu = copy('codes-hampton');
    menu.menu_date = '2026-12-24';
    Object.assign(menu.products.find((product) => product.category === 'Flower' && product.sale_price === null)!, { list_price: 100, sale_price: 1, on_promotion_flag: false });
    await read('codes-hampton', menu, '2026-12-24');
    const after = await codes();
    expect([after.deepestPercentOff, after.productsOnPromotion, after.productsOnOtherSale]).toEqual([before.deepestPercentOff, before.productsOnPromotion, 1]);
    expect((await deals()).largest.map((deal) => deal.percentOff)).not.toContain(99);
  });

  it('never compares an infused pre-roll with a plain one, or a promotion on one with the other', async () => {
    const roll = { form: 'Single pre-rolls', category: 'Pre-Rolls', brand: 'Test Rolls', weight_or_size: '1 g', extract_tier: '', flower_grade: '', oil_type: null, strain: null, single: true, on_promotion_flag: false, sale_price: null };
    const ours = copy('hi-pointe');
    Object.assign(ours.products[0]!, roll, { form_weight: 'Single pre-roll, 1 g, infused', infused: true, product_name: 'Test Rolls infused 1g', list_price: 21 });
    const theirs = copy('codes-hampton');
    theirs.menu_date = '2026-12-24';
    Object.assign(theirs.products[0]!, roll, { form_weight: 'Single pre-roll, 1 g, not infused', infused: false, product_name: 'Test Rolls 1g', list_price: 12, sale_price: 8, on_promotion_flag: true });
    await read('hi-pointe', ours);
    await read('codes-hampton', theirs, '2026-12-24');
    expect(await rows("SELECT id FROM lower_priced_products WHERE brand = 'Test Rolls'")).toEqual([]);
    expect((await deals()).carried.filter((deal) => deal.brand === 'Test Rolls')).toEqual([]);
    Object.assign(theirs.products[0]!, { form_weight: 'Single pre-roll, 1 g, infused', infused: true });
    await read('codes-hampton', theirs, '2026-12-24');
    expect(await rows("SELECT hi_pointe_list_cents AS ours, competitor_list_cents AS theirs FROM lower_priced_products WHERE brand = 'Test Rolls'")).toEqual([{ ours: 2100, theirs: 1200 }]);
    expect((await deals()).stores.find((store) => store.store.startsWith('CODES'))!.alsoAtHiPointe).toBeGreaterThan(0);
  });

  it('leaves out a vape whose name states more than its weight', async () => {
    const cart = { category: 'Vape', form: 'Cartridges (including pods)', form_weight: 'Cartridges, Distillate, 0.5 g', weight_or_size: '0.5 g', extract_tier: 'Distillate', oil_type: 'Distillate', flower_grade: '', infused: null, brand: 'Test Carts', strain: null, single: true, sale_price: null, on_promotion_flag: false };
    const ours = copy('hi-pointe');
    Object.assign(ours.products[0]!, cart, { product_name: 'Test Carts - Distillate Cartridge - 1g', list_price: 75 });
    const theirs = copy('codes-hampton');
    theirs.menu_date = '2026-12-24';
    Object.assign(theirs.products[0]!, cart, { product_name: 'Test Carts: Vape | Cartridge | 0.5g', list_price: 40 });
    await read('hi-pointe', ours);
    await read('codes-hampton', theirs, '2026-12-24');
    expect(await rows("SELECT id FROM lower_priced_products WHERE brand = 'Test Carts'")).toEqual([]);
    Object.assign(ours.products[0]!, { product_name: 'Test Carts - Distillate Cartridge - 0.5g' });
    await read('hi-pointe', ours);
    expect(await rows("SELECT id FROM lower_priced_products WHERE brand = 'Test Carts'")).toHaveLength(1);
  });

  it('counts a vape that names no extract as distillate', async () => {
    const ours = copy('hi-pointe');
    Object.assign(ours.products[0]!, { category: 'Vape', form: 'Cartridges (including pods)', form_weight: 'Cartridges, 1 g', weight_or_size: '1 g', extract_tier: '', oil_type: null, flower_grade: '', infused: null, brand: 'Test Carts', product_name: 'Test Carts - 1g', single: true, list_price: 40, sale_price: null, on_promotion_flag: false });
    await read('hi-pointe', ours);
    expect(await rows("SELECT extract_tier AS extract FROM products WHERE product_name = 'Test Carts - 1g'")).toContainEqual({ extract: 'Distillate' });
    expect(await rows("SELECT id FROM products WHERE category NOT IN ('Vape', 'Concentrates') AND extract_tier <> ''")).toEqual([]);
  });

  it('files one pre-roll as a single, whatever its product name', async () => {
    const roll = { category: 'Pre-Rolls', form: 'Multi-packs', extract_tier: '', oil_type: null, flower_grade: '', infused: true, brand: 'Test Rolls', strain: null, single: false, sale_price: null, on_promotion_flag: false };
    const ours = copy('hi-pointe');
    Object.assign(ours.products[0]!, roll, { form_weight: 'Multi-pack, 1 g, infused', weight_or_size: '1 g', pack_count: null, product_name: 'Test Rolls Ice Pack 1g', list_price: 26 });
    Object.assign(ours.products[1]!, roll, { form_weight: 'Multi-pack, 1 g, infused', weight_or_size: '1 g', pack_count: 2, product_name: 'Test Rolls 2pk', list_price: 15 });
    await read('hi-pointe', ours);
    expect(await rows("SELECT form, is_single AS single, form_weight AS label FROM products WHERE product_name LIKE 'Test Rolls%' ORDER BY list_cents DESC")).toEqual([
      { form: 'Single pre-rolls', single: 1, label: 'Single pre-roll, 1 g, infused' },
      { form: 'Multi-packs', single: 0, label: 'Multi-pack, 1 g, infused' },
    ]);
  });

  it('leaves out flower priced for another weight, and keeps every real price', async () => {
    const theirs = copy('codes-hampton');
    theirs.menu_date = '2026-12-24';
    await read('codes-hampton', theirs, '2026-12-24');
    expect(await rows("SELECT id FROM products WHERE category = 'Flower' AND weight_agrees = 0")).toEqual([]);
    const flower = { category: 'Flower', form: 'Whole flower', extract_tier: '', flower_grade: 'Whole flower', oil_type: null, infused: null, brand: 'Test Flower', strain: null, single: true, sale_price: null, on_promotion_flag: false };
    const at = (menu: FeedMenu, index: number, weight: string, price: number, name: string) =>
      Object.assign(menu.products[index]!, flower, { form_weight: `Whole flower, ${weight}`, weight_or_size: weight, product_name: name, list_price: price });
    const ours = copy('hi-pointe');
    at(ours, 0, '28 g', 200, 'Test Flower - Deli');
    at(ours, 1, '3.5 g', 40, 'Test Flower - Deli');
    at(theirs, 0, '28 g', 30, 'Test Flower');
    at(theirs, 1, '3.5 g', 30, 'Test Flower');
    await read('hi-pointe', ours);
    await read('codes-hampton', theirs, '2026-12-24');
    expect(await rows("SELECT id FROM lower_priced_products WHERE brand = 'Test Flower'")).toEqual([]);
    at(theirs, 0, '28 g', 150, 'Test Flower');
    await read('codes-hampton', theirs, '2026-12-24');
    expect(await rows("SELECT id FROM lower_priced_products WHERE brand = 'Test Flower'")).toHaveLength(2);
  });

  it('keeps the last strain list when a menu names almost none', async () => {
    const count = async (): Promise<number> => (await rows<{ n: number }>('SELECT COUNT(*) AS n FROM flower_strains WHERE store_id = 1'))[0]!.n;
    const before = await count();
    const menu = copy('hi-pointe');
    for (const product of menu.products) product.strain = product.brand;
    await read('hi-pointe', menu);
    expect(await count()).toBe(before);
  });

  it('puts a newer menu in when it is not yet the one for the day, and asks again', async () => {
    const menu = copy('kind-goods-hampton');
    menu.menu_date = '2026-12-24';
    await expect(read('kind-goods-hampton', menu, '2026-12-25')).rejects.toThrow('the newest menu is dated 2026-12-24');
    expect((await saved('kind-goods-hampton'))[0]).toMatchObject({ captured_on: '2026-12-24' });
  });
});

describe('the order of the daily reads', () => {
  it('gives every other read its turn before one that failed is tried again', async () => {
    await db.prepare('DELETE FROM scheduled_reads').run();
    const down = async (): Promise<Response> => new Response('', { status: 503 });
    const names: string[] = [];
    const every = JOBS.length + KEYS.length + 2 + EVENT_JOBS.length + STATE_JOBS.length;
    for (let run = 0; run < every; run += 1) {
      const job = (await dueJob(db, TWO_TEN + run, FEED))!;
      names.push(job.name);
      await runJob(db, job, TWO_TEN + run, down);
    }
    expect(new Set(names).size).toBe(every);
    expect(await dueJob(db, TWO_TEN + 60, FEED)).toBeNull();
    expect((await dueJob(db, TWO_TEN + RETRY_SECONDS, FEED))?.name).toBe(names[0]);
  });

  it('tries the ones not yet asked today before going back to one that failed', async () => {
    await db.prepare('DELETE FROM scheduled_reads').run();
    await runJob(db, JOBS[0]!, TWO_TEN, async () => new Response('', { status: 503 }));
    expect((await dueJob(db, TWO_TEN + RETRY_SECONDS, FEED))?.name).toBe(JOBS[1]!.name);
  });

  it('counts a read that was stopped partway as tried', async () => {
    await db.prepare('DELETE FROM scheduled_reads').run();
    let during: unknown;
    await runJob(db, { name: 'menu-test', run: async () => void (during = await db.prepare("SELECT last_tried_at AS tried, last_error AS error FROM scheduled_reads WHERE job = 'menu-test'").first()) }, TWO_TEN, async () => new Response(''));
    expect(during).toEqual({ tried: TWO_TEN, error: 'did not finish' });
    expect(await db.prepare("SELECT last_error AS error FROM scheduled_reads WHERE job = 'menu-test'").first('error')).toBe('');
  });

  it('sends a name with every read, beside what the read already sends', async () => {
    const sent: Headers[] = [];
    await readStores(db, named(async (_url, init) => (sent.push(new Headers(init.headers)), new Response('', { status: 401 }))), FEED, TODAY).catch(() => undefined);
    expect([sent[0]!.get('User-Agent'), sent[0]!.get('Authorization')]).toEqual([READER_NAME, 'Bearer test-key']);
    expect(readFileSync(join(ROOT, 'src/worker/index.ts'), 'utf8')).toContain('named((url, init) => fetch(url, init))');
  });

  it('runs every ten minutes', () => {
    expect(readFileSync(join(ROOT, 'wrangler.jsonc'), 'utf8')).toContain('"crons": ["*/10 * * * *"]');
  });
});

describe('the store details', () => {
  const store = (key: string, change: Record<string, unknown> = {}) => ({ store_id: key, google_rating: 4.5, google_review_count: 900, serves_medical: true, has_pickup: true, has_delivery: false, adult_use_tax_rate: 0.18679, medical_tax_rate: 0.13679, ...change });
  const ask = (list: unknown[], today = TODAY) => readStores(db, serving({ stores: { stores: list } }).fetch, FEED, today);

  it('take the rating, services and tax rates from each store’s own record, and keep what a record leaves out', async () => {
    const before = await stores();
    await ask(KEYS.map((key) => store(key, key === 'codes-hampton' ? { has_delivery: true, google_rating: null } : key === 'good-day-farm-cwe' ? { adult_use_tax_rate: 0.19679, medical_tax_rate: 0.14679 } : { adult_use_tax_rate: 0.3, medical_tax_rate: 0.2 })));
    const after = await stores();
    const codes = after.find((each) => each.name.startsWith('CODES'))!;
    expect([codes.googleRating, codes.googleReviewCount, codes.hasDelivery]).toEqual([before.find((each) => each.name === codes.name)!.googleRating, 900, true]);
    expect(after[0]).toMatchObject({ googleRating: 4.5, googleReviewCount: 900, adultUseTaxRate: 0.3, medicalTaxRate: 0.2 });
    expect(after.find((each) => each.name.includes('Central West End'))).toMatchObject({ adultUseTaxRate: 0.19679, medicalTaxRate: 0.14679 });
  });

  it('work out every saved after-tax price again when a rate changes, and write nothing when none does', async () => {
    const off = async () =>
      (
        await rows<{ off: number }>(
          `SELECT (SELECT COUNT(*) FROM products JOIN stores ON stores.id = products.store_id WHERE list_out_the_door_adult_use_cents <> CAST(ROUND(list_cents * (1 + adult_use_tax_rate)) AS INTEGER) OR list_out_the_door_medical_cents <> CAST(ROUND(list_cents * (1 + medical_tax_rate)) AS INTEGER)
             OR promo_out_the_door_adult_use_cents IS NOT CAST(ROUND(promo_cents * (1 + adult_use_tax_rate)) AS INTEGER) OR promo_out_the_door_medical_cents IS NOT CAST(ROUND(promo_cents * (1 + medical_tax_rate)) AS INTEGER))
           + (SELECT COUNT(*) FROM promotions JOIN stores ON stores.id = promotions.store_id WHERE promo_out_the_door_adult_use_cents <> CAST(ROUND(promo_cents * (1 + adult_use_tax_rate)) AS INTEGER) OR promo_out_the_door_medical_cents <> CAST(ROUND(promo_cents * (1 + medical_tax_rate)) AS INTEGER)) AS off`,
        )
      )[0]!.off;
    expect(await off()).toBe(0);
    const written = (await db.batch(taxStatements(db))).map((result) => result.meta.changes);
    expect(written).toEqual([0, 0]);
    await ask(KEYS.map((key) => store(key)));
    expect(await off()).toBe(0);
    expect((await stores()).every((each) => each.adultUseTaxRate === 0.18679)).toBe(true);
  });

  it('leave a tax rate alone when the record has none that makes sense, and say which store', async () => {
    const odd = { 'hi-pointe': { adult_use_tax_rate: null }, 'swade-delmar': { adult_use_tax_rate: 19.679 }, 'root-66-dogtown': { adult_use_tax_rate: 0.1, medical_tax_rate: 0.2 } } as Record<string, Record<string, unknown>>;
    await expect(ask(KEYS.map((key) => store(key, odd[key] ?? {})))).rejects.toThrow('saved, without a tax rate for hi-pointe, root-66-dogtown, swade-delmar');
    expect((await stores()).every((each) => each.adultUseTaxRate === 0.18679 && each.medicalTaxRate === 0.13679)).toBe(true);
  });

  it('date a rating by the day it changed, not by the day it was asked for', async () => {
    const all = (change: Record<string, unknown>) => KEYS.map((key) => store(key, key === 'hi-pointe' ? change : {}));
    await ask(all({ google_review_count: 950 }), '2026-12-24');
    await ask(all({ google_review_count: 950 }), '2026-12-29');
    const [home] = await stores();
    expect([home!.googleReviewCount, home!.googleRatingOn]).toEqual([950, '2026-12-24']);
  });

  it('say when a store is in the list and not on the site', async () => {
    await expect(ask([...KEYS.map((key) => store(key)), store('ninth-store')])).rejects.toThrow('saved, and not yet on the site: ninth-store');
  });

  it('save the rest when a store is missing, and say which', async () => {
    await expect(ask([store('hi-pointe', { google_review_count: 901 })])).rejects.toThrow('saved, without codes-hampton');
    expect((await stores())[0]!.googleReviewCount).toBe(901);
  });
});

const NEW_TO_MARKET = ['Root 66 (Dogtown)', 'SWADE (Delmar)'];

describe('the St. Louis market', () => {
  const build = async (date: string) => {
    const names = new Map((await rows<{ received: string; name: string }>('SELECT name_received AS received, name FROM market_names')).map((row) => [row.name, row.received]));
    const now = await market();
    return {
      menu_date: date,
      total_listings: 24_500,
      total_brands: 250,
      categories: now.categories.map((row) => ({ category: row.category, listings: 100, share_percent: 20 })),
      dispensaries: [...now.dispensaries, ...NEW_TO_MARKET.filter((name) => !now.dispensaries.some((row) => row.name === name)).map((name) => ({ name, listings: 604 }))].map((row, index) => ({ name: names.get(row.name) ?? row.name, listings: row.listings + 1, share_with_sale_price_percent: index, discount_low_percent: null, discount_high_percent: null, flower_strains: 50, google_review_count: 100 + index })),
      common_brands: [{ brand: 'Amaze Cannabis', dispensaries: 24 }, { brand: 'Vibe', dispensaries: 21 }],
      flower_prices: [{ weight: '28g', lowest_price: 90, lowest_product: 'A', lowest_store: 'Luxury Leaf', highest_price: 380, highest_product: 'B', highest_store: 'Hi-Pointe Cannabis' }, { weight: '3.5g', lowest_price: 17.5, lowest_product: 'C', lowest_store: 'Kind Goods - Fenton', highest_price: 56, highest_product: 'D', highest_store: 'Luxury Leaf' }],
    };
  };
  const ask = (answer: unknown, today = TODAY) => readMarket(db, serving({ market: answer }).fetch, FEED, today);

  it('shows the December 19 shares and prices, every weight with its lowest and highest', async () => {
    const now = await market();
    expect(now.flowerPrices.map((price) => price.weight)).toEqual(['1 g', '1 g', '3.5 g', '3.5 g', '7 g', '7 g', '14 g', '14 g', '28 g', '28 g']);
    expect(now.flowerPrices.at(-1)).toMatchObject({ price: 370, soldAt: 'Hi-Pointe Cannabis', standing: 'highest' });
    expect(now.dispensaries.find((row) => row.isHiPointe)).toMatchObject({ promotionPercent: 30, discountLowPercent: 10, discountHighPercent: 45 });
  });

  it('takes the new figures under the names the site uses', async () => {
    const before = await market();
    await ask(await build(TODAY));
    const after = await market();
    expect(after).toMatchObject({ capturedOn: TODAY, listings: 24_500, brands: 250, commonBrands: ['Amaze Cannabis', 'Vibe'], commonBrandCount: 2, commonBrandDispensaries: 21 });
    expect(before.dispensaries.map((row) => row.name)).not.toContain('Root 66 (Dogtown)');
    expect(after.dispensaries.map((row) => row.name)).toEqual([...before.dispensaries.map((row) => row.name), ...NEW_TO_MARKET]);
    expect(after.dispensaries.map((row) => row.listings)).toEqual([...before.dispensaries.map((row) => row.listings + 1), 605, 605]);
    expect(after.dispensaries.filter((row) => NEW_TO_MARKET.includes(row.name)).every((row) => row.nearest)).toBe(true);
    expect(after.flowerPrices.map((price) => [price.weight, price.price, price.soldAt, price.standing])).toEqual([
      ['3.5 g', 17.5, 'Kind Goods (Fenton)', 'lowest'],
      ['3.5 g', 56, 'Luxury Leaf', 'highest'],
      ['28 g', 90, 'Luxury Leaf', 'lowest'],
      ['28 g', 380, 'Hi-Pointe Cannabis', 'highest'],
    ]);
    expect(await rows('SELECT name FROM stl_review_counts')).toEqual([]);
  });

  it('saves a market that is missing a few, keeps their last figures with their date, and asks again', async () => {
    const good = await build('2026-12-23');
    const missing_dispensaries = [{ store_id: 'x', name: good.dispensaries[1]!.name, reason: 'the menu could not be read' }];
    const gone = (await market()).dispensaries.slice(0, 3).map((row) => row.name);
    await expect(ask({ ...good, dispensaries: good.dispensaries.slice(3), missing_dispensaries }, '2026-12-23')).rejects.toThrow(`saved, without today's menu from ${gone[0]}, ${gone[1]} (the menu could not be read), ${gone[2]}`);
    const after = await market();
    expect([after.capturedOn, after.dispensariesRead, after.dispensaries.length]).toEqual(['2026-12-23', 23, 26]);
    expect(after.dispensaries.filter((row) => row.capturedOn !== '2026-12-23').map((row) => row.name)).toEqual(good.dispensaries.slice(0, 3).map((_, index) => after.dispensaries[index]!.name));
    expect(after.dispensaries.slice(0, 3).every((row) => row.capturedOn === TODAY)).toBe(true);
    await ask({ ...good, missing_dispensaries: [] }, '2026-12-23');
    expect((await market()).dispensaries.every((row) => row.capturedOn === '2026-12-23')).toBe(true);
  });

  it('knows The Forest by its new name and its old one', async () => {
    const names = await rows<{ name: string }>("SELECT name FROM market_names WHERE name_received IN ('The Forest - St. Ann', 'The Forest St. Louis')");
    expect(names.map((row) => row.name)).toEqual(['The Forest (St. Ann)', 'The Forest (St. Ann)']);
    expect(await rows("SELECT license FROM area_dispensaries WHERE trades_as = 'The Forest' AND address LIKE '%Grand%'")).toEqual([]);
  });

  it('saves the rest when a dispensary is not on the site yet, and says which', async () => {
    const good = await build('2026-12-24');
    const extra = { ...good.dispensaries[0]!, name: 'Somewhere New' };
    await expect(ask({ ...good, dispensaries: [...good.dispensaries, extra] }, '2026-12-24')).rejects.toThrow('saved, without Somewhere New');
    const after = await market();
    expect([after.capturedOn, after.dispensariesRead, after.dispensaries.length]).toEqual(['2026-12-24', 27, 26]);
  });

  it('keeps the last good figures when too few are there, one is there twice, or a figure is not a number', async () => {
    const before = await market();
    const good = await build('2026-12-24');
    await expect(ask({ ...good, dispensaries: good.dispensaries.slice(7) }, '2026-12-24')).rejects.toThrow('19 of the 26');
    await expect(ask({ ...good, dispensaries: [...good.dispensaries, good.dispensaries[0]] }, '2026-12-24')).rejects.toThrow('twice');
    await expect(ask({ ...good, dispensaries: good.dispensaries.map((row) => ({ ...row, share_with_sale_price_percent: '20-30' })) }, '2026-12-24')).rejects.toThrow('sale share');
    await expect(ask({ ...good, menu_date: '2026-12-01' })).rejects.toThrow('before the ones already here');
    await expect(ask('nothing here')).rejects.toThrow('could not be read');
    expect(await market()).toEqual(before);
  });
});

describe('the status check', () => {
  const status = async (now: number): Promise<SiteStatus> => (await readStatus(db, now)).json();

  it('needs attention once the menus are on and one is more than two days old', async () => {
    await db.prepare('DELETE FROM scheduled_reads').run();
    expect((await status(at('2027-01-20T18:00:00Z'))).menus.ok).toBe(true);
    await db.prepare("INSERT INTO scheduled_reads (job) VALUES ('menu-hi-pointe')").run();
    expect((await status(at('2026-12-24T18:00:00Z'))).menus.ok).toBe(true);
    expect((await status(at('2026-12-25T18:00:00Z'))).menus.ok).toBe(false);
  });
});

describe('a store waiting for its first menu', () => {
  let fresh: LocalDatabase;
  beforeAll(async () => {
    fresh = await openLocalDatabase();
  });
  afterAll(async () => {
    await fresh.close();
  });
  const load = (key: string, menu: unknown, today = TODAY): Promise<void> => readMenu(fresh.db, serving({ [`menu?store_id=${key}`]: menu }).fetch, FEED, key, today);
  const matches = async (): Promise<HeadToHead[]> => (await readHeadToHead(fresh.db)).json();

  it('is in the store list with its page, in the same order, and in no comparison', async () => {
    const list = (await (await listStores(fresh.db)).json()) as StoreSummary[];
    expect(list.filter((store) => !store.isHiPointe).map((store) => store.name)).toEqual(storeViews(list).map((view) => view.label));
    expect(list.filter((store) => store.menuCapturedOn === null).map((store) => [store.name, store.milesFromHiPointe, store.adultUseTaxRate, store.medicalTaxRate])).toEqual([
      ['Root 66 (Dogtown)', 0.97, 0.18679, 0.13679],
      ['SWADE (Delmar)', 1.61, 0.19679, 0.14679],
    ]);
    expect((await matches()).map((match) => match.name)).not.toContain('Root 66 (Dogtown)');
    const groups = (await (await readCustomerGroups(fresh.db)).json()) as CustomerGroups;
    expect(groups.standing).toHaveLength(6);
    expect(JSON.stringify(standingFindings(groups.standing))).toContain('of the 6 stores');
  });

  it('joins every comparison with its first menu, however small', async () => {
    await load('hi-pointe', menus.get('hi-pointe'));
    const small = structuredClone(menus.get('root-66-dogtown')!);
    small.products = small.products.slice(0, 300);
    small.product_count = 300;
    await load('root-66-dogtown', small);
    const match = (await matches()).find((each) => each.name === 'Root 66 (Dogtown)')!;
    expect(match.capturedOn).toBe(TODAY);
    expect(match.sharedProducts).toBeGreaterThan(0);
    expect(match.categories.every((row) => row.sharedProducts === row.hiPointeLower + row.samePrice + row.competitorLower)).toBe(true);
    const groups = (await (await readCustomerGroups(fresh.db)).json()) as CustomerGroups;
    expect(groups.standing.map((store) => store.store)).toContain('Root 66 (Dogtown)');
    expect(standingFindings(groups.standing)[0]!.finding).toContain('with the 6 competitors');
  });

  it('does not write the same old menu again each time it asks', async () => {
    const [before] = (await fresh.db.prepare('SELECT MAX(id) AS id FROM products').all<{ id: number }>()).results;
    await expect(load('root-66-dogtown', menus.get('root-66-dogtown'), '2026-12-23')).rejects.toThrow(`the newest menu is dated ${TODAY}`);
    expect((await fresh.db.prepare('SELECT MAX(id) AS id FROM products').all<{ id: number }>()).results).toEqual([before]);
    expect((await fresh.db.prepare('SELECT store_id FROM menu_incoming').all()).results).toEqual([]);
  });
});

describe('edibles', () => {
  const edible = { category: 'Edibles', extract_tier: '', flower_grade: '', oil_type: null, infused: null, brand: 'Test Sweets', strain: null, single: true, pack_count: null, sale_price: null, on_promotion_flag: false };
  type Sold = [form: string, weight: string, name: string, price: number, pieces?: number];
  const put = (menu: FeedMenu, index: number, [form, weight, name, price, pieces]: Sold, brand = 'Test Sweets') =>
    Object.assign(menu.products[index]!, edible, {
      brand,
      form: form.startsWith('Ratio') ? 'Ratio' : form,
      form_weight: `${form}, ${weight}${pieces === undefined ? '' : `, ${pieces} pcs`}`,
      weight_or_size: weight,
      product_name: name,
      list_price: price,
      single: pieces === undefined,
      pack_count: pieces ?? null,
    });
  const compared = async (ours: Sold, theirs: Sold) => {
    const [mine, other] = [copy('hi-pointe'), copy('swade-delmar')];
    put(mine, 0, ours);
    put(other, 0, theirs);
    await read('hi-pointe', mine);
    await read('swade-delmar', other);
    return rows("SELECT form_weight AS label, hi_pointe_list_cents AS ours, competitor_list_cents AS theirs, hi_pointe_pieces AS ourPieces, competitor_pieces AS theirPieces FROM lower_priced_products WHERE brand = 'Test Sweets'");
  };

  it.each<[string, Sold, Sold, string | null]>([
    ['tested weights of the same package', ['Gummy', '103.9 mg', 'Peach - 100mg', 20], ['Gummy', '96.7 mg', 'Lime | 100mg', 15], 'Gummy, 100 mg'],
    ['a tested weight and a package size', ['Gummy', '91.2 mg', 'Peach - 100mg', 20], ['Gummy', '100 mg', 'Lime', 15], 'Gummy, 100 mg'],
    ['the THC in the name when the test falls between two', ['Chocolate', '272.4 mg', 'Crunch 300mg Bar', 30], ['Chocolate', '300 mg', 'Crunch', 24], 'Chocolate, 300 mg'],
    ['a ratio written either way round', ['Ratio Gummy', '99 mg', 'Berry 1:3 THC:CBG 100mg', 28], ['Ratio Gummy', '102 mg', 'Berry 3:1 CBG/THC', 20], 'Ratio Gummy, 100 mg, 3:1 CBG'],
    ['one piece and ten with the same THC', ['Gummy', '100 mg', 'Peach 100mg', 20], ['Gummy', '100 mg', 'Lime 100mg', 15, 10], 'Gummy, 100 mg'],
    ['the THC of one piece multiplied by the pieces', ['Gummy', '10.3 mg', 'Peach 100mg (10pk)', 20, 10], ['Gummy', '98 mg', 'Lime 100mg', 15, 20], 'Gummy, 100 mg'],
    ['the THC of one piece in the name', ['Chew', '250 mg', 'Peach 25mg', 30, 10], ['Chew', '247 mg', 'Lime 250mg', 25], 'Chew, 250 mg'],
    ['a bar and minis with the same THC', ['Chocolate', '100 mg', 'Dark Bar', 18], ['Chocolate', '100 mg', 'Mini-Chocolate Dark', 10], 'Chocolate, 100 mg'],
    ['different THC', ['Gummy', '103.9 mg', 'Peach - 100mg', 20], ['Gummy', '51 mg', 'Lime | 50mg', 5], null],
    ['a name that states ten times less', ['Gummy', '263 mg', 'Peach Single 25mg', 60], ['Gummy', '250 mg', 'Lime 250mg', 20], null],
    ['different cannabinoids', ['Ratio Gummy', '99 mg', 'Berry 1:1 THC:CBG', 28], ['Ratio Gummy', '100 mg', 'Berry 1:1 THC:CBN', 20], null],
    ['different ratios', ['Ratio Gummy', '99 mg', 'Berry 1:1 THC:CBN', 28], ['Ratio Gummy', '100 mg', 'Berry 5:1 THC:CBN', 20], null],
    ['rosin and not', ['Gummy', '100 mg', 'Rosin Peach', 28], ['Gummy', '100 mg', 'Peach', 20], null],
    ['a form the store did not state', ['Form not stated', '100 mg', 'Peach', 28], ['Form not stated', '100 mg', 'Peach', 20], null],
  ])('are compared by THC: %s', async (_title, ours, theirs, label) => {
    expect(await compared(ours, theirs)).toEqual(label === null ? [] : [{ label, ours: ours[3] * 100, theirs: theirs[3] * 100, ourPieces: ours[4] ?? null, theirPieces: theirs[4] ?? null }]);
  });

  it('put the best value first, with promotional prices apart, and leave out THC that cannot be right', async () => {
    const [mine, other] = [copy('hi-pointe'), copy('swade-delmar')];
    put(mine, 0, ['Gummy', '1000 mg', 'Best 1000mg', 20, 10]);
    put(mine, 1, ['Gummy', '100 mg', 'Dear 100mg', 90]);
    Object.assign(mine.products[1]!, { sale_price: 1, on_promotion_flag: true });
    put(mine, 2, ['Gummy', '100 mg', 'Unmarked 100mg', 80]);
    Object.assign(mine.products[2]!, { sale_price: 0.5, on_promotion_flag: false });
    put(other, 0, ['Chocolate', '100 mg', 'Bar 100mg', 20], 'Test Doubt');
    put(other, 1, ['Chocolate', '1001 mg', 'Dark Bar', 28], 'Test Doubt');
    await read('swade-delmar', other);
    await read('hi-pointe', mine);
    const value = (await (await readEdibleValue(db)).json()) as EdibleValue;
    expect(value.prices.find((row) => row.productName === 'Best 1000mg')).toMatchObject({ store: 'Hi-Pointe Cannabis', thcMg: 1000, pieces: 10, price: 20, promotional: false });
    expect(value.prices.filter((row) => !row.promotional).some((row) => row.price === 1)).toBe(false);
    expect(value.prices.filter((row) => row.promotional && row.isHiPointe && row.price === 1).map((row) => row.productName)).toEqual(['Dear 100mg']);
    expect(value.leftOut).toContainEqual({ store: 'SWADE (Delmar)', brand: 'Test Doubt', productName: 'Dark Bar', listed: '1001 mg', pieces: null, price: 28 });
    expect(value.prices.map((row) => row.productName)).not.toContain('Dark Bar');
    expect(value.prices.find((row) => row.productName === 'Best 1000mg')).toMatchObject({ outTheDoorAdultUse: 23.74, outTheDoorMedical: 22.74 });
  });

  it('show one price group for one package size, not one for each test result', async () => {
    const menu = copy('swade-delmar');
    for (const [index, weight] of ['96.7 mg', '103.9 mg', '100.2 mg'].entries()) Object.assign(menu.products[index]!, edible, { form: 'Gummy', form_weight: `Gummy, ${weight}`, weight_or_size: weight, product_name: `Test Sweets ${index} 100mg`, list_price: 777 });
    await read('swade-delmar', menu);
    expect(await rows('SELECT form_weight AS label, product_count AS products FROM price_points WHERE price_cents = 77700')).toEqual([{ label: 'Gummy, 100 mg', products: 3 }]);
  });

  it('are worked out the same way for the menus already loaded', async () => {
    const edibles = "SELECT id, thc_mg, package_size, edible_match FROM products WHERE category = 'Edibles' ORDER BY id";
    const loaded = await rows(edibles);
    expect(loaded.length).toBeGreaterThan(500);
    await database.db.batch([EDIBLE_THC, EDIBLE_DOUBTS, EDIBLE_MATCHES].map((sql) => database.db.prepare(sql)));
    expect(await rows(edibles)).toEqual(loaded);
  });
});

describe('the commands', () => {
  it('take only a plain https address', () => {
    expect(menuAddress('https://menus.example')).toBe('https://menus.example');
    expect(menuAddress('https://menus.example/')).toBe('https://menus.example');
    for (const typed of ['', 'menus.example', 'http://menus.example', 'https://menus.example/api', 'https://a:b@menus.example', 'https://menus.example?key=1']) expect(menuAddress(typed)).toBeNull();
  });

  it('list a read in Central time, with what stopped it', () => {
    const line = readLine({ job: 'menu-hi-pointe', okAt: TWO_TEN, triedAt: TWO_TEN + 86_400, error: 'answered 401' });
    expect(line).toContain('December 22, 2026 at 2:10 PM');
    expect(line).toContain('December 23, 2026 at 2:10 PM stopped: answered 401');
    expect(readLine({ job: 'x', okAt: null, triedAt: null, error: '' })).toContain('never');
  });
});

describe('where the menus come from', () => {
  it('is never named in the site, and the address and key are in no file', () => {
    const files = (directory: string): string[] => readdirSync(join(ROOT, directory), { recursive: true, encoding: 'utf8' }).filter((name) => /\.(ts|tsx|css|html|sql|jsonc)$/.test(name)).map((name) => join(directory, name));
    for (const file of [...files('src'), ...files('web'), 'migrations/0074_menu_updates.sql', 'wrangler.jsonc']) {
      const text = readFileSync(join(ROOT, file), 'utf8');
      expect([file, /menuiq|MENU_KEY\s*[:=]\s*['"]/i.test(text)]).toEqual([file, false]);
    }
  });
});
