import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LIMITS, type MenuPage, type PricePointCategory, type PromotionPage, type StoreSummary } from '../src/shared/api';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let token: string;
let stores: StoreSummary[];

async function get<T>(path: string): Promise<T> {
  const response = await site.signedIn(token, path);
  expect([path, response.status]).toEqual([path, 200]);
  return response.json();
}

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  stores = await get<StoreSummary[]>('/api/stores');
});

afterAll(async () => {
  await database.close();
});

const store = (name: string): StoreSummary => stores.find((candidate) => candidate.name === name)!;

describe('stores', () => {
  it('lists Hi-Pointe and its seven competitors nearest first, with every product counted', () => {
    expect(stores.map((candidate) => [candidate.name, candidate.productsListed, candidate.productsOnPromotion])).toEqual([
      ['Hi-Pointe Cannabis', 977, 97],
      ['CODES (Hampton Avenue)', 1401, 104],
      ['Root 66 (Dogtown)', 0, 0],
      ['SWADE (Delmar)', 0, 0],
      ['Kind Goods (Hampton Avenue)', 1092, 262],
      ['Good Day Farm (Clayton)', 1295, 53],
      ['Key Missouri (Richmond Heights)', 817, 369],
      ['Good Day Farm (Central West End)', 1311, 24],
    ]);
    expect(stores.reduce((total, candidate) => total + candidate.productsListed, 0)).toBe(6893);
    expect(stores.filter((candidate) => candidate.isHiPointe).map((candidate) => candidate.name)).toEqual(['Hi-Pointe Cannabis']);
  });

  it('orders categories Flower, Vape, Pre-Rolls, Concentrates, Edibles, then the rest', () => {
    for (const candidate of stores.filter((each) => each.menuCapturedOn !== null)) {
      expect(candidate.categories.slice(0, 5).map((row) => row.category)).toEqual(['Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles']);
      expect(candidate.categories.reduce((total, row) => total + row.products, 0)).toBe(candidate.productsListed);
    }
  });

  it('carries each store its own tax rates', () => {
    expect(store('Hi-Pointe Cannabis')).toMatchObject({ taxArea: 'St. Louis City', adultUseTaxRate: 0.18679, medicalTaxRate: 0.13679 });
    expect(store('Key Missouri (Richmond Heights)')).toMatchObject({ taxArea: 'Richmond Heights', adultUseTaxRate: 0.18488, medicalTaxRate: 0.13488 });
    expect(store('Good Day Farm (Clayton)')).toMatchObject({ taxArea: 'Clayton', adultUseTaxRate: 0.18488, medicalTaxRate: 0.13488, hasDelivery: true });
  });
});

