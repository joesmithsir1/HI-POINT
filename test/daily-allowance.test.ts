import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readMenu } from '../src/worker/menu-reads';
import { countRows, type CountedRows } from './support/counted-rows';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { FEED, menuFrom, serving } from './support/menus';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const ROWS_READ_A_DAY = 5_000_000;
const ROWS_WRITTEN_A_DAY = 100_000;
const STORES_WITH_MENUS = 8;
const VISITS_A_DAY = 150;
const PRICE_LOOKUPS_A_DAY = 60;
const SAVED = ['/api/deals', '/api/todays-promotions', '/api/edible-value', '/api/best-targets', '/api/customer-groups', '/api/stores', '/api/cultivation-strains', '/api/head-to-head', '/api/menu-fit', '/api/menu-changes', '/api/menu-changes?days=all', '/api/price-history?store=1', '/api/price-history/sales', '/api/st-louis-market', '/api/demographics', '/api/regulations/rules/1', '/api/regulations/rules/2', '/api/regulations/rules/3'];
const LOADED = ['hi-pointe', 'codes-hampton', 'kind-goods-hampton', 'good-day-farm-clayton', 'key-richmond-heights', 'good-day-farm-cwe'];

const liveScript = readFileSync(new URL('../scripts/live.ts', import.meta.url), 'utf8');
const ADDRESSES = [...liveScript.slice(liveScript.indexOf('const READS = ['), liveScript.indexOf('const EXTRA_PASSES')).matchAll(/'(\/[^']*)'/g)].map((match) => match[1]!);

let database: LocalDatabase;
let rows: CountedRows;
let site: TestSite;
let token: string;

const body = async (path: string): Promise<string> => {
  const response = await site.signedIn(token, path);
  expect(response.status, path).toBe(200);
  return response.text();
};

async function costOf(path: string): Promise<number> {
  rows.startAgain();
  await body(path);
  return rows.read;
}

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  rows = countRows(database.db);
  site = createSite(rows.db);
  site.env.VERSION = { id: 'version-1', tag: '', timestamp: '' };
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
});

afterAll(() => database.close());

describe('answers that are saved', () => {
  it('are the same as the ones worked out, and cost a few rows the second time', async () => {
    for (const path of SAVED) {
      site.env.VERSION = undefined;
      const worked = await body(path);
      site.env.VERSION = { id: 'version-1', tag: '', timestamp: '' };
      expect(await body(path), path).toBe(worked);
      expect(await costOf(path), path).toBeLessThan(20);
      expect(await body(path), path).toBe(worked);
    }
  });

  it('never turn a page that does not exist into one that does', async () => {
    for (let turn = 0; turn < 2; turn += 1) expect((await site.signedIn(token, '/api/regulations/rules/9')).status).toBe(404);
  });

  it('are worked out again for a new version of the site', async () => {
    site.env.VERSION = { id: 'version-2', tag: '', timestamp: '' };
    expect(await costOf('/api/deals')).toBeGreaterThan(1000);
    expect(await costOf('/api/deals')).toBeLessThan(20);
  });

  it('are worked out again after a promotion or a store record is changed on the site', async () => {
    const promotion = { kind: 'schedule', name: 'Tuesday test offer', gives: '15% off', days: '', startsAt: '', endsAt: '', who: 'Everyone', rules: '', source: '' };
    expect(await costOf('/api/customer-groups')).toBeGreaterThan(1000);
    expect(await costOf('/api/customer-groups')).toBeLessThan(20);
    const added = await site.signedIn(token, '/api/house-promotions', write('POST', promotion));
    expect(added.status).toBe(201);
    const id = ((await added.json()) as { promotions: Array<{ id: number; name: string }> }).promotions.find((entry) => entry.name === promotion.name)!.id;
    expect(await costOf('/api/customer-groups')).toBeGreaterThan(1000);
    expect((await site.signedIn(token, `/api/house-promotions/${id}`, write('PATCH', { ...promotion, gives: '20% off' }))).status).toBe(200);
    expect(await costOf('/api/customer-groups')).toBeGreaterThan(1000);
    expect((await site.signedIn(token, `/api/house-promotions/${id}`, write('DELETE'))).status).toBe(200);
    expect(await costOf('/api/customer-groups')).toBeGreaterThan(1000);
    expect(await costOf('/api/customer-groups')).toBeLessThan(20);
    const details = { hours: null, driveThrough: 'yes', delivery: 'no', deliveryArea: '', onlinePickup: 'yes' };
    expect((await site.signedIn(token, '/api/companies/dispensaries/1', write('PATCH', details))).status).toBe(200);
    expect(await costOf('/api/customer-groups')).toBeGreaterThan(1000);
  });

  it('are worked out again by every file that writes to a table they read', async () => {
    site.env.VERSION = undefined;
    rows.startAgain();
    for (const path of SAVED) await body(path);
    site.env.VERSION = { id: 'version-3', tag: '', timestamp: '' };
    const tables = [...new Set(rows.statements.flatMap((sql) => [...sql.matchAll(/(?:FROM|JOIN)\s+([a-z][a-z_0-9]+)/g)].map((match) => match[1]!)))];
    expect(tables).toEqual(expect.arrayContaining(['products', 'stores', 'house_promotions', 'dispensary_details', 'lower_priced_products']));
    const folder = new URL('../src/worker/', import.meta.url);
    const own = new Set(['sessions', 'accounts']);
    for (const file of readdirSync(folder).filter((name) => name.endsWith('.ts'))) {
      const source = readFileSync(new URL(file, folder), 'utf8');
      const written = tables.filter((table) => !own.has(table) && new RegExp(`(INTO|UPDATE|DELETE FROM) ${table}\\b`).test(source));
      if (written.length > 0 && !['edible-match.ts', 'menu-changes.ts'].includes(file)) expect(source, `${file} writes ${written.join(', ')}`).toContain('answersChanged(db)');
    }
  });
});

