import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import context from '../web/app/data/map-context.json';
import shapes from '../web/app/data/zip-shapes.json';
import type { BestTargetsData, CustomerGroups, Demographics, Market, RivalHours, StoreMatches, StoreSalesMonth } from '../src/shared/api';
import { demandByZip, type ZipDemand } from '../web/app/best-targets';
import { closestByHour, firstPrices, homePoints } from '../web/app/closest-open';
import type { ClosestData } from '../web/app/demographics/closest';
import { districtGap, positionOf } from '../web/app/district-gap';
import { homeSpots, type HomeSpot } from '../web/app/store-to-beat';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let token = '';
let market: Market;
let groups: CustomerGroups;
let matches: StoreMatches;
let found: BestTargetsData;
let data: ClosestData;
let zips: ZipDemand[];
let spots: Record<string, HomeSpot[]>;
const load = async <T>(path: string): Promise<T> => (await (await site.signedIn(token, path)).json()) as T;
const month = (name: string, dollars: number): StoreSalesMonth => ({ month: name, dollars, enteredBy: 'Name of gm' });

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  await database.db.prepare('DELETE FROM store_sales').run();
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  const homes = await load<Demographics>('/api/demographics');
  [market, groups, matches, found] = await Promise.all([load<Market>('/api/market'), load<CustomerGroups>('/api/customer-groups'), load<StoreMatches>('/api/store-matches'), load<BestTargetsData>('/api/best-targets')]);
  data = { ...homes, shapes, context } as unknown as ClosestData;
  zips = demandByZip(data, groups, market);
  spots = homeSpots(data);
});

afterAll(async () => {
  await database.db.prepare('DELETE FROM store_sales').run();
  await database.close();
});

describe('Hi-Pointe’s sales a year', () => {
  it('starts at $225,000 a month and changes to the real months once they are entered', () => {
    expect(positionOf([])).toEqual({ yearly: 2_700_000, months: 0, latest: null });
    expect(positionOf([month('2026-10', 200_000), month('2026-11', 300_000)])).toEqual({ yearly: 3_000_000, months: 2, latest: '2026-11' });
  });

  it('uses only the latest 12 months', () => {
    const old = month('2025-01', 9_000_000);
    const year = Array.from({ length: 12 }, (_unused, index) => month(`2026-${String(index + 1).padStart(2, '0')}`, 100_000));
    expect(positionOf([old, ...year])).toEqual({ yearly: 1_200_000, months: 12, latest: '2026-12' });
  });
});

describe('Hi-Pointe against its district and Missouri', () => {
  it('states what District 1 sells, where it ranks and how far it is from an even share', () => {
    const gap = districtGap(market, positionOf([]), 54)!;
    expect(gap).toMatchObject({ district: 'District 1', year: 2025, dispensaries: 27, place: 1, districts: 8 });
    expect(gap.average * gap.dispensaries).toBeCloseTo(gap.sales, -2);
    expect(gap.short / 1_000_000).toBeCloseTo(57.2, 1);
    expect(gap.change).toBeCloseTo(-0.048, 3);
    expect(gap.stateChange).toBeCloseTo(0.032, 3);
  });

  it('gives the dollars, growth and visits a day to reach each average', () => {
    const [district, state] = districtGap(market, positionOf([]), 54)!.goals;
    expect(district!.added).toBeCloseTo(district!.yearly - 2_700_000, 6);
    expect(district!.growth).toBeCloseTo(0.809, 3);
    expect(district!.visits).toBeCloseTo(district!.added / 365 / 54, 6);
    expect(state!.added / 1_000_000).toBeCloseTo(4.17, 2);
    expect(districtGap(market, positionOf([month('2026-11', 900_000)]), 54)!.goals.every((goal) => goal.added < 0)).toBe(true);
  });
});

