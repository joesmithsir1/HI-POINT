import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CultivationStrains, HeadToHead, ReviewHistory } from '../src/shared/api';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let token: string;
let report: HeadToHead[];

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
  report = await get<HeadToHead[]>('/api/head-to-head');
});

afterAll(async () => {
  await database.close();
});

const against = (name: string): HeadToHead => report.find((candidate) => candidate.name === name)!;

describe('head to head', () => {
  it('covers the five competitors, nearest first, with the counts on identical products', () => {
    expect(report.map((row) => [row.name, row.sharedProducts, row.hiPointeLower, row.samePrice, row.competitorLower])).toEqual([
      ['CODES (Hampton Avenue)', 62, 8, 40, 14],
      ['Kind Goods (Hampton Avenue)', 79, 17, 20, 42],
      ['Good Day Farm (Clayton)', 69, 12, 44, 13],
      ['Key Missouri (Richmond Heights)', 38, 4, 28, 6],
      ['Good Day Farm (Central West End)', 70, 14, 43, 13],
    ]);
    for (const row of report) {
      expect(row.hiPointeLower + row.samePrice + row.competitorLower).toBe(row.sharedProducts);
      expect(row.capturedOn).toBe('2026-12-19');
    }
  });

  it('splits each competitor by category in the fixed order, and the categories add up', () => {
    const codes = against('CODES (Hampton Avenue)');
    expect(codes.categories).toEqual([
      { category: 'Flower', sharedProducts: 9, hiPointeLower: 2, samePrice: 4, competitorLower: 3 },
      { category: 'Vape', sharedProducts: 8, hiPointeLower: 2, samePrice: 6, competitorLower: 0 },
      { category: 'Pre-Rolls', sharedProducts: 7, hiPointeLower: 1, samePrice: 4, competitorLower: 2 },
      { category: 'Concentrates', sharedProducts: 8, hiPointeLower: 2, samePrice: 6, competitorLower: 0 },
      { category: 'Edibles', sharedProducts: 30, hiPointeLower: 1, samePrice: 20, competitorLower: 9 },
    ]);
    for (const row of report) {
      const order = row.categories.map((category) => ['Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles'].indexOf(category.category));
      expect(order).toEqual([...order].sort((a, b) => a - b));
      expect(order).not.toContain(-1);
    }
  });

  it('names every product the competitor lists for less, as many as it counted, largest list-price gap first in each category', () => {
    for (const row of report) {
      expect(row.lowerPriced).toHaveLength(row.competitorLower);
      for (const category of row.categories) {
        const named = row.lowerPriced.filter((product) => product.category === category.category);
        expect([row.name, category.category, named.length]).toEqual([row.name, category.category, category.competitorLower]);
        const gaps = named.map((product) => Math.round((product.list.hiPointe - product.list.competitor) * 100));
        expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
        expect(gaps.every((gap) => gap > 100)).toBe(true);
      }
    }
    expect(against('Key Missouri (Richmond Heights)').lowerPriced[0]).toMatchObject({
      category: 'Flower',
      brand: 'Proper Cannabis',
      formWeight: 'Whole flower, 28 g',
      list: { hiPointe: 290, competitor: 200 },
    });
  });

  it('prices out the door with each store its own tax rate, adult-use and medical apart', () => {
    const key = against('Key Missouri (Richmond Heights)').lowerPriced[0]!;
    expect(key.outTheDoorAdultUse).toEqual({ hiPointe: 344.17, competitor: 236.98 });
    expect(key.outTheDoorMedical).toEqual({ hiPointe: 329.67, competitor: 226.98 });
    const kind = against('Kind Goods (Hampton Avenue)').lowerPriced.find((product) => product.list.competitor === 199.99 && product.list.hiPointe === 290)!;
    expect(kind.outTheDoorAdultUse).toEqual({ hiPointe: 344.17, competitor: 237.35 });
  });

  it('compares the flower strains: every strain is in exactly one of shared, only Hi-Pointe or only the competitor', () => {
    expect(report.map((row) => [row.strains.hiPointe, row.strains.competitor])).toEqual([
      [81, 187],
      [81, 62],
      [81, 127],
      [81, 102],
      [81, 157],
    ]);
    for (const row of report) {
      expect(row.strains.shared.length + row.strains.onlyHiPointe.length).toBe(81);
      expect(row.strains.shared.length + row.strains.onlyCompetitor.length).toBe(row.strains.competitor);
      const all = [...row.strains.shared, ...row.strains.onlyHiPointe, ...row.strains.onlyCompetitor].map((strain) => strain.toLowerCase());
      expect(new Set(all).size).toBe(all.length);
    }
    expect(against('CODES (Hampton Avenue)').strains.shared).toHaveLength(12);
    expect(against('Kind Goods (Hampton Avenue)').strains.shared).toHaveLength(9);
  });

  it('names no data source', () => {
    expect(JSON.stringify(report).toLowerCase()).not.toContain('menuiq');
  });
});

