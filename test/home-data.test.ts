import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LIMITS, type DealsReport, type SiteStatus } from '../src/shared/api';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
let database: LocalDatabase;
let site: TestSite;
let token: string;

beforeAll(async () => {
  database = await openLocalDatabase();
});

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', PASSWORD);
  token = sessionToken(await site.signIn('gm', PASSWORD));
});

describe("today's competitor promotions", () => {
  let report: DealsReport;

  beforeEach(async () => {
    report = (await (await site.signedIn(token, '/api/deals')).json()) as DealsReport;
  });

  it('lists the five competitors nearest first, without Hi-Pointe, with the date the menus were captured', () => {
    expect(report.capturedOn).toBe('2026-12-19');
    expect(report.stores.map((store) => [store.store, store.milesFromHiPointe])).toEqual([
      ['CODES (Hampton Avenue)', 0.97],
      ['Kind Goods (Hampton Avenue)', 1.77],
      ['Good Day Farm (Clayton)', 1.91],
      ['Key Missouri (Richmond Heights)', 2.2],
      ['Good Day Farm (Central West End)', 2.37],
    ]);
  });

  it('shows each store its largest discounts first, at most five, and counts every single item and edible package on promotion', async () => {
    for (const store of report.stores) {
      expect(store.deals.length).toBeLessThanOrEqual(LIMITS.dealsPerStore);
      expect(store.deals.length).toBeGreaterThan(0);
      const percents = store.deals.map((deal) => deal.percentOff);
      expect(percents).toEqual([...percents].sort((a, b) => b - a));
      const counted = await database.db
        .prepare(
          `SELECT COUNT(*) AS total FROM promotions JOIN stores ON stores.id = promotions.store_id
           WHERE stores.name = ?1 AND (promotions.is_single = 1 OR promotions.category = 'Edibles') AND promotions.category_order < 5`,
        )
        .bind(store.store)
        .first<{ total: number }>();
      expect(store.singleItemsOnPromotion).toBe(counted!.total);
    }
    expect(report.stores[0]!.deals[0]).toMatchObject({
      category: 'Flower',
      brand: 'Ice VII',
      formWeight: 'Infused flower, 3.5 g',
      listPrice: 75,
      promoPrice: 37.5,
      percentOff: 50,
      outTheDoorAdultUse: 44.5,
      outTheDoorMedical: 42.63,
    });
  });

  it('leaves out packs and bundles, except edible packages, and categories outside flower, vape, pre-rolls, concentrates and edibles', async () => {
    const ids = report.stores.flatMap((store) => store.deals.map((deal) => deal.id));
    const rows = await database.db
      .prepare(`SELECT is_single AS single, category_order AS position FROM promotions WHERE id IN (${ids.join(',')})`)
      .all<{ single: number; position: number }>();
    expect(rows.results).toHaveLength(ids.length);
    for (const row of rows.results) {
      expect(row.single === 1 || row.position === 4).toBe(true);
      expect(row.position).toBeLessThan(5);
    }
    for (const store of report.stores) {
      for (const deal of store.deals) {
        expect(['Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles']).toContain(deal.category);
        expect(deal.promoPrice).toBeLessThan(deal.listPrice);
        expect(deal.outTheDoorMedical).toBeLessThan(deal.outTheDoorAdultUse);
        expect(deal.formWeight.startsWith('(')).toBe(false);
      }
    }
  });

  it('counts for each store the products it lists, the products on promotion, its largest discount and the promoted items Hi-Pointe also carries', async () => {
    expect(report.hiPointe).toEqual({ productsListed: 977, productsOnPromotion: 97, productsOnOtherSale: null, menuAsOf: '2026-12-19' });
    expect(report.stores.map((store) => [store.productsOnPromotion, store.productsListed, store.deepestPercentOff, store.alsoAtHiPointe])).toEqual([
      [104, 1401, 50, 33],
      [262, 1092, 50, 55],
      [53, 1295, 50, 9],
      [369, 817, 33, 23],
      [24, 1311, 30, 7],
    ]);
    for (const store of report.stores) {
      const counted = await database.db
        .prepare(
          `SELECT COUNT(*) AS listed, COUNT(promo_cents) AS promoted FROM products
           WHERE store_id = (SELECT id FROM stores WHERE name = ?1)`,
        )
        .bind(store.store)
        .first<{ listed: number; promoted: number }>();
      expect([store.productsListed, store.productsOnPromotion]).toEqual([counted!.listed, counted!.promoted]);
      expect(store.deepestPercentOff).toBe(store.deals[0]!.percentOff);
    }
    expect(report.carriedTotal).toBe(report.stores.reduce((total, store) => total + store.alsoAtHiPointe, 0));
    expect(report.carriedTotal).toBe(127);
  });

  it('counts the promotions with no sale price at Hi-Pointe, and the ones priced under its sale price, worked out here a second way', async () => {
    interface Row { store: string; home: number; category: string; brand: string; form: string; weight: string; tier: string; grade: string; infused: number | null; thc: string; list: number; promo: number | null; single: number; agrees: number }
    const { results } = await database.db
      .prepare(
        `SELECT stores.name AS store, is_hi_pointe AS home, category, LOWER(brand) AS brand, form, weight_or_size AS weight, extract_tier AS tier, flower_grade AS grade, infused, edible_match AS thc, list_cents AS list, promo_cents AS promo, is_single AS single, weight_agrees AS agrees
         FROM products JOIN stores ON stores.id = products.store_id WHERE category_order < 5 AND weight_agrees = 1 AND TRIM(brand) <> ''`,
      )
      .all<Row>();
    const usable = results.filter((row) => (row.category === 'Edibles' ? row.thc !== '' : row.single === 1));
    const key = (row: Row): string => JSON.stringify([row.category, row.brand, row.category === 'Edibles' ? row.thc : [row.form, row.weight], row.tier, row.grade, row.infused]);
    const ours = new Map<string, number[]>();
    for (const row of usable.filter((each) => each.home === 1)) ours.set(key(row), [...(ours.get(key(row)) ?? []), ...(row.promo === null ? [] : [row.promo])]);
    for (const store of report.stores) {
      const shared = usable.filter((row) => row.store === store.store && row.promo !== null && row.list > row.promo && ours.has(key(row)));
      const none = shared.filter((row) => ours.get(key(row))!.length === 0).length;
      const lower = shared.filter((row) => ours.get(key(row))!.length > 0 && Math.min(...ours.get(key(row))!) > row.promo!).length;
      expect([store.store, store.alsoAtHiPointe, store.noSaleAtHiPointe, store.lowerThanHiPointeSale]).toEqual([store.store, shared.length, none, lower]);
    }
    expect(report.stores.reduce((sum, store) => sum + store.noSaleAtHiPointe, 0)).toBeGreaterThan(0);
  });

  it('lists the largest discounts across all five competitors, largest first, single items in the five main categories only', async () => {
    expect(report.largest).toHaveLength(LIMITS.largestDeals);
    const percents = report.largest.map((deal) => deal.percentOff);
    expect(percents).toEqual([...percents].sort((a, b) => b - a));
    const names = report.stores.map((store) => store.store);
    for (const deal of report.largest) {
      expect(names).toContain(deal.store);
      expect(['Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles']).toContain(deal.category);
      expect(deal.promoPrice).toBeLessThan(deal.listPrice);
      expect(deal.percentOff).toBe(Math.round(((deal.listPrice - deal.promoPrice) / deal.listPrice) * 100));
      const row = await database.db.prepare('SELECT is_single AS single, category_order AS position FROM products WHERE id = ?1').bind(deal.id).first<{ single: number; position: number }>();
      expect(row!.single === 1 || row!.position === 4).toBe(true);
      expect(row!.position).toBeLessThan(5);
    }
    expect(report.largest[0]!.percentOff).toBe(Math.max(...report.stores.map((store) => store.deepestPercentOff)));
  });

  it('matches a competitor promotion to Hi-Pointe only on the same brand, category, form, weight, extract tier and flower grade', async () => {
    expect(report.carried).toHaveLength(LIMITS.carriedDeals);
    for (const deal of report.carried) {
      const theirs = await database.db
        .prepare('SELECT category, brand, form, weight_or_size AS weight, extract_tier AS tier, flower_grade AS grade, edible_match AS thc FROM products WHERE id = ?1')
        .bind(deal.id)
        .first<{ category: string; brand: string; form: string; weight: string; tier: string; grade: string; thc: string }>();
      const ours = await database.db
        .prepare(
          `SELECT list_cents AS list, promo_cents AS promo FROM products
           WHERE store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) AND category = ?1 AND lower(brand) = lower(?2) AND extract_tier = ?5 AND flower_grade = ?6 AND weight_agrees = 1
             AND CASE WHEN category = 'Edibles' THEN edible_match = ?7 AND ?7 <> '' ELSE is_single = 1 AND form = ?3 AND weight_or_size = ?4 END`,
        )
        .bind(theirs!.category, theirs!.brand, theirs!.form, theirs!.weight, theirs!.tier, theirs!.grade, theirs!.thc)
        .all<{ list: number; promo: number | null }>();
      expect(ours.results.length).toBeGreaterThan(0);
      expect(deal.hiPointeProducts).toBe(ours.results.length);
      const distinct = (values: Array<number | null>): number[] =>
        [...new Set(values.filter((value): value is number => value !== null))].sort((a, b) => a - b).map((value) => value / 100);
      expect(deal.hiPointeListPrices).toEqual(distinct(ours.results.map((row) => row.list)));
      expect(deal.hiPointePromoPrices).toEqual(distinct(ours.results.map((row) => row.promo)));
    }
  });

  it('does not treat two products with no brand as the same product, and never matches a pack to a single item', async () => {
    const stores = await database.db.prepare('SELECT id, is_hi_pointe AS home FROM stores ORDER BY miles_from_hi_pointe').all<{ id: number; home: number }>();
    const home = stores.results.find((store) => store.home === 1)!.id;
    const other = stores.results.find((store) => store.home === 0)!.id;
    const add = (id: number, store: number, brand: string, single: number, promo: number | null) =>
      database.db
        .prepare(
          `INSERT INTO products (id, store_id, captured_on, category, category_order, form, weight_or_size, extract_tier, flower_grade, brand, product_name,
             strain_type, thc_unit, is_single, list_cents, promo_cents, list_out_the_door_adult_use_cents, list_out_the_door_medical_cents,
             promo_out_the_door_adult_use_cents, promo_out_the_door_medical_cents, on_promotion, edible_match)
           VALUES (?1, ?2, '2026-12-19', 'Concentrates', 3, 'Test form', '7 g', '', '', ?3, 'Test product', '', '', ?4, 10000, ?5, 11000, 10400, ?6, ?7, ?5 IS NOT NULL, '')`,
        )
        .bind(id, store, brand, single, promo, promo === null ? null : 1100, promo === null ? null : 1040);
    try {
      await database.db.batch([
        add(9000001, home, '', 1, null),
        add(9000002, other, '', 1, 1000),
        add(9000003, home, 'Test brand', 0, null),
        add(9000004, other, 'Test brand', 1, 2000),
      ]);
      const added = (await (await site.signedIn(token, '/api/deals')).json()) as DealsReport;
      expect(added.largest[0]).toMatchObject({ id: 9000002, percentOff: 90, formWeight: 'Test form, 7 g' });
      expect(added.largest[1]).toMatchObject({ id: 9000004, percentOff: 80 });
      expect(added.carriedTotal).toBe(report.carriedTotal);
      expect(added.carried.map((deal) => deal.id)).not.toContain(9000002);
      expect(added.carried.map((deal) => deal.id)).not.toContain(9000004);
      await database.db.prepare(`UPDATE products SET is_single = 1 WHERE id = 9000003`).run();
      const matched = (await (await site.signedIn(token, '/api/deals')).json()) as DealsReport;
      expect(matched.carriedTotal).toBe(report.carriedTotal + 1);
      expect(matched.carried[0]).toMatchObject({ id: 9000004, hiPointeProducts: 1, hiPointeListPrices: [100], hiPointePromoPrices: [] });
    } finally {
      await database.db.prepare('DELETE FROM products WHERE id >= 9000001').run();
    }
  });
});

