import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Demographics } from '../src/shared/api';
import { classBreaks, classOf, legendSteps, MEASURE_GROUPS, MEASURES, measureText, shadeOf } from '../web/app/demographics/measures';
import { clearOf, mapFrame, type Shapes } from '../web/app/demographics/projection';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let data: Demographics;
const shapes = JSON.parse(readFileSync(join(ROOT, 'web/app/data/zip-shapes.json'), 'utf8')) as Shapes;
const measure = (key: string) => MEASURES.find((candidate) => candidate.key === key)!;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  const response = await site.signedIn(sessionToken(await site.signIn('gm', 'correct-horse-battery')), '/api/demographics');
  expect(response.status).toBe(200);
  data = await response.json();
});

afterAll(async () => {
  await database.close();
});

describe('the demographics data', () => {
  it('is not served without signing in', async () => {
    expect((await site.request('/api/demographics')).status).toBe(401);
  });

  it('has the 28 zip codes within 5 miles, each with a shape to draw and a place for its label', () => {
    expect(data.zips).toHaveLength(28);
    expect(data.zips.map((zip) => zip.zip)).toEqual(Object.keys(shapes).sort());
    expect(Math.max(...data.zips.map((zip) => zip.milesFromHiPointe))).toBeLessThanOrEqual(5);
    for (const zip of data.zips) {
      for (const ring of shapes[zip.zip]!) {
        expect(ring.length).toBeGreaterThan(3);
        expect(ring[0]).toEqual(ring.at(-1));
      }
      const frame = mapFrame(shapes, 760, 14);
      expect(frame.holds(zip.labelLongitude, zip.labelLatitude), zip.zip).toBe(true);
    }
  });

  it('carries the Census figures for a zip code as loaded', () => {
    const zip = data.zips.find((candidate) => candidate.zip === '63139')!;
    expect(zip).toMatchObject({
      milesFromHiPointe: 0.05,
      population: 21631,
      adults21Plus: 18321,
      households: 11501,
      medianHouseholdIncome: 75757,
      shareBachelorsOrHigher: 0.5144,
      shareRenterHouseholds: 0.3735,
      estimatedConsumers: 4017.1,
      estimatedSpendSalesPerAdult: 6067181.2,
    });
    expect(Object.keys(zip).sort()).toEqual([...MEASURES.map((candidate) => candidate.key), 'labelLatitude', 'labelLongitude', 'milesFromHiPointe', 'zip'].sort());
  });

  it('estimates spending as adults times Missouri sales per adult, and as consumers times survey spending', () => {
    for (const zip of data.zips) {
      expect(Math.abs(zip.estimatedSpendSalesPerAdult - zip.adults21Plus * (1512396840.62 / 4566968))).toBeLessThan(0.1);
      expect(Math.abs(zip.estimatedSpendSurvey - zip.estimatedConsumers * 149.95 * 12)).toBeLessThan(100);
      expect(zip.estimatedConsumers / zip.adults21Plus).toBeGreaterThan(0.2159);
      expect(zip.estimatedConsumers / zip.adults21Plus).toBeLessThan(0.3262);
    }
  });

  it('lists the seven areas, then all seven together, then the city, the county and the state', () => {
    expect(data.areas.map((area) => [area.name, area.kind])).toEqual([
      ['Hi-Pointe', 'area'],
      ['Dogtown', 'area'],
      ['Central West End', 'area'],
      ['Richmond Heights', 'area'],
      ['Clayton', 'area'],
      ['Brentwood', 'area'],
      ['Ladue', 'area'],
      ['All seven areas', 'combined'],
      ['St. Louis City', 'comparison'],
      ['St. Louis County', 'comparison'],
      ['Missouri', 'comparison'],
    ]);
    expect(data.areas.find((area) => area.name === 'Clayton')).toMatchObject({ population: 17380, medianHouseholdIncome: 123000, estimatedConsumers: 2459.9, estimatedConsumersLow: 2144.5, estimatedConsumersHigh: 2804.9 });
    expect(data.areas.find((area) => area.name === 'Missouri')).toMatchObject({ population: 6191814, adults21Plus: 4566968 });
  });

  it('marks Hi-Pointe and its seven competitors, and leaves them out of the other dispensaries', () => {
    expect(data.stores.map((store) => [store.name, store.isHiPointe])).toEqual([
      ['Hi-Pointe Cannabis', true],
      ['CODES (Hampton Avenue)', false],
      ['Root 66 (Dogtown)', false],
      ['SWADE (Delmar)', false],
      ['Kind Goods (Hampton Avenue)', false],
      ['Good Day Farm (Clayton)', false],
      ['Key Missouri (Richmond Heights)', false],
      ['Good Day Farm (Central West End)', false],
    ]);
    expect(data.dispensariesOnStateList).toBe(238);
    const licenses = data.dispensaries.map((dispensary) => dispensary.license);
    for (const tracked of ['DIS000210', 'DIS000058', 'DIS000114', 'DIS000052', 'DIS000126', 'DIS000038', 'DIS000036', 'DIS000002']) expect(licenses).not.toContain(tracked);
    expect(licenses.length).toBeGreaterThan(20);
    for (const dispensary of data.dispensaries) {
      expect(Math.abs(dispensary.latitude - 38.63246)).toBeLessThan(0.2);
      expect(Math.abs(dispensary.longitude + 90.304961)).toBeLessThan(0.26);
    }
  });

  it('ties each tracked store to its own state license, by address', async () => {
    const rows = await database.db
      .prepare('SELECT stores.name AS store, dispensaries.license, dispensaries.address FROM dispensaries JOIN stores ON stores.id = dispensaries.store_id ORDER BY stores.id')
      .all<{ store: string; license: string; address: string }>();
    expect(rows.results.map((row) => [row.store, row.license, row.address.split(' ')[0]])).toEqual([
      ['Hi-Pointe Cannabis', 'DIS000210', '1015'],
      ['CODES (Hampton Avenue)', 'DIS000058', '1115'],
      ['Key Missouri (Richmond Heights)', 'DIS000114', '1026'],
      ['Kind Goods (Hampton Avenue)', 'DIS000052', '2652'],
      ['Good Day Farm (Clayton)', 'DIS000126', '118'],
      ['Good Day Farm (Central West End)', 'DIS000038', '20'],
      ['Root 66 (Dogtown)', 'DIS000036', '6660'],
      ['SWADE (Delmar)', 'DIS000002', '6166'],
    ]);
  });
});

