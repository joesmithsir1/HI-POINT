import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { HousePromotion, HousePromotions, TodaysPromotions } from '../src/shared/api';
import { doorNow } from '../web/app/door';
import { FIT_CATEGORIES } from '../web/app/menu-fit';
import { largestCuts, offersToday, promotedCategories, promotionGroups } from '../web/app/todays-promotions';
import { centralMinute } from '../web/shared/central-time';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken } from './support/site';

let database: LocalDatabase;
let report: TodaysPromotions;
let offers: HousePromotion[];

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  const site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  const token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  report = await (await site.signedIn(token, '/api/todays-promotions')).json();
  offers = ((await (await site.signedIn(token, '/api/house-promotions')).json()) as HousePromotions).promotions;
});

afterAll(() => database.close());

describe('today’s promotions', () => {
  it('has every product marked as a promotion at every store, Hi-Pointe first', async () => {
    const { results } = await database.db.prepare('SELECT store_id AS id, COUNT(*) AS products FROM products WHERE on_promotion = 1 AND list_cents > promo_cents GROUP BY store_id').all<{ id: number; products: number }>();
    expect(results.length).toBe(6);
    for (const row of results) {
      const groups = promotionGroups(report.products, row.id, '');
      expect(groups.reduce((sum, group) => sum + group.products.length, 0)).toBe(row.products);
      for (const group of groups) for (const product of group.products) expect(Math.abs((1 - product.promo / product.list) * 100 - group.percent)).toBeLessThan(0.52);
    }
    expect(report.stores[0]!.isHiPointe).toBe(true);
    expect(report.stores).toHaveLength(8);
  });

  it('narrows to one category, with flower first', () => {
    const categories = promotedCategories(report, FIT_CATEGORIES);
    expect(categories.slice(0, 5)).toEqual([...FIT_CATEGORIES]);
    for (const group of promotionGroups(report.products, 4, 'Flower')) expect(group.category).toBe('Flower');
  });

  it('names the store with the largest discount in each category, beside Hi-Pointe’s own largest', async () => {
    const { results } = await database.db.prepare('SELECT category, MAX(percent_off) AS most, MAX(CASE WHEN store_id = 1 THEN percent_off END) AS own FROM promotions WHERE on_promotion = 1 AND list_cents > promo_cents GROUP BY category').all<{ category: string; most: number; own: number | null }>();
    const cuts = largestCuts(report.products, 1, FIT_CATEGORIES);
    expect(cuts.map((cut) => cut.category)).toEqual([...FIT_CATEGORIES]);
    for (const cut of cuts) {
      const row = results.find((each) => each.category === cut.category)!;
      expect([cut.best.percent, cut.ours?.percent ?? null]).toEqual([row.most, row.own]);
      expect(cut.best.products).toBe(report.products.filter((product) => product.category === cut.category && product.storeId === cut.best.storeId && product.percent === row.most).length);
    }
    expect(largestCuts(report.products.filter((product) => product.storeId !== 1), 1, ['Flower'])[0]!.ours).toBeNull();
  });

  it('says which of Hi-Pointe’s own offers are on, still to come and over', () => {
    const at = (weekday: number, hour: number) => offersToday(offers, weekday, hour * 60).timed.map((each) => [each.offer.name, each.when, each.on]);
    expect(at(0, 10)).toEqual([['Happy Hour', 'On until 11:59 AM', true], ['Solventless Sundays', 'All day', true]]);
    expect(at(0, 16)).toEqual([['Solventless Sundays', 'All day', true], ['Happy Hour', 'Ended at 11:59 AM', false]]);
    expect(at(1, 8)).toEqual([['Happy Hour', 'Starts at 9:00 AM', false]]);
    expect(offersToday(offers, 1, 0).always).toHaveLength(offers.length - 2);
  });

  it('opens from a button on Home, on a laptop and a phone', () => {
    expect(read('web/app/pages/Home.tsx')).toMatch(/Today’s promotions\s*<\/button>[\s\S]*\{promos && <TodaysPromotions onClose=/);
    expect(read('web/app/pages/PhoneHome.tsx')).toMatch(/onClick=\{\(\) => open\('promotions'\)\}[\s\S]*<Screen id="promotions"[^>]*>\s*<TodaysPromotions \/>/);
  });
});

describe('the hours today', () => {
  const hours = ['8:00 AM to 8:00 PM', '8:00 AM to 8:00 PM', '8:00 AM to 8:00 PM', '8:00 AM to 10:00 PM', '8:00 AM to 12:00 AM', 'Closed', '9:00 AM to 7:45 PM'];
  const at = (weekday: string, hour: number, from = hours) => doorNow(from, weekday, hour * 60);

  it('say whether the door is open and when that changes', () => {
    expect(at('Sunday', 12)).toEqual({ open: true, now: 'Open until 7:45 PM', today: '9 AM to 7:45 PM' });
    expect(at('Sunday', 7)).toEqual({ open: false, now: 'Opens at 9 AM', today: '9 AM to 7:45 PM' });
    expect(at('Monday', 21)).toEqual({ open: false, now: 'Closed. Opens tomorrow at 8 AM', today: '8 AM to 8 PM' });
    expect(at('Friday', 23)).toEqual({ open: true, now: 'Open until midnight', today: '8 AM to midnight' });
    expect(at('Saturday', 12)).toEqual({ open: false, now: 'Closed. Opens tomorrow at 9 AM', today: 'Closed today' });
    expect(at('Saturday', 1, hours.map((day, index) => (index === 4 ? '8:00 AM to 2:00 AM' : day)))).toMatchObject({ open: true, now: 'Open until 2 AM' });
    expect(doorNow(null, 'Friday', 600)).toBeNull();
  });

  it('use St. Louis time', () => {
    expect(centralMinute(Date.parse('2026-12-27T16:49:00-06:00') / 1000)).toBe(16 * 60 + 49);
  });

  it('are on the Hi-Pointe page and every competitor’s page', () => {
    expect(read('web/app/pages/CompanyPage.tsx').match(/<HoursToday \/>/g)).toHaveLength(2);
    expect(read('web/app/pages/StorePage.tsx')).toContain('<HoursToday storeId={store.id} />');
  });
});

describe('the date in the top bar', () => {
  it('shows at every width', () => {
    for (const sheet of ['shell', 'home-cards', 'phone']) expect(read(`web/app/styles/${sheet}.css`)).not.toMatch(/\.masthead-(?:date|clock)[^{}]*\{[^}]*display: none/);
  });
});