describe('price points', () => {
  it('show every distinct price at each exact form and weight, with the number of products at it, list and promotional apart', async () => {
    const categories = await get<PricePointCategory[]>(`/api/stores/${store('Hi-Pointe Cannabis').id}/price-points`);
    expect(categories.slice(0, 5).map((category) => category.category)).toEqual(['Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles']);
    const eighths = categories[0]!.groups.find((group) => group.formWeight === 'Whole flower, 3.5 g')!;
    const stored = await database.db
      .prepare(
        `SELECT is_promotional AS promotional, price_cents AS cents, product_count AS products FROM price_points
         WHERE store_id = ?1 AND form_weight = 'Whole flower, 3.5 g' ORDER BY is_promotional, price_cents`,
      )
      .bind(store('Hi-Pointe Cannabis').id)
      .all<{ promotional: number; cents: number; products: number }>();
    expect(eighths.list.map((point) => [point.price, point.products])).toEqual(
      stored.results.filter((row) => row.promotional === 0).map((row) => [row.cents / 100, row.products]),
    );
    expect(eighths.promotional.map((point) => [point.price, point.products])).toEqual(
      stored.results.filter((row) => row.promotional === 1).map((row) => [row.cents / 100, row.products]),
    );
    expect(eighths.list.length).toBeGreaterThan(3);
    expect(eighths.list.find((point) => point.price === 20)).toEqual({ price: 20, outTheDoorAdultUse: 23.74, outTheDoorMedical: 22.74, products: 2 });
  });

  it('order the forms by how many products they hold, and the weights of a form from smallest to largest', async () => {
    const categories = await get<PricePointCategory[]>(`/api/stores/${store('Hi-Pointe Cannabis').id}/price-points`);
    const flower = categories[0]!.groups.map((group) => group.formWeight);
    expect(flower.slice(0, 6)).toEqual(['Whole flower, 1 g', 'Whole flower, 2 g', 'Whole flower, 3.5 g', 'Whole flower, 7 g', 'Whole flower, 14 g', 'Whole flower, 28 g']);
    const preRolls = categories[2]!.groups.map((group) => group.formWeight);
    const infused = preRolls.filter((label) => label.startsWith('Single pre-roll') && label.endsWith(', infused'));
    const grams = infused.map((label) => Number(/, ([0-9.]+) g/.exec(label)![1]));
    expect(grams).toEqual([...grams].sort((a, b) => a - b));
    expect(preRolls.indexOf(infused.at(-1)!) - preRolls.indexOf(infused[0]!)).toBe(infused.length - 1);
  });

  it('return all 1,525 price points across the six stores, and no raw data values as labels', async () => {
    let total = 0;
    for (const candidate of stores) {
      for (const category of await get<PricePointCategory[]>(`/api/stores/${candidate.id}/price-points`)) {
        for (const group of category.groups) {
          total += group.list.length + group.promotional.length;
          expect(group.formWeight.startsWith('(')).toBe(false);
        }
      }
    }
    expect(total).toBe(1525);
  });

  it('use the store tax rates for out-the-door prices', async () => {
    const categories = await get<PricePointCategory[]>(`/api/stores/${store('Key Missouri (Richmond Heights)').id}/price-points`);
    const point = categories[0]!.groups[0]!.list[0]!;
    expect(point.outTheDoorAdultUse).toBe(Math.round(point.price * 100 * 1.18488) / 100);
    expect(point.outTheDoorMedical).toBe(Math.round(point.price * 100 * 1.13488) / 100);
  });
});

