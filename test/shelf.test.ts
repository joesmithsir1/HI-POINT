import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LIMITS, type MenuPage, type PromotionPage, type StoreSummary } from '../src/shared/api';
import { menuKey, plainName, titleOf } from '../src/shared/product-key';
import { menuShelf, priceOn, promotionShelf } from '../web/app/shelf';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let token = '';
let stores: StoreSummary[];

const get = async <T>(path: string): Promise<T> => (await site.signedIn(token, path)).json() as Promise<T>;
async function everyPage<T extends { total: number; page: number; pageSize: number }>(path: string): Promise<T[]> {
  const first = await get<T>(`${path}&page=1`);
  const rest = Math.ceil(first.total / first.pageSize) - 1;
  return [first, ...(await Promise.all(Array.from({ length: Math.max(0, rest) }, (_, index) => get<T>(`${path}&page=${index + 2}`))))];
}

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  stores = (await get<StoreSummary[]>('/api/stores')).filter((store) => store.menuCapturedOn !== null);
});

afterAll(() => database.close());

describe('the product lists', () => {
  it('hold every row of every menu once, with all the sizes of a product on one page', async () => {
    expect(stores.length).toBe(6);
    for (const store of stores) {
      const pages = await everyPage<MenuPage>(`/api/stores/${store.id}/menu?by=product&size=${LIMITS.exportPageSize}`);
      const rows = pages.flatMap((page) => page.products);
      expect(rows).toHaveLength(store.productsListed);
      expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
      const seen = pages.map((page) => new Set(page.products.map(menuKey)));
      expect(seen.reduce((sum, keys) => sum + keys.size, 0)).toBe(new Set(rows.map(menuKey)).size);
      expect(pages[0]!.total).toBe(new Set(rows.map(menuKey)).size);
    }
  });

  it('put Hi-Pointe’s weights of one strain side by side, smallest first', async () => {
    const page = await get<MenuPage>('/api/stores/1/menu?by=product&category=Flower');
    const shelf = menuShelf(page.products);
    expect(page.total).toBeLessThan(120);
    expect(shelf[0]).toMatchObject({ name: 'Amaze - Cap Junky - Deli Flower', category: 'Flower' });
    expect(shelf[0]!.sizes.map((size) => size.size)).toEqual(['1 g', '2 g', '3.5 g', '7 g', '14 g', '28 g', '56 g', '84 g']);
  });

  it('do the same for what is on sale, the largest discount first', async () => {
    for (const store of stores) {
      const pages = await everyPage<PromotionPage>(`/api/stores/${store.id}/promotions?by=product&category=Flower&size=${LIMITS.exportPageSize}`);
      const all = await everyPage<PromotionPage>(`/api/stores/${store.id}/promotions?category=Flower&size=${LIMITS.exportPageSize}`);
      expect(pages.flatMap((page) => page.promotions.map((row) => row.id)).sort()).toEqual(all.flatMap((page) => page.promotions.map((row) => row.id)).sort());
      const most = pages.flatMap((page) => promotionShelf(page.promotions)).map((product) => Math.max(...product.sizes.map((size) => size.percent!)));
      expect(most).toEqual([...most].sort((a, b) => b - a));
    }
  });

  it('show the same price with tax that the menu does', async () => {
    const store = stores.find((each) => each.isHiPointe)!;
    const page = await get<MenuPage>('/api/stores/1/menu?by=product');
    for (const row of page.products) {
      expect(priceOn('list', row.listPrice, store)).toBe(row.listPrice);
      expect(priceOn('adultUse', row.listPrice, store)).toBeCloseTo(row.listOutTheDoorAdultUse, 2);
      expect(priceOn('medical', row.listPrice, store)).toBeCloseTo(row.listOutTheDoorMedical, 2);
    }
  });

  it('take the weight out of a name, keep a dose or a pack, and say the brand once', () => {
    expect(plainName('Robust: Flower | California Raisins #2 | 3.5g')).toBe('Robust: Flower | California Raisins #2');
    expect(plainName('JOOS - CART DISTILLATE - 1G - SOUR DIESEL')).toBe('JOOS - CART DISTILLATE - SOUR DIESEL');
    for (const kept of ['GDF: Pre-Roll | Mellowz #17 | 0.7g 5ct', 'Smokiez: Gummies | 1000mg | 20pk', '1g']) expect(plainName(kept)).toBe(kept);
    expect(titleOf('Amaze Cannabis', 'Amaze - Cap Junky - 3.5g')).toBe('Amaze - Cap Junky');
    expect(titleOf('Vivid', 'COLLARD GREENS || DELI STYLE')).toBe('Vivid, COLLARD GREENS, DELI STYLE');
    expect(titleOf('', 'House Eighth')).toBe('House Eighth');
  });
});