describe('a demographic measure', () => {
  it('has a label, a basis and a group, and every figure the site holds has a measure', () => {
    expect(MEASURE_GROUPS).toEqual(['Cannabis estimates', 'Consumers by product', 'Consumers by age', 'People', 'Income', 'Education', 'Housing', 'Getting around', 'Race and ethnicity']);
    expect(new Set(MEASURES.map((candidate) => candidate.key)).size).toBe(MEASURES.length);
    for (const candidate of MEASURES) expect([candidate.label, candidate.short, candidate.basis].every((text) => text.length > 3)).toBe(true);
  });

  it('calls people who buy cannabis consumers', () => {
    expect(measure('estimatedConsumers').short).toBe('Estimated monthly consumers');
    for (const candidate of MEASURES) expect([candidate.label, candidate.short, candidate.basis].join(' ')).not.toMatch(/\busers?\b/i);
    const page = readFileSync(join(ROOT, 'web/app/pages/DemographicsPage.tsx'), 'utf8');
    expect(page.match(/\busers?\b/gi)).toBeNull();
  });

  it('is written the way it is read: counts, dollars, percents, rounded estimates and top values', () => {
    expect(measureText(measure('population'), 21631)).toBe('21,631');
    expect(measureText(measure('shareRenterHouseholds'), 0.3735)).toBe('37.4%');
    expect(measureText(measure('medianHouseholdIncome'), 75757)).toBe('$75,757');
    expect(measureText(measure('medianHouseholdIncome'), 250001)).toBe('$250,000 or more');
    expect(measureText(measure('medianHomeValue'), 2000001)).toBe('$2,000,000 or more');
    expect(measureText(measure('medianGrossRent'), 3501)).toBe('$3,500 or more');
    expect(measureText(measure('perCapitaIncome'), 250001)).toBe('$250,001');
    expect(measureText(measure('estimatedConsumers'), 4017.1)).toBe('4,020');
    expect(measureText(measure('estimatedSpendSalesPerAdult'), 6067181.2)).toBe('$6,067,000');
    expect(measureText(measure('medianGrossRent'), null)).toBe('Not published');
  });
});