describe('a full day on the free database plan', () => {
  it('loads every menu and shows every page 150 times inside the rows allowed', async () => {
    const menus = new Map(await Promise.all(LOADED.map(async (key) => [key, await menuFrom(database.db, key, '2026-12-22')] as const)));
    await body('/api/deals');
    expect(await costOf('/api/deals')).toBeLessThan(20);
    let mostRead = 0;
    let mostWritten = 0;
    for (const [turn, day] of ['2026-12-22', '2026-12-23', '2026-12-24'].entries()) {
      for (const key of LOADED) {
        const menu = structuredClone(menus.get(key)!);
        menu.menu_date = day;
        menu.products = menu.products
          .filter((_, index) => turn === 0 || index % 40 !== turn)
          .map((product, index) => (turn > 0 && index % 15 === turn ? { ...product, list_price: (product.list_price as number) + turn, sale_price: null, on_promotion_flag: false } : product));
        menu.product_count = menu.products.length;
        rows.startAgain();
        await readMenu(rows.db, serving({ [`menu?store_id=${key}`]: menu }).fetch, FEED, key, day);
        mostRead = Math.max(mostRead, rows.read);
        mostWritten = Math.max(mostWritten, rows.written);
      }
    }
    expect(await costOf('/api/deals')).toBeGreaterThan(1000);
    let first = 0;
    let again = 0;
    for (const path of ADDRESSES) {
      if (path === '/') continue;
      first += await costOf(path);
      again += await costOf(path);
    }
    expect(ADDRESSES).toEqual(expect.arrayContaining(SAVED.filter((path) => !path.includes('?'))));
    const shown = await database.db.prepare('SELECT store_id AS store, listing_key AS product FROM tracked_products ORDER BY changes DESC, store_id LIMIT 1').first<{ store: number; product: string }>();
    const opened = await costOf(`/api/price-history/product?store=${shown!.store}&product=${encodeURIComponent(shown!.product)}`);
    const searched = await costOf('/api/price-history?store=1&search=gummies');
    const reloads = STORES_WITH_MENUS + 3;
    const day = STORES_WITH_MENUS * mostRead + reloads * first + VISITS_A_DAY * again + PRICE_LOOKUPS_A_DAY * (opened + searched);
    expect(mostRead).toBeLessThan(100_000);
    expect(day).toBeLessThan(ROWS_READ_A_DAY * 0.8);
    expect(STORES_WITH_MENUS * mostWritten).toBeLessThan(ROWS_WRITTEN_A_DAY * 0.9);
  }, 120_000);
});