describe('menu', () => {
  it('pages through every product of a store, 30 at a time, in category order', async () => {
    const id = store('Hi-Pointe Cannabis').id;
    const first = await get<MenuPage>(`/api/stores/${id}/menu`);
    expect(first).toMatchObject({ total: 977, page: 1, pageSize: LIMITS.pageSize });
    expect(first.products).toHaveLength(30);
    expect(first.products[0]!.category).toBe('Flower');
    const last = await get<MenuPage>(`/api/stores/${id}/menu?page=33`);
    expect(last.products).toHaveLength(977 - 32 * 30);
    expect((await get<MenuPage>(`/api/stores/${id}/menu?page=34`)).products).toEqual([]);
  });

  it('can be read 100 at a time for an export and 12 at a time on a phone, in the same order, and in no other size', async () => {
    const id = store('Hi-Pointe Cannabis').id;
    const small = [1, 2, 3, 4].map((page) => get<MenuPage>(`/api/stores/${id}/menu?page=${page}`));
    const firstHundred = (await Promise.all(small)).flatMap((page) => page.products).slice(0, 100);
    const large = await get<MenuPage>(`/api/stores/${id}/menu?size=100`);
    expect(large).toMatchObject({ total: 977, page: 1, pageSize: 100 });
    expect(large.products.map((product) => product.id)).toEqual(firstHundred.map((product) => product.id));
    expect((await get<MenuPage>(`/api/stores/${id}/menu?size=100&page=10`)).products).toHaveLength(77);
    const onPhone = await get<MenuPage>(`/api/stores/${id}/menu?size=12&page=2`);
    expect(onPhone).toMatchObject({ total: 977, page: 2, pageSize: 12 });
    expect(onPhone.products.map((product) => product.id)).toEqual(firstHundred.slice(12, 24).map((product) => product.id));
    const promotions = await get<PromotionPage>(`/api/stores/${id}/promotions?size=100`);
    expect(promotions.pageSize).toBe(100);
    expect(promotions.promotions).toHaveLength(Math.min(100, promotions.total));
    for (const size of ['50', '1000', '0', 'all']) {
      expect((await site.signedIn(token, `/api/stores/${id}/menu?size=${size}`)).status).toBe(400);
      expect((await site.signedIn(token, `/api/stores/${id}/promotions?size=${size}`)).status).toBe(400);
    }
  });

  it('lists the weights of one product from smallest to largest', async () => {
    const page = await get<MenuPage>(`/api/stores/${store('Hi-Pointe Cannabis').id}/menu?search=${encodeURIComponent('Amaze - Cap Junky - Deli Flower')}`);
    expect(page.products.map((product) => product.weightOrSize)).toEqual(['1 g', '2 g', '3.5 g', '7 g', '14 g', '28 g', '56 g', '84 g']);
  });

  it('filters by category and by words in the brand or product name', async () => {
    const id = store('CODES (Hampton Avenue)').id;
    const vape = await get<MenuPage>(`/api/stores/${id}/menu?category=Vape`);
    expect(vape.total).toBe(store('CODES (Hampton Avenue)').categories.find((row) => row.category === 'Vape')!.products);
    expect(vape.products.every((product) => product.category === 'Vape')).toBe(true);

    const found = await get<MenuPage>(`/api/stores/${id}/menu?search=${encodeURIComponent('amaze orange')}`);
    expect(found.total).toBeGreaterThan(0);
    expect(found.products.every((product) => `${product.brand} ${product.productName}`.toLowerCase().includes('amaze orange'))).toBe(true);
    expect((await get<MenuPage>(`/api/stores/${id}/menu?search=${encodeURIComponent('100%')}`)).total).toBe(0);
    expect((await get<MenuPage>(`/api/stores/${id}/menu?search=${encodeURIComponent('_')}`)).total).toBe(0);
  });

  it('gives list and promotional prices apart, with out-the-door prices and THC in the right unit', async () => {
    const page = await get<MenuPage>(`/api/stores/${store('CODES (Hampton Avenue)').id}/menu?search=${encodeURIComponent('Amaze: Flower | Amaze Orange | 3.5g')}`);
    expect(page.products[0]).toMatchObject({
      category: 'Flower',
      brand: 'Amaze Cannabis',
      form: 'Whole flower',
      weightOrSize: '3.5 g',
      thc: 27.91,
      thcUnit: '%',
      isSingle: true,
      listPrice: 35,
      promoPrice: null,
      listOutTheDoorAdultUse: 41.54,
      listOutTheDoorMedical: 39.79,
    });
    const edibles = await get<MenuPage>(`/api/stores/${store('Hi-Pointe Cannabis').id}/menu?category=Edibles`);
    expect(edibles.products.filter((product) => product.thc !== null).every((product) => product.thcUnit === 'mg')).toBe(true);
  });

  it.each(['page=0', 'page=abc', 'page=-1', `search=${'x'.repeat(LIMITS.searchText + 1)}`])('refuses %s', async (query) => {
    expect((await site.signedIn(token, `/api/stores/1/menu?${query}`)).status).toBe(400);
  });
});

describe('promotions', () => {
  it('lists every promoted product of a store, largest discount first within each category', async () => {
    const id = store('Key Missouri (Richmond Heights)').id;
    const first = await get<PromotionPage>(`/api/stores/${id}/promotions`);
    expect(first.total).toBe(369);
    const flower = await get<PromotionPage>(`/api/stores/${id}/promotions?category=Flower`);
    const percents = flower.promotions.map((row) => row.percentOff);
    expect(percents).toEqual([...percents].sort((a, b) => b - a));
    expect(flower.promotions.every((row) => row.category === 'Flower' && row.promoPrice < row.listPrice)).toBe(true);
  });

  it('marks packs and bundles so they are not read as single items', async () => {
    let packs = 0;
    for (let page = 1; page <= 4; page += 1) {
      const result = await get<PromotionPage>(`/api/stores/${store('Hi-Pointe Cannabis').id}/promotions?page=${page}`);
      packs += result.promotions.filter((row) => !row.isSingle).length;
    }
    const stored = await database.db.prepare('SELECT COUNT(*) AS total FROM promotions WHERE store_id = ?1 AND is_single = 0').bind(store('Hi-Pointe Cannabis').id).first<{ total: number }>();
    expect(packs).toBe(stored!.total);
  });
});

describe('store addresses that do not exist', () => {
  it.each(['/api/stores/99/menu', '/api/stores/1/reviews', '/api/stores/abc/menu', '/api/stores/1'])('%s answers 404', async (path) => {
    expect((await site.signedIn(token, path)).status).toBe(404);
  });

  it('are closed to a signed-out visitor', async () => {
    expect((await site.request('/api/stores')).status).toBe(401);
    expect((await site.request('/api/stores/1/menu')).status).toBe(401);
  });
});
