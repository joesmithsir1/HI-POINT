import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Traffic, TrafficCount } from '../src/shared/api';
import { amount, barShare, besideStore, customersNeeded, grouped, roadLabel } from '../web/app/traffic';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let traffic: Traffic;

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const row = (road: string, stretch: string): TrafficCount => traffic.counts.find((count) => count.road === road && count.stretch === stretch)!;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  const token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  traffic = await (await site.signedIn(token, '/api/traffic')).json();
});

afterAll(async () => {
  await database.close();
});

describe('the traffic counts', () => {
  it('require signing in', async () => {
    expect((await site.request('/api/traffic')).status).toBe(401);
  });

  it('are the 2025 daily averages from the state, with the source and the day they were read', () => {
    expect([traffic.countYear, traffic.readOn]).toEqual([2025, '2026-12-20']);
    expect(traffic.source).toBe('Missouri Department of Transportation, annual average daily traffic by direction, 2025');
    expect(traffic.counts).toHaveLength(22);
  });

  it('give Highway 40 past the store in both directions', () => {
    const beside = row('Highway 40 (I-64)', 'McCausland Ave to Hampton Ave');
    expect(beside).toMatchObject({ kind: 'highway', passesStore: true, vehiclesPerDay: 167766, milesFromStore: 0.1 });
    expect(beside.directions).toEqual([
      { name: 'Eastbound', vehiclesPerDay: 86590 },
      { name: 'Westbound', vehiclesPerDay: 81176 },
    ]);
    expect(traffic.counts.filter((count) => count.kind === 'highway').map((count) => [count.stretch, count.vehiclesPerDay])).toEqual([
      ['McCausland Ave to Hampton Ave', 167766],
      ['Big Bend Blvd to McCausland Ave', 168247],
      ['Hanley Rd to Big Bend Blvd', 174574],
      ['East of Hampton Ave', 141862],
    ]);
  });

  it('give the ramps at McCausland and Skinker, each one way', () => {
    const ramps = traffic.counts.filter((count) => count.kind === 'ramp');
    expect(ramps.map((count) => [count.road, count.vehiclesPerDay])).toEqual([
      ['I-64 westbound to Skinker Blvd', 12313],
      ['McCausland Ave to I-64 westbound', 12261],
      ['I-64 eastbound to McCausland Ave, northbound', 10335],
      ['I-64 eastbound to McCausland Ave, southbound', 9536],
      ['Skinker Blvd to I-64 eastbound', 8125],
      ['McCausland Ave to I-64 eastbound', 1521],
      ['I-64 westbound to McCausland Ave', 910],
    ]);
    expect(ramps.every((count) => count.directions.length === 1 && count.directions[0]!.name === 'One way')).toBe(true);
  });

  it('give the streets around the store, with McCausland and Clayton Ave marked as passing it', () => {
    expect(row('McCausland Ave', 'The I-64 ramps to Clayton Ave')).toMatchObject({ vehiclesPerDay: 24417, passesStore: true });
    expect(row('McCausland Ave', 'The I-64 ramps to Clayton Ave').directions.map((direction) => direction.vehiclesPerDay)).toEqual([13754, 10663]);
    expect(row('Skinker Blvd', 'Clayton Rd to Forest Park Pkwy').vehiclesPerDay).toBe(26195);
    expect(row('Hampton Ave', 'At I-64').vehiclesPerDay).toBe(37300);
    expect(row('Clayton Ave', 'McCausland Ave to Hampton Ave')).toMatchObject({ vehiclesPerDay: 12212, passesStore: true });
    expect(row('Big Bend Blvd', 'South of I-64').directions).toEqual([{ name: 'Both directions', vehiclesPerDay: 28367 }]);
    expect(traffic.counts.filter((count) => count.passesStore).map((count) => count.road)).toEqual(['Highway 40 (I-64)', 'McCausland Ave', 'Clayton Ave']);
  });

  it('add up: every total is the sum of its directions', () => {
    for (const count of traffic.counts) {
      expect(count.directions.reduce((sum, direction) => sum + direction.vehiclesPerDay, 0), roadLabel(count)).toBe(count.vehiclesPerDay);
    }
  });
});

describe('reading the traffic counts', () => {
  it('groups them as highway, ramps and streets, busiest first in each', () => {
    const groups = grouped(traffic.counts);
    expect(groups.map((group) => [group.title, group.counts.length])).toEqual([
      ['Highway 40 (I-64)', 4],
      ['Ramps at McCausland Ave and Skinker Blvd', 7],
      ['Streets around the store', 11],
    ]);
    for (const group of groups) {
      const values = group.counts.map((count) => count.vehiclesPerDay);
      expect(values).toEqual([...values].sort((a, b) => b - a));
    }
    expect(groups[0]!.counts[0]!.stretch).toBe('Hanley Rd to Big Bend Blvd');
    expect(groups[2]!.counts[0]!.road).toBe('Hampton Ave');
  });

  it('finds the highway and the street that pass the store, and sizes each bar against the busiest in its group', () => {
    expect(besideStore(traffic.counts, 'highway')!.vehiclesPerDay).toBe(167766);
    expect(besideStore(traffic.counts, 'street')!.road).toBe('McCausland Ave');
    expect(besideStore(traffic.counts, 'ramp')).toBeUndefined();
    expect([barShare(174574, 174574), barShare(167766, 174574), barShare(100, 174574), barShare(5, 0)]).toEqual([100, 96, 1, 0]);
  });
});

