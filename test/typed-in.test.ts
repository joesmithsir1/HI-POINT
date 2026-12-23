import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { StoreSummary } from '../src/shared/api';
import { ratingRange, ratingText } from '../web/app/google-rating';
import { listStores } from '../src/worker/stores';
import { openLocalDatabase, type LocalDatabase } from './support/local-database';

const filesIn = (folder: string): string[] =>
  readdirSync(join(ROOT, folder)).flatMap((name) => {
    const path = `${folder}/${name}`;
    return statSync(join(ROOT, path)).isDirectory() ? filesIn(path) : /\.tsx?$/.test(name) ? [path] : [];
  });

let database: LocalDatabase;
let stores: StoreSummary[];

beforeAll(async () => {
  database = await openLocalDatabase();
  stores = await (await listStores(database.db)).json();
});

afterAll(async () => {
  await database.close();
});

describe('what comes from the store records', () => {
  it('is never typed into the code: no competitor, address, tax rate or store count', () => {
    const typed = [...stores.filter((store) => !store.isHiPointe).flatMap((store) => [store.name, store.address]), ...stores.flatMap((store) => [String(store.adultUseTaxRate), String(store.medicalTaxRate)])];
    const count = /\b(five|six|seven|eight|[5-9]|2[4-7]) (closest |nearest |other )?(competitors|dispensaries)\b/i;
    for (const path of [...filesIn('src'), ...filesIn('web')]) {
      const text = readFileSync(join(ROOT, path), 'utf8');
      expect([path, typed.filter((value) => text.includes(value))]).toEqual([path, []]);
      expect([path, count.exec(text)?.[0]]).toEqual([path, undefined]);
    }
  });

  it('holds eight stores, two of them taxed 1 point more than the rest of the city', () => {
    expect(stores).toHaveLength(8);
    const rates = Object.fromEntries(stores.map((store) => [store.name, [store.adultUseTaxRate, store.medicalTaxRate]]));
    expect(rates['Good Day Farm (Central West End)']).toEqual([0.19679, 0.14679]);
    expect(rates['SWADE (Delmar)']).toEqual([0.19679, 0.14679]);
    expect(rates['Root 66 (Dogtown)']).toEqual([0.18679, 0.13679]);
    expect(rates['Hi-Pointe Cannabis']).toEqual([0.18679, 0.13679]);
    expect(rates['Good Day Farm (Clayton)']).toEqual([0.18488, 0.13488]);
  });

  it('saves every after-tax price at the store’s own rate', async () => {
    const { results } = await database.db
      .prepare('SELECT stores.name AS name, COUNT(*) AS products FROM products JOIN stores ON stores.id = products.store_id WHERE ABS(list_out_the_door_adult_use_cents - list_cents * (1 + adult_use_tax_rate)) > 0.51 OR ABS(list_out_the_door_medical_cents - list_cents * (1 + medical_tax_rate)) > 0.51 GROUP BY stores.name')
      .all();
    expect(results).toEqual([]);
  });
});

describe('a Google rating', () => {
  it('always carries its date', () => {
    expect(ratingText(stores.find((store) => store.isHiPointe)!)).toBe('4.8 stars from 590 reviews, as of December 23, 2026');
    expect(ratingRange(stores)).toEqual({ stores: 8, text: '4.6 to 4.9 stars', asOf: '2026-12-23' });
    expect(ratingRange([])).toBeNull();
  });
});

describe('edibles', () => {
  it('match by brand, package and kind at the lowest list price in each store, worked out here a second way', async () => {
    const { results } = await database.db
      .prepare("SELECT store_id AS storeId, LOWER(brand) AS brand, edible_match AS package, list_cents AS cents FROM products WHERE category = 'Edibles' AND weight_agrees = 1 AND TRIM(brand) <> '' AND edible_match <> ''")
      .all<{ storeId: number; brand: string; package: string; cents: number }>();
    const lowest = new Map<string, number>();
    for (const row of results) {
      const key = `${row.storeId}|${row.brand}|${row.package}`;
      lowest.set(key, Math.min(lowest.get(key) ?? Infinity, row.cents));
    }
    const { results: saved } = await database.db.prepare("SELECT store_id AS storeId, shared_products AS shared, competitor_lower AS lower FROM head_to_head_categories WHERE category = 'Edibles'").all<{ storeId: number; shared: number; lower: number }>();
    expect(saved).toHaveLength(5);
    for (const { storeId, shared, lower } of saved) {
      const pairs = [...lowest].filter(([key]) => key.startsWith(`${storeId}|`)).flatMap(([key, cents]) => (lowest.has(key.replace(/^\d+/, '1')) ? [[lowest.get(key.replace(/^\d+/, '1'))!, cents]] : []));
      expect([storeId, shared, lower]).toEqual([storeId, pairs.length, pairs.filter(([ours, theirs]) => ours! - theirs! > 100).length]);
    }
  });

  it('compare by package, so a lab amount near the label is the same package', async () => {
    const { results } = await database.db.prepare("SELECT form_weight AS label FROM lower_priced_products WHERE category = 'Edibles'").all<{ label: string }>();
    expect(results.length).toBeGreaterThan(0);
    for (const { label } of results) expect(label).toMatch(/, (2\.5|\d*[05]) mg/);
    const { results: near } = await database.db.prepare("SELECT DISTINCT package_size AS size FROM products WHERE category = 'Edibles' AND product_name LIKE '%Mega Pearl%100mg%' AND CAST(weight_or_size AS REAL) BETWEEN 93 AND 108").all<{ size: string }>();
    expect(near.map((row) => row.size)).toEqual(['100 mg']);
  });
});
