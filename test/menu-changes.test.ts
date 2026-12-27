import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { MenuChanges } from '../src/shared/api';
import { CHANGE_DAYS, readMenuChanges } from '../src/worker/menu-changes';
import { readMenu } from '../src/worker/menu-reads';
import { ALL_STORES, changeAnswer, changeCount, changesShown, firstGroup, totalChanges } from '../web/app/menu-changes';
import { openLocalDatabase, type LocalDatabase } from './support/local-database';
import { FEED, serving, type FeedProduct } from './support/menus';

let database: LocalDatabase;
let db: D1Database;

const flower = (id: string, name: string, price: number, sale: number | null = null, change: FeedProduct = {}): FeedProduct => ({
  listing_id: id,
  category: 'Flower',
  form: 'Whole flower',
  form_weight: 'Whole flower, 3.5 g',
  weight_or_size: '3.5 g',
  extract_tier: '',
  flower_grade: 'Whole flower',
  infused: null,
  oil_type: null,
  brand: 'Test Brand',
  product_name: name,
  strain: name,
  strain_type: 'Hybrid',
  thc: 25,
  thc_unit: '%',
  single: true,
  pack_count: null,
  list_price: price,
  sale_price: sale,
  on_promotion_flag: sale !== null,
  ...change,
});

const read = (key: string, date: string, products: FeedProduct[]): Promise<void> =>
  readMenu(db, serving({ [`menu?store_id=${key}`]: { store_id: key, menu_date: date, product_count: products.length, products } }).fetch, FEED, key, date);
const changes = async (days: 'newest' | 'all' = 'newest'): Promise<MenuChanges> => (await readMenuChanges(db, days)).json();
const listed = async (store = 'SWADE (Delmar)', days: 'newest' | 'all' = 'newest') =>
  (await changes(days)).changes.filter((row) => row.store === store).map((row) => [row.productName, row.kind, row.before, row.now]).sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1])));

const steady = Array.from({ length: 8 }, (_, index) => flower(`steady-${index}`, `Steady ${index}`, 30));

const FIRST = [
  flower('a', 'Cut', 40),
  flower('b', 'Raised', 40),
  flower('c', 'Goes on sale', 40),
  flower('d', 'Deeper sale', 40, 30),
  flower('e', 'Sale over', 40, 30),
  flower('f', 'Leaves', 40),
  flower('g', 'Relisted', 40),
  flower('h', 'Relisted for less', 40),
  flower('i', 'Cut and on sale', 40),
  ...steady,
];
const SECOND = [
  flower('a', 'Cut', 32),
  flower('b', 'Raised', 45),
  flower('c', 'Goes on sale', 40, 28),
  flower('d', 'Deeper sale', 40, 20),
  flower('e', 'Sale over', 40),
  flower('g2', 'Relisted', 40),
  flower('h2', 'Relisted for less', 35),
  flower('i', 'Cut and on sale', 36, 30),
  flower('j', 'Arrives', 50, 45),
  ...steady,
];
const EXPECTED = [
  ['Arrives', 'new', null, 45],
  ['Cut', 'lower', 40, 32],
  ['Cut and on sale', 'lower', 40, 36],
  ['Cut and on sale', 'sale-started', null, 30],
  ['Deeper sale', 'sale-changed', 30, 20],
  ['Goes on sale', 'sale-started', null, 28],
  ['Leaves', 'gone', null, null],
  ['Raised', 'higher', 40, 45],
  ['Relisted for less', 'lower', 40, 35],
  ['Sale over', 'sale-ended', 30, null],
];

beforeAll(async () => {
  database = await openLocalDatabase();
  db = database.db;
  await db.prepare('DELETE FROM products WHERE store_id = 1').run();
});

afterAll(async () => {
  await database.close();
});

describe('what changed on the menus', () => {
  it('says nothing changed on the first menu', async () => {
    await read('hi-pointe', '2026-12-23', [flower('hp', 'House', 38), flower('hp2', 'House deli', 42), ...steady]);
    await read('swade-delmar', '2026-12-23', FIRST);
    const report = await changes();
    expect(report.changes).toEqual([]);
    expect(report.stores.every((store) => store.since === null)).toBe(true);
    expect(report.stores.map((store) => store.store)).not.toContain('Root 66 (Dogtown)');
  });

  it('sorts every difference on the second menu into its own kind, list and sale prices apart', async () => {
    await read('swade-delmar', '2026-12-24', SECOND);
    expect(await listed()).toEqual(EXPECTED);
    expect((await changes()).stores.find((store) => store.store === 'SWADE (Delmar)')).toMatchObject({ menuAsOf: '2026-12-24', since: '2026-12-23' });
  });

  it('gives the same answer when the same day is read twice', async () => {
    await read('swade-delmar', '2026-12-24', SECOND);
    expect(await listed()).toEqual(EXPECTED);
    expect((await changes()).stores.find((store) => store.store === 'SWADE (Delmar)')!.since).toBe('2026-12-23');
  });

  it('sets each change beside the lowest list price at Hi-Pointe for the same brand, form and weight', async () => {
    const rows = (await changes()).changes;
    expect(rows.find((row) => row.productName === 'Cut')!.hiPointeListPrice).toBe(30);
    await read('swade-delmar', '2026-12-24', SECOND.map((row) => (row.listing_id === 'a' ? { ...row, brand: 'Elsewhere' } : row.listing_id === 'b' ? { ...row, form_weight: 'Whole flower, 7 g', weight_or_size: '7 g' } : row)));
    const after = (await changes()).changes;
    expect(after.filter((row) => ['Cut', 'Raised'].includes(row.productName)).map((row) => row.hiPointeListPrice)).toEqual([null, null]);
  });

  it('shows a product that comes back, only the newest menu unless asked, and drops days that are too old', async () => {
    await read('swade-delmar', '2026-12-25', [...SECOND, flower('f', 'Leaves', 40)]);
    expect((await listed()).find(([name]) => name === 'Leaves')).toEqual(['Leaves', 'back', null, null]);
    expect((await changes()).changes.every((row) => row.onDate === '2026-12-25')).toBe(true);
    expect((await changes()).stores.flatMap((store) => store.counts).reduce((sum, row) => sum + row.products, 0)).toBe((await changes()).changes.length);
    expect((await listed('SWADE (Delmar)', 'all')).filter(([name]) => name === 'Leaves').map((row) => row[1])).toEqual(['back', 'gone']);
    await read('swade-delmar', '2027-01-08', [...SECOND, flower('f', 'Leaves', 39)]);
    const days = (await db.prepare('SELECT DISTINCT on_date AS day FROM menu_changes ORDER BY 1').all<{ day: string }>()).results.map((row) => row.day);
    expect(days).toEqual(['2026-12-25', '2027-01-08'].filter((day) => Date.parse(day) > Date.parse('2027-01-08') - CHANGE_DAYS * 86_400_000));
  });
});