describe('how many customers a promotion has to bring in', () => {
  it('reads an amount typed with a dollar sign, commas or a percent sign, and nothing from an empty or wrong entry', () => {
    expect([amount('4500'), amount('$4,500'), amount(' 45% '), amount('62.50')]).toEqual([4500, 4500, 45, 62.5]);
    expect([amount(''), amount('   '), amount('abc'), amount('0'), amount('-5')]).toEqual([null, null, null, null, null]);
  });

  it('divides the cost by what one sale leaves, and rounds up', () => {
    expect(customersNeeded(4500, 62, 45, null, null)).toEqual({ customers: 162, perDay: null, oneIn: null });
    expect(customersNeeded(1000, 50, 100, null, null)!.customers).toBe(20);
    expect(customersNeeded(1001, 50, 100, null, null)!.customers).toBe(21);
  });

  it('adds customers a day when the days are given, and the share of passing vehicles when a road is chosen', () => {
    expect(customersNeeded(4500, 62, 45, 28, null)).toEqual({ customers: 162, perDay: 5.8, oneIn: null });
    expect(customersNeeded(4500, 62, 45, 28, 167766)).toEqual({ customers: 162, perDay: 5.8, oneIn: 28996 });
    expect(customersNeeded(4500, 62, 45, null, 167766)!.oneIn).toBeNull();
    expect(customersNeeded(1000000, 10, 10, 1, 910)!.oneIn).toBeNull();
  });

  it('gives no answer until the cost, the sale and the share kept are all there, or when the share is over 100 percent', () => {
    expect(customersNeeded(null, 62, 45, 28, 1000)).toBeNull();
    expect(customersNeeded(4500, null, 45, 28, 1000)).toBeNull();
    expect(customersNeeded(4500, 62, null, 28, 1000)).toBeNull();
    expect(customersNeeded(4500, 62, 140, 28, 1000)).toBeNull();
  });

  it('opens empty and saves nothing', () => {
    const part = read('web/app/parts/Traffic.tsx');
    for (const field of ['cost', 'sale', 'kept', 'days', 'roadId']) expect(part).toMatch(new RegExp(`const \\[${field}, set[A-Za-z]+\\] = useState\\(''\\);`));
    expect(part).not.toMatch(/localStorage|sessionStorage|api\(/);
    expect(part).toContain('Nothing here is saved, and nothing is filled in for you.');
  });
});

describe('where the traffic shows', () => {
  it('is the third view of Local demographics, after who consumes what and the people who live here', () => {
    const page = read('web/app/pages/DemographicsPage.tsx');
    expect(page).toMatch(/const PARTS: Array<\[Part, string, string\]> = \[\s*\['consumers', 'Who consumes what', '[^']+'\],\s*\['people', 'People who live here', '[^']+'\],\s*\['traffic', 'Traffic past the store', '[^']+'\],\s*\];/);
    expect(page).toContain("const [part, setPart] = useState<Part>('consumers');");
    expect(page).toContain("{part === 'traffic' ? <Traffic path={path} /> : <Loaded key={part} path={path} part={part} />}");
  });

  it('opens with the figures for the store, then a ranked table for each kind of road, then the calculator, and states that these are daily averages', () => {
    const part = read('web/app/parts/Traffic.tsx');
    expect(part.indexOf('id="traffic-title"')).toBeLessThan(part.indexOf('grouped(traffic.counts).map'));
    expect(part.indexOf('grouped(traffic.counts).map')).toBeLessThan(part.indexOf('<Calculator report={traffic} />'));
    expect(part).toContain('These counts are for an average day; the counts by hour below come from a federal counter on I-64.');
    expect(part.indexOf('id="traffic-title"')).toBeLessThan(part.indexOf('<TrafficHours counter={traffic.counter} path={path} />'));
    expect(part.indexOf('<TrafficHours counter={traffic.counter} path={path} />')).toBeLessThan(part.indexOf('grouped(traffic.counts).map'));
    expect(part).toContain('<span style={{ width: `${barShare(row.vehiclesPerDay, largest)}%` }} />');
    expect(part).toContain('<Exportable title={title} note={basis}>');
    expect(read('web/app/styles/index.css')).toContain("@import './traffic.css';");
  });
});
