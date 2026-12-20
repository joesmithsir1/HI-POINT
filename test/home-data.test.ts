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
      ['CODES (Hampton Avenue)', 0.85],
      ['Key Missouri (Richmond Heights)', 0.9],
      ['Kind Goods (Hampton Avenue)', 1.59],
      ['Good Day Farm (Clayton)', 2.07],
      ['Good Day Farm (Central West End)', 2.31],
    ]);
  });

  it('shows each store its largest discounts first, at most five, and counts every single item on promotion', async () => {
    for (const store of report.stores) {
      expect(store.deals.length).toBeLessThanOrEqual(LIMITS.dealsPerStore);
      expect(store.deals.length).toBeGreaterThan(0);
      const percents = store.deals.map((deal) => deal.percentOff);
      expect(percents).toEqual([...percents].sort((a, b) => b - a));
      const counted = await database.db
        .prepare(
          `SELECT COUNT(*) AS total FROM promotions JOIN stores ON stores.id = promotions.store_id
           WHERE stores.name = ?1 AND promotions.is_single = 1 AND promotions.category_order < 5`,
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

  it('leaves out packs and bundles and categories outside flower, vape, pre-rolls, concentrates and edibles', async () => {
    const ids = report.stores.flatMap((store) => store.deals.map((deal) => deal.id));
    const rows = await database.db
      .prepare(`SELECT is_single AS single, category_order AS position FROM promotions WHERE id IN (${ids.join(',')})`)
      .all<{ single: number; position: number }>();
    expect(rows.results).toHaveLength(ids.length);
    for (const row of rows.results) {
      expect(row.single).toBe(1);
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
});

describe('site status', () => {
  it('reports each check with what it covers; news is not passing before any source has been read', async () => {
    const status = (await (await site.signedIn(token, '/api/status')).json()) as SiteStatus;
    expect(status).toEqual({
      checkedAt: site.now,
      database: { ok: true },
      menus: { ok: true, stores: 6, storesCaptured: 6, capturedOn: '2026-12-19' },
      facts: { ok: true, count: 52 },
      news: { ok: false, sources: 3, sourcesRead: 0, lastCheckedAt: null },
    });
  });

  it('reports the menus check failing when a store has no captured menu', async () => {
    await database.db.prepare("UPDATE stores SET menu_captured_on = NULL WHERE name = 'Key Missouri (Richmond Heights)'").run();
    try {
      const status = (await (await site.signedIn(token, '/api/status')).json()) as SiteStatus;
      expect(status.menus).toEqual({ ok: false, stores: 6, storesCaptured: 5, capturedOn: '2026-12-19' });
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
      facts: { ok: false, count: 0 },
      news: { ok: false, sources: 3, sourcesRead: 0, lastCheckedAt: null },
    });
  });
});