describe('reviews', () => {
  it('gives each of the eight stores its current Google figures and its month-by-month history', async () => {
    const reviews = await get<ReviewHistory[]>('/api/reviews');
    expect(reviews.map((store) => [store.name, store.googleRating, store.googleReviewCount, store.months.length])).toEqual([
      ['Hi-Pointe Cannabis', 4.8, 590, 14],
      ['CODES (Hampton Avenue)', 4.8, 2131, 61],
      ['Root 66 (Dogtown)', 4.8, 995, 0],
      ['SWADE (Delmar)', 4.7, 716, 0],
      ['Kind Goods (Hampton Avenue)', 4.7, 447, 14],
      ['Good Day Farm (Clayton)', 4.9, 206, 20],
      ['Key Missouri (Richmond Heights)', 4.7, 787, 15],
      ['Good Day Farm (Central West End)', 4.6, 1591, 24],
    ]);
    expect(reviews.every((store) => store.googleRatingOn === '2026-12-23')).toBe(true);
    const home = reviews[0]!;
    expect(home.isHiPointe).toBe(true);
    expect(home.months[0]).toEqual({ month: '2025-09', reviewsToDate: 9, ratingToDate: 5 });
    expect(home.months.at(-1)).toEqual({ month: '2026-11', reviewsToDate: 239, ratingToDate: 4.84 });
    for (const store of reviews) {
      const months = store.months.map((month) => month.month);
      expect(months).toEqual([...months].sort());
      const counts = store.months.map((month) => month.reviewsToDate);
      expect(counts).toEqual([...counts].sort((a, b) => a - b));
    }
  });
});

describe('cultivation strains', () => {
  it('lists every strain of the house flower brand on the Hi-Pointe menu, by name', async () => {
    const result = await get<CultivationStrains>('/api/cultivation-strains');
    expect(result.brands).toEqual(['Lush Gardens']);
    expect(result.capturedOn).toBe('2026-12-19');
    expect(result.strains.map((strain) => strain.name)).toEqual([
      "80's Ape",
      'Banana Runtz',
      'Blue Berry Muffinz',
      'Citrus Skunk',
      'Complex GMO',
      'Etowah #4',
      'Gelato Kush',
      'Grape Gas',
      'Grease Gun',
      'Kincaid',
      'Midnight Widow',
      'Mo Runtz',
      'Monkey Party',
      'Orange Headband',
      'Peanut Butter & Apples',
      'Primate Pastry',
      'Purple Fusion',
      'Retro Funk',
      'Sunset Cherry Gelato',
      'Super Juice',
      'Tropicana Pineapple',
      'Ultraviolet Haze',
      'Wolf Rum',
    ]);
    expect(result.strains.reduce((total, strain) => total + strain.lines.reduce((sum, line) => sum + line.listings, 0), 0)).toBe(214);
  });

  it('keeps the lines of one strain apart, each with its THC and its 3.5 g list price', async () => {
    const result = await get<CultivationStrains>('/api/cultivation-strains');
    const citrus = result.strains.find((strain) => strain.name === 'Citrus Skunk')!;
    expect(citrus.lines.map((line) => [line.line, line.listings])).toEqual([
      ['Deli Flower', 8],
      ['Living Soil Deli Flower', 8],
    ]);
    const ape = result.strains.find((strain) => strain.name === "80's Ape")!;
    expect(ape).toEqual({ name: "80's Ape", strainType: 'Sativa-Hybrid', lines: [{ line: 'Deli Flower', thcLow: 18.96, thcHigh: 18.96, eighthListPrice: 26, listings: 8 }] });
    for (const strain of result.strains) {
      expect(strain.strainType).not.toBe('');
      for (const line of strain.lines) expect(['Deli Flower', 'Living Soil Deli Flower', 'Living Soil Pre-Packed', 'Deli Popcorn', 'Living Soil Deli Popcorn']).toContain(line.line);
    }
  });

  it('follows the menu: a strain that leaves the menu leaves the list, and another brand joins when it is named as grown', async () => {
    await database.db.prepare("DELETE FROM products WHERE product_name LIKE 'Lush Gardens - Wolf Rum -%'").run();
    await database.db.prepare("INSERT INTO cultivation_brands (brand) VALUES ('Amaze Cannabis')").run();
    await database.db
      .prepare(
        `INSERT INTO products (store_id, captured_on, category, category_order, form, weight_or_size, extract_tier, flower_grade, brand, product_name, strain_type,
           thc, thc_unit, is_single, pack_count, list_cents, promo_cents, list_out_the_door_adult_use_cents, list_out_the_door_medical_cents,
           promo_out_the_door_adult_use_cents, promo_out_the_door_medical_cents)
         SELECT (SELECT id FROM stores WHERE is_hi_pointe = 0 LIMIT 1), captured_on, category, category_order, form, weight_or_size, extract_tier, flower_grade, brand,
           'Lush Gardens - Sold Elsewhere - Deli Flower', strain_type, thc, thc_unit, is_single, pack_count, list_cents, promo_cents,
           list_out_the_door_adult_use_cents, list_out_the_door_medical_cents, promo_out_the_door_adult_use_cents, promo_out_the_door_medical_cents
         FROM products WHERE brand = 'Lush Gardens' AND category = 'Flower' LIMIT 1`,
      )
      .run();
    const result = await get<CultivationStrains>('/api/cultivation-strains');
    const names = result.strains.map((strain) => strain.name);
    expect(names).not.toContain('Wolf Rum');
    expect(names).not.toContain('Sold Elsewhere');
    expect(names).toContain('Cap Junky');
    expect(result.brands).toEqual(['Amaze Cannabis', 'Lush Gardens']);
  });
});

describe('competitor data', () => {
  it.each(['/api/head-to-head', '/api/reviews', '/api/cultivation-strains'])('%s is closed to a signed-out visitor', async (path) => {
    expect((await site.request(path)).status).toBe(401);
  });
});