describe('site status', () => {
  it('reports each check with what it covers; news is not passing before any source has been read', async () => {
    const status = (await (await site.signedIn(token, '/api/status')).json()) as SiteStatus;
    expect(status).toEqual({
      checkedAt: site.now,
      database: { ok: true },
      menus: { ok: true, stores: 8, storesCaptured: 6, capturedOn: '2026-12-19' },
      news: { ok: false, sources: 3, sourcesRead: 0, lastCheckedAt: null },
      daily: { ok: true, tried: 0, current: 0 },
    });
  });

  it('reports the menus check failing when a store has no captured menu', async () => {
    await database.db.prepare("UPDATE stores SET menu_captured_on = NULL WHERE name = 'Key Missouri (Richmond Heights)'").run();
    try {
      const status = (await (await site.signedIn(token, '/api/status')).json()) as SiteStatus;
      expect(status.menus).toEqual({ ok: false, stores: 8, storesCaptured: 5, capturedOn: '2026-12-19' });
      expect(status.database.ok).toBe(true);
    } finally {
      await database.db.prepare("UPDATE stores SET menu_captured_on = '2026-12-19' WHERE name = 'Key Missouri (Richmond Heights)'").run();
    }
  });

  it('reports the database check failing when the database does not answer', async () => {
    const broken = {
      prepare: () => ({ bind: () => ({}) }),
      batch: () => Promise.reject(new Error('database unavailable')),
    } as unknown as D1Database;
    const { readStatus } = await import('../src/worker/status');
    const status = (await (await readStatus(broken, 5)).json()) as SiteStatus;
    expect(status).toEqual({
      checkedAt: 5,
      database: { ok: false },
      menus: { ok: false, stores: 0, storesCaptured: 0, capturedOn: null },
      news: { ok: false, sources: 3, sourcesRead: 0, lastCheckedAt: null },
      daily: { ok: false, tried: 0, current: 0 },
    });
  });
});