describe('entering a month of sales', () => {
  const post = (body: Record<string, unknown>): Promise<Response> => site.signedIn(token, '/api/store-sales', write('POST', body));

  it('saves a month, replaces it, and removes it', async () => {
    expect(await load('/api/store-sales')).toEqual([]);
    expect((await post({ month: '2025-10', dollars: 210_000.4 })).status).toBe(200);
    expect(await (await post({ month: '2025-11', dollars: 240_000 })).json()).toEqual([month('2025-11', 240_000), month('2025-10', 210_000)]);
    expect(await (await post({ month: '2025-10', dollars: 215_000 })).json()).toEqual([month('2025-11', 240_000), month('2025-10', 215_000)]);
    expect(await (await site.signedIn(token, '/api/store-sales/2025-10', write('DELETE'))).json()).toEqual([month('2025-11', 240_000)]);
    expect((await site.signedIn(token, '/api/store-sales/2025-10', write('DELETE'))).status).toBe(404);
  });

  it('refuses a month that has not ended, a month that does not exist and an amount that is not one', async () => {
    for (const body of [{ month: '2099-01', dollars: 5 }, { month: '2025-13', dollars: 5 }, { month: '2025-10', dollars: 0 }, { month: '2025-10', dollars: -4 }, { month: '2025-10', dollars: '200000' }, { month: '2025-10' }]) expect((await post(body)).status, JSON.stringify(body)).toBe(400);
  });

  it('is closed to anyone who is not signed in', async () => {
    expect((await site.request('/api/store-sales')).status).toBe(401);
  });
});

describe('the closest open store by hour', () => {
  const rival = (hours: string): RivalHours => ({ latitude: 0, longitude: 0, hours: Array.from({ length: 7 }, () => hours) });
  const own = Array.from({ length: 7 }, () => '9:00 AM to 8:00 PM');

  it('counts a home only when no open store is closer, and shows closed hours as what they would be', () => {
    const points = [
      { people: 10, ours: 1, others: [2, 3] },
      { people: 5, ours: 2, others: [1, 3] },
      { people: 7, ours: 3, others: [2, 1] },
    ];
    const hours = closestByHour(points, [rival('8:00 AM to 9:00 PM'), rival('Open 24 hours')], own, 0);
    const at = (hour: number) => hours.find((each) => each.hour === hour);
    expect(at(8)).toEqual({ hour: 8, open: false, people: 10, others: 2 });
    expect(at(12)).toEqual({ hour: 12, open: true, people: 10, others: 2 });
    expect(at(20)).toEqual({ hour: 20, open: false, people: 10, others: 2 });
    expect(at(22)).toEqual({ hour: 22, open: false, people: 15, others: 1 });
  });

  it('finds far more homes closest to Hi-Pointe late than at noon', () => {
    const home = data.stores.find((store) => store.isHiPointe)!;
    const points = homePoints(zips, spots, [home.longitude, home.latitude], found.rivalHours);
    const hours = closestByHour(points, found.rivalHours, groups.standing.find((store) => store.isHiPointe)!.hours!, 0);
    const people = (hour: number): number => hours.find((each) => each.hour === hour)!.people;
    expect(people(22)).toBeGreaterThan(people(12) * 10);
    expect(hours.find((each) => each.hour === 12)!.open).toBe(true);
    expect(hours.find((each) => each.hour === 22)!.open).toBe(false);
  });
});

describe('the first price to change', () => {
  it('is one product a category, the one that matches the stores with the most money near them', () => {
    const rows = firstPrices(matches, groups, zips, spots, 2);
    expect(rows.map((row) => row.category)).toEqual(['Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles']);
    for (const row of rows) {
      expect(row.price - row.lowest).toBeGreaterThan(1);
      expect(new Set(row.stores).size).toBe(row.stores.length);
      expect(row.spend).toBeGreaterThan(0);
    }
    expect(rows[0]!.stores.length).toBeGreaterThan(2);
  });

  it('takes the standing discount off and leaves out a price that is not lower after it', () => {
    const line = { storeId: matches.lower.find((row) => row.category === 'Flower')!.storeId, category: 'Flower', brand: 'Test', formWeight: 'Whole flower, 28 g', price: 100, theirs: 85 };
    expect(firstPrices({ ...matches, lower: [line] }, groups, zips, spots, 3)).toEqual([]);
    expect(firstPrices({ ...matches, lower: [{ ...line, theirs: 70 }] }, groups, zips, spots, 3)[0]).toMatchObject({ product: 'Test, whole flower, 28 g', price: 80, lowest: 70 });
  });
});
