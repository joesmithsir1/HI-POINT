import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { MenuFit } from '../src/shared/api';
import { brandsNotHere, homeId, kindGroups, lowGaps, mixRows, newBrand, productsAt, sellerCounts, sellersIn, shortKind, soldAt } from '../web/app/what-sells';
import { FIT_CATEGORIES, homeOf, menusAreOld, rivalsOf } from '../web/app/menu-fit';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken } from './support/site';

let database: LocalDatabase;
let fit: MenuFit;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  const site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  fit = await (await site.signedIn(sessionToken(await site.signIn('gm', 'correct-horse-battery')), '/api/menu-fit')).json();
});

afterAll(() => database.close());

describe('every type and size', () => {
  it('counts every product at every store once', async () => {
    const { results } = await database.db.prepare('SELECT store_id AS store, category, COUNT(*) AS products FROM products WHERE category_order < 5 AND list_cents > 0 GROUP BY store_id, category').all<{ store: number; category: string; products: number }>();
    expect(results.length).toBeGreaterThan(20);
    for (const row of results) {
      const counted = fit.kinds.filter((kind) => kind.category === row.category).reduce((sum, kind) => sum + productsAt(kind, row.store), 0);
      expect([row.store, row.category, counted]).toEqual([row.store, row.category, row.products]);
    }
  });

  it('shows the lowest and highest price of exactly that type and size', async () => {
    const row = fit.kinds.find((kind) => kind.kind === 'Cartridges, distillate' && kind.size === '1 g')!;
    for (const at of row.at) {
      const real = await database.db.prepare("SELECT COUNT(*) AS products, MIN(list_cents) AS low, MAX(list_cents) AS high FROM products WHERE store_id = ?1 AND form LIKE 'Cartridges%' AND extract_tier = 'Distillate' AND weight_or_size = '1 g'").bind(at.storeId).first<{ products: number; low: number; high: number }>();
      expect([at.products, Math.round(at.lowest * 100), Math.round(at.highest * 100)]).toEqual([real!.products, real!.low, real!.high]);
    }
  });

  it('lists every type a store has, even the ones Hi-Pointe does not', () => {
    const stores = [homeOf(fit)!, ...rivalsOf(fit)];
    for (const category of FIT_CATEGORIES) {
      const groups = kindGroups(fit, category, stores);
      expect(groups.flatMap((group) => group.rows)).toHaveLength(fit.kinds.filter((kind) => kind.category === category).length);
    }
    expect(kindGroups(fit, 'Flower', stores).map((group) => group.kind)).toContain('Ground / shake');
  });

  it('finds a lower start only on the same type and size, and not on a size whose sales are falling', () => {
    expect(lowGaps(fit, 'Vape', 1.25).map((gap) => gap.what).filter((what) => what.endsWith('0.5 g'))).toEqual([]);
    const own = fit.kinds.find((kind) => kind.kind === 'Cartridges, distillate' && kind.size === '1 g')!.at;
    expect(own.find((at) => at.storeId === homeId(fit))!.lowest).toBe(Math.min(...own.map((at) => at.lowest)));
  });
});

describe('what sells', () => {
  it('sets the share of the menu beside the share of sales', () => {
    const drinks = mixRows(fit, 'Edibles').find((row) => row.label === 'Drinks')!;
    expect([drinks.products, drinks.far, drinks.share]).toEqual([29, 'over', 0.05]);
    for (const category of ['Vape', 'Pre-Rolls', 'Edibles']) {
      for (const split of new Set(mixRows(fit, category).map((row) => row.split))) {
        const rows = mixRows(fit, category).filter((row) => row.split === split);
        expect(rows.reduce((sum, row) => sum + row.own, 0), `${category} ${split}`).toBeGreaterThan(0.95);
        expect(rows.reduce((sum, row) => sum + row.own, 0), `${category} ${split}`).toBeLessThanOrEqual(1.0001);
      }
    }
  });

  it('has ten best sellers in each category and finds them on the menus by brand, name and size', () => {
    for (const category of FIT_CATEGORIES) expect(sellersIn(fit, category).map((row) => row.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const here = fit.best.filter((row) => soldAt(row, homeId(fit)) !== null).map((row) => `${row.brand} ${row.product}`);
    expect(here.sort()).toEqual(['Amaze Cannabis Blueberry Clementine', 'Illicit Peaches & Dreams Nighttime', 'Robust FECO Syringe', 'Vivid Florida Kush', 'Vivid Florida Kush']);
    expect(sellerCounts(fit).at(-1)).toMatchObject({ sellers: 5, store: { isHiPointe: true } });
    for (const row of fit.best) expect(row.url).toMatch(/^https:\/\/www\.headset\.io\//);
  });

  it('names the brand behind the most best sellers that Hi-Pointe does not have', () => {
    const brand = newBrand(fit)!;
    expect([brand.brand, brand.sellers.length, brand.stores.length]).toEqual(['Sinse Cannabis', 18, 5]);
    const bought = structuredClone(fit);
    for (const row of bought.best.filter((each) => each.brand === 'Sinse Cannabis')) row.brandAt.push(homeId(fit));
    expect(newBrand(bought)?.brand).not.toBe('Sinse Cannabis');
    expect(brandsNotHere(fit, sellersIn(fit, 'Vape')).map((row) => row.brand)).toEqual(['Good Day Farm', 'CODES', 'Pinpoint', 'Amaze Cannabis']);
  });

  it('says when best sellers are a type Hi-Pointe has few of', () => {
    expect(shortKind(fit, 'Concentrates')).toEqual({ kind: 'RSO and FECO syringes', sold: 5, products: 3 });
    expect(shortKind(fit, 'Edibles')).toBeNull();
  });
});

describe('menus that stop coming in', () => {
  it('say so after two days', () => {
    expect(menusAreOld('2026-12-25', '2026-12-27')).toBe(false);
    expect(menusAreOld('2026-12-24', '2026-12-27')).toBe(true);
    expect(menusAreOld(null, '2026-12-27')).toBe(false);
  });
});