describe('the changes on Competitors', () => {
  const report: MenuChanges = {
    days: 14,
    stores: [
      { store: 'CODES', isHiPointe: false, milesFromHiPointe: 1, menuAsOf: '2026-12-24', since: '2026-12-23', counts: [{ kind: 'lower', products: 3, alsoHere: 1 }, { kind: 'new', products: 2, alsoHere: 0 }, { kind: 'back', products: 1, alsoHere: 1 }] },
      { store: 'Hi-Pointe Cannabis', isHiPointe: true, milesFromHiPointe: 0, menuAsOf: '2026-12-24', since: '2026-12-23', counts: [{ kind: 'lower', products: 9, alsoHere: 0 }] },
    ],
    changes: [
      { id: 1, store: 'CODES', onDate: '2026-12-24', kind: 'lower', category: 'Flower', brand: 'B', productName: 'Small cut', formWeight: '3.5 g', before: 40, now: 38, listPrice: 38, hiPointeListPrice: 42 },
      { id: 2, store: 'CODES', onDate: '2026-12-24', kind: 'lower', category: 'Flower', brand: 'B', productName: 'Large cut', formWeight: '28 g', before: 200, now: 150, listPrice: 150, hiPointeListPrice: 180 },
      { id: 3, store: 'CODES', onDate: '2026-12-24', kind: 'lower', category: 'Flower', brand: 'B', productName: 'Not carried', formWeight: '28 g', before: 200, now: 100, listPrice: 100, hiPointeListPrice: null },
      { id: 4, store: 'Hi-Pointe Cannabis', onDate: '2026-12-24', kind: 'lower', category: 'Flower', brand: 'B', productName: 'Ours', formWeight: '28 g', before: 200, now: 90, listPrice: 90, hiPointeListPrice: null },
    ],
  };

  it('count the competitors together, and Hi-Pointe on its own', () => {
    expect([changeCount(report, 'lower', ALL_STORES, false), changeCount(report, 'lower', ALL_STORES, true), changeCount(report, 'lower', 'Hi-Pointe Cannabis', false), changeCount(report, 'new', 'CODES', false)]).toEqual([3, 1, 9, 3]);
    expect([totalChanges(report, false), totalChanges(report, true)]).toEqual([6, 2]);
    expect(changesShown(report, 'lower', ALL_STORES, false).map((row) => row.productName)).toEqual(['Small cut', 'Large cut', 'Not carried']);
    expect(changesShown(report, 'lower', 'Hi-Pointe Cannabis', false).map((row) => row.productName)).toEqual(['Ours']);
    expect([firstGroup(report, 'CODES', false), firstGroup({ ...report, stores: [] }, ALL_STORES, false)]).toEqual(['lower', 'lower']);
  });

  it('open on the cuts that go below Hi-Pointe’s price, the widest first', () => {
    const answer = changeAnswer(report, []);
    expect(answer.text).toBe('2 new price cuts nearby are below Hi-Pointe’s price.');
    expect(answer.cuts.map((row) => row.productName)).toEqual(['Large cut']);
    const higher = report.changes.map((row) => ({ ...row, hiPointeListPrice: row.hiPointeListPrice === null ? null : 20 }));
    expect(changeAnswer({ ...report, changes: higher }, [])).toEqual({ text: 'No new price cut nearby is below Hi-Pointe’s price.', cuts: [] });
    expect(changeAnswer({ ...report, changes: report.changes.slice(0, 1) }, []).text).toBe('1 new price cut nearby is below Hi-Pointe’s price.');
    const whole = report.changes.map((row) => ({ ...row, formWeight: 'Whole flower, 28 g' }));
    expect(changeAnswer({ ...report, changes: whole }, [{ grams: 28, off: 0.2 }]).cuts).toEqual([]);
  });
});