describe('shading the map', () => {
  const values = [5, 1, 9, 3, 7, 2, 8, 4, 10, 6];

  it('splits the zip codes into steps of about equal size, lowest first', () => {
    const breaks = classBreaks(values, 5);
    expect(breaks).toEqual([3, 5, 7, 9]);
    expect(values.map((value) => classOf(value, breaks))).toEqual([2, 0, 4, 1, 3, 0, 3, 1, 4, 2]);
    expect(classBreaks([4, 4, 4, 4], 5)).toEqual([]);
    expect(classBreaks([1, 1, 1, 1, 9], 5)).toEqual([9]);
  });

  it('writes the legend from the values that are really in each step', () => {
    const breaks = classBreaks(values, 5);
    expect(legendSteps(measure('population'), values, breaks)).toEqual([
      { step: 0, from: '1', to: '2', areas: 2 },
      { step: 1, from: '3', to: '4', areas: 2 },
      { step: 2, from: '5', to: '6', areas: 2 },
      { step: 3, from: '7', to: '8', areas: 2 },
      { step: 4, from: '9', to: '10', areas: 2 },
    ]);
    expect(legendSteps(measure('population'), [4, 4, 4], [])).toEqual([{ step: 0, from: '4', to: '4', areas: 3 }]);
  });

  it('spreads fewer steps across the full range of shades', () => {
    expect([0, 1, 2, 3, 4].map((step) => shadeOf(step, 5, 5))).toEqual([0, 1, 2, 3, 4]);
    expect([0, 1].map((step) => shadeOf(step, 2, 5))).toEqual([0, 4]);
    expect(shadeOf(0, 1, 5)).toBe(4);
  });

  it('gives every zip code a step for every measure', () => {
    for (const candidate of MEASURES) {
      const present = data.zips.map((zip) => zip[candidate.key]).filter((value): value is number => value !== null);
      const breaks = classBreaks(present, 5);
      expect(legendSteps(candidate, present, breaks).reduce((total, step) => total + step.areas, 0), candidate.key).toBe(present.length);
      expect(breaks.length, candidate.key).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('drawing the map', () => {
  const square: Shapes = { a: [[[-90.4, 38.6], [-90.2, 38.6], [-90.2, 38.7], [-90.4, 38.7], [-90.4, 38.6]]] };
  const frame = mapFrame(square, 500, 10);

  it('puts north at the top and west at the left, inside the padding', () => {
    expect(frame.point(-90.4, 38.7)).toEqual([10, 10]);
    expect(frame.point(-90.2, 38.7)[0]).toBeCloseTo(490, 6);
    expect(frame.point(-90.2, 38.6)[1]).toBeCloseTo(frame.height - 10, 6);
  });

  it('keeps true proportions: a degree east is shorter than a degree north at this latitude', () => {
    const squeeze = Math.cos((38.65 * Math.PI) / 180);
    expect((frame.height - 20) / 480).toBeCloseTo(0.1 / (0.2 * squeeze), 6);
  });

  it('draws each shape as a closed outline and knows what lies outside the map', () => {
    expect(frame.path(square.a!)).toMatch(/^M10\.0 [\d.]+L490\.0 [\d.]+L490\.0 10\.0L10\.0 10\.0L10\.0 [\d.]+Z$/);
    expect([frame.holds(-90.3, 38.65), frame.holds(-90.5, 38.65), frame.holds(-90.3, 38.75)]).toEqual([true, false, false]);
  });

  it('moves a label off a store marker, up first, and leaves a clear label where it is', () => {
    expect(clearOf([100, 100], [[300, 300]], 27, 17)).toEqual([100, 100]);
    expect(clearOf([100, 100], [[110, 105]], 27, 17)).toEqual([100, 83]);
    expect(clearOf([100, 100], [[100, 95], [95, 70]], 27, 17)).toEqual([100, 117]);
    expect(clearOf([100, 100], [[100, 95], [95, 70], [100, 122]], 27, 17)).toEqual([73, 100]);
    expect(clearOf([100, 100], [[127, 100]], 27, 17)).toEqual([100, 100]);
  });

  it('keeps every zip code label clear of the six stores on the map', () => {
    const real = mapFrame(shapes, 760, 14);
    const marks = data.stores.map((store) => real.point(store.longitude, store.latitude));
    for (const room of [{ wide: 27, tall: 17 }, { wide: 44, tall: 27 }]) {
      for (const zip of data.zips) {
        const [x, y] = clearOf(real.point(zip.labelLongitude, zip.labelLatitude), marks, room.wide, room.tall);
        for (const [markX, markY] of marks) expect(Math.abs(markX - x) >= room.wide || Math.abs(markY - y) >= room.tall, zip.zip).toBe(true);
      }
    }
  });
});
