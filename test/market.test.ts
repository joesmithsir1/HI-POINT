import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Market } from '../src/shared/api';
import {
  barShare,
  categoryTable,
  changeText,
  compareTable,
  districtShare,
  districtTable,
  districtsOfZip,
  districtsOnMap,
  asGiven,
  districtsText,
  inMillions,
  largeMoney,
  percent,
  sectionIndex,
  stateShare,
  yearsOf,
  zipSplit,
} from '../web/app/market/figures';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let market: Market;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  const response = await site.signedIn(sessionToken(await site.signIn('gm', 'correct-horse-battery')), '/api/market');
  expect(response.status).toBe(200);
  market = await response.json();
});

afterAll(async () => {
  await database.close();
});

const district = (number: number) => market.districts.find((candidate) => candidate.district === number)!;

describe('the market data', () => {
  it('is not served without signing in', async () => {
    expect((await site.request('/api/market')).status).toBe(401);
  });

  it('has the eight districts in order, with Hi-Pointe in District 1', () => {
    expect(market.districts.map((entry) => entry.district)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(market.districts.filter((entry) => entry.holdsHiPointe).map((entry) => entry.district)).toEqual([1]);
    expect(market.districts.map((entry) => entry.holdsHiPointe)).toEqual([true, false, false, false, false, false, false, false]);
    expect(district(1).area).toBe('St. Louis City and north and central St. Louis County');
    expect(yearsOf(market)).toEqual([2023, 2024, 2025]);
  });

  it('carries the state study figures for a district as published', () => {
    expect(district(1).years).toEqual([
      { year: 2023, sales: 124147087.96, dispensaries: 25, salesPerDispensary: 4965883.52, concentration: 543.9 },
      { year: 2024, sales: 138475448.8, dispensaries: 26, salesPerDispensary: 5325978.8, concentration: 486.3 },
      { year: 2025, sales: 131879833.64, dispensaries: 27, salesPerDispensary: 4884438.28, concentration: 457.7 },
    ]);
    expect(district(1).categories.filter((entry) => entry.year === 2025)).toEqual([
      { year: 2025, category: 'Flower', salesMillions: 65.86, share: 0.4994 },
      { year: 2025, category: 'Vape', salesMillions: 26, share: 0.1971 },
      { year: 2025, category: 'Pre-Rolls', salesMillions: 17.97, share: 0.1363 },
      { year: 2025, category: 'Concentrates', salesMillions: 5.47, share: 0.0415 },
      { year: 2025, category: 'Edibles', salesMillions: 16.32, share: 0.1238 },
      { year: 2025, category: 'Other infused products', salesMillions: 0.26, share: 0.002 },
    ]);
    expect(district(2).factors).toMatchObject({ Price: 0.72, 'THC potency': 0.59, Convenience: 0.5, Strain: 0.4 });
    expect(district(1)).toMatchObject({ directJobs: 1038, supplierJobs: 3619, householdSpendingJobs: 723, allJobs: 5379, tax2023Millions: 6.3, tax2024Millions: 14, tax2025Millions: 16 });
  });

  it('adds up: district sales make the state total, and sales over dispensaries make the sales per dispensary', () => {
    for (const year of [2023, 2024, 2025]) {
      const state = market.years.find((entry) => entry.year === year)!;
      const sales = market.districts.reduce((sum, entry) => sum + entry.years.find((candidate) => candidate.year === year)!.sales, 0);
      expect(Math.abs(sales - state.dispensarySales!)).toBeLessThan(1);
      expect(Math.abs(state.dispensarySales! / state.dispensaries! - state.salesPerDispensary!)).toBeLessThan(1);
      for (const entry of market.districts) {
        const row = entry.years.find((candidate) => candidate.year === year)!;
        expect(Math.abs(row.sales / row.dispensaries - row.salesPerDispensary)).toBeLessThan(1);
        const categories = entry.categories.filter((candidate) => candidate.year === year);
        expect(categories.map((candidate) => candidate.category)).toEqual(['Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles', 'Other infused products']);
        expect(Math.abs(categories.reduce((sum, candidate) => sum + candidate.share, 0) - 1)).toBeLessThan(0.002);
        expect(Math.abs(categories.reduce((sum, candidate) => sum + candidate.salesMillions, 0) * 1_000_000 - row.sales)).toBeLessThan(60_000);
      }
    }
  });

  it('has the statewide years, months, survey answers and spending', () => {
    expect(market.years.map((entry) => [entry.year, entry.dispensaries, entry.cultivationLicenses, entry.manufacturingLicenses, entry.deliveryLicenses])).toEqual([
      [2022, null, 44, 68, null],
      [2023, 201, 50, 68, 26],
      [2024, 212, 56, 73, 24],
      [2025, 220, 61, 70, 29],
    ]);
    expect(market.years.at(-1)).toMatchObject({ dispensarySales: 1512396840.62, cultivationGrams: 453678490.65, manufacturingSales: 708050039.02, deliverySales: 7628367.04 });
    expect(market.months.map((entry) => entry.month)).toEqual(['2024-11', '2025-11', '2025-12', '2026-05', '2026-11']);
    for (const entry of market.months) expect(Math.abs(entry.adultUseMillions + entry.medicalMillions - entry.totalMillions)).toBeLessThan(0.02);
    expect(market.factors[0]).toEqual({ factor: 'Price', share: 0.66, mostImportant: 0.3 });
    expect(market.factors).toHaveLength(12);
    for (const entry of market.districts) expect(Object.keys(entry.factors).sort()).toEqual(market.factors.map((factor) => factor.factor).sort());
    expect(market.spending.map((entry) => entry.category)).toEqual(['All cannabis products', 'Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles', 'Beverages']);
    expect(market.spending[1]).toEqual({ category: 'Flower', allConsumers: 80.88, adultUse: 76.7, patients: 96 });
    expect(Math.abs(market.spending.slice(1).reduce((sum, entry) => sum + entry.allConsumers, 0) - market.spending[0]!.allConsumers)).toBeLessThan(0.01);
    expect(market.survey).toHaveLength(9);
    expect(market.survey[0]).toEqual({ question: 'Prices charged in the past 12 months', answers: '10 cut prices, 6 kept them about the same, 2 raised them.' });
  });

  it('ties every zip code on the map to its district or districts', async () => {
    const onMap = (await database.db.prepare('SELECT zip FROM zip_areas ORDER BY zip').all<{ zip: string }>()).results.map((row) => row.zip);
    expect([...new Set(market.districts.flatMap((entry) => entry.zipsOnMap))].sort()).toEqual(onMap);
    expect(districtsOnMap(market).map((entry) => entry.district)).toEqual([1, 2]);
    expect(district(1).zipsOnMap).toHaveLength(28);
    expect(district(2).zipsOnMap).toEqual(['63105', '63114', '63117', '63119', '63122', '63123', '63124', '63130', '63132', '63144']);
    expect([districtsOfZip(market, '63139'), districtsOfZip(market, '63124'), districtsOfZip(market, '00000')]).toEqual([[1], [1, 2], []]);
    expect(zipSplit(market)).toEqual({ zips: 28, whole: [{ district: 1, zips: 18 }], split: 10 });
  });

  it('uses the site wording and names no source for menu data', () => {
    const words = JSON.stringify(market);
    expect(words).not.toMatch(/MenuIQ|Headset|collected|scrap/i);
    expect(words).not.toMatch(/\busers?\b|\bmedian\b/i);
  });
});

describe('market figures as they are written', () => {
  it('writes large dollar amounts, millions, shares and changes', () => {
    expect([largeMoney(1512396840.62), largeMoney(131879833.64), largeMoney(999_600_000), largeMoney(4884438.28)]).toEqual(['$1.51 billion', '$131.9 million', '$1.00 billion', '$4.9 million']);
    expect([inMillions(131879833.64), inMillions(1303839175.87), percent(0.4994), percent(0.002)]).toEqual(['131.9', '1,303.8', '49.9%', '0.2%']);
    expect([asGiven(139.2), asGiven(131), asGiven(135.07), asGiven(1512.4)]).toEqual(['139.2', '131', '135.07', '1,512.4']);
    expect([changeText(131879833.64, 138475448.8), changeText(150734447.66, 140994908.65), changeText(5, undefined), changeText(5, 0)]).toEqual(['-4.8%', '6.9%', '', '']);
    expect([districtsText([1]), districtsText([1, 2]), districtsText([1, 2, 3]), districtsText([])]).toEqual(['State district 1', 'Split between state districts 1 and 2', 'Split between state districts 1, 2 and 3', '']);
    expect([barShare(50, [50, 100, 200]), barShare(200, [50, 100, 200]), barShare(0, [0, 0])]).toEqual([25, 100, 0]);
  });

  it('works out the Missouri share of a category from the eight districts', () => {
    expect(percent(stateShare(market, 2025, 'Flower'))).toBe('41.5%');
    expect(percent(stateShare(market, 2025, 'Vape'))).toBe('25.9%');
    expect(stateShare(market, 1999, 'Flower')).toBe(0);
  });

  it('lists the eight districts for a year with the change from the year before', () => {
    const table = districtTable(market, 2025);
    expect(table.headers[2]).toBe('Dispensary sales 2025, in millions of dollars');
    expect(table.rows[0]).toEqual(['District 1', 'St. Louis City and north and central St. Louis County', '131.9', '-4.8%', '27', '4.9', '457.7']);
    expect(table.rows[5]).toEqual(['District 6', 'North Missouri, including St. Joseph and Kirksville', '245.2', '13.4%', '29', '8.5', '555.6']);
    expect(districtTable(market, 2023).headers).not.toContain('Change from 2022');
    expect(districtTable(market, 2023).rows[0]).toEqual(['District 1', 'St. Louis City and north and central St. Louis County', '124.1', '25', '5.0', '543.9']);
    expect(districtTable(market, 2030).rows).toEqual([]);
  });

  it('lists each category across the districts and Missouri', () => {
    const table = categoryTable(market, 2025);
    expect(table.headers).toEqual(['Category', 'District 1', 'District 2', 'District 3', 'District 4', 'District 5', 'District 6', 'District 7', 'District 8', 'Missouri']);
    expect(table.rows[0]).toEqual(['Flower', '49.9%', '37.1%', '39.0%', '43.0%', '39.0%', '38.9%', '43.3%', '45.4%', '41.5%']);
    expect(table.rows.map((row) => row[0])).toEqual(['Flower', 'Vape', 'Pre-Rolls', 'Concentrates', 'Edibles', 'Other infused products']);
  });

  it('sets the districts on the map beside Missouri', () => {
    const table = compareTable(market, districtsOnMap(market), 2025);
    expect(table.headers).toEqual(['Measure', 'District 1', 'District 2', 'Missouri']);
    const row = (label: string) => table.rows.find((candidate) => candidate[0] === label)!.slice(1);
    expect(row('Dispensary sales 2025')).toEqual(['$131.9 million', '$150.7 million', '$1.51 billion']);
    expect(row('Change in sales from 2024')).toEqual(['-4.8%', '6.9%', '3.2%']);
    expect(row('Dispensaries with sales')).toEqual(['27', '28', '220']);
    expect(row('Sales per dispensary')).toEqual(['$4.9 million', '$5.4 million', '$6.9 million']);
    expect(row('Flower, share of 2025 sales')).toEqual(['49.9%', '37.1%', '41.5%']);
    expect(row('Say this affects what they buy: Price')).toEqual(['52.0%', '72.0%', '66.0%']);
    expect(row('Cannabis tax revenue, fiscal year 2025, in millions of dollars')).toEqual(['16.0', '18.3', '192.1']);
    expect(table.rows).toHaveLength(5 + 6 + 12 + 1);
    expect(table.rows.map((candidate) => candidate[0])).toContain('Say this affects what they buy: THC potency');
    const first = compareTable(market, districtsOnMap(market), 2023);
    expect(first.rows.map((candidate) => candidate[0])).not.toContain('Change in sales from 2022');
    expect(first.rows).toHaveLength(4 + 6 + 12 + 1);
  });
});

describe('the index of the market page', () => {
  it('lists the seven sections in page order, each with one figure taken from the data and what that figure is', () => {
    expect(sectionIndex(market)).toEqual([
      { id: 'sales', title: 'What is growing', figure: '+55%', label: 'Pre-Rolls sales in District 1, 2023 to 2025' },
      { id: 'districts', title: 'The eight districts', figure: '-4.8%', label: 'District 1 sales, 2025 against 2024' },
      { id: 'categories', title: 'What sells in each district', figure: '49.9%', label: 'Flower, share of District 1 sales, 2025' },
      { id: 'consumers', title: 'What consumers say affects what they buy', figure: '66.0%', label: 'Price: say it affects what they buy' },
      { id: 'supply', title: 'Growers, makers and delivery', figure: '$7.6 million', label: 'Delivery sales, 2025' },
      { id: 'groups', title: 'What dispensary groups told the state', figure: '10 of 18', label: 'Ownership groups that cut prices in the past 12 months' },
      { id: 'economy', title: 'Jobs and tax by district', figure: '5,379', label: 'Jobs supported, District 1' },
    ]);
  });

  it('takes each figure from the same place the section itself does', () => {
    const index = sectionIndex(market);
    const latest = market.years.at(-1)!;
    const home = market.districts.find((district) => district.holdsHiPointe)!;
    const last = yearsOf(market).at(-1)!;
    const sold = (year: number): number => home.years.find((entry) => entry.year === year)!.sales;
    const rolls = (year: number): number => home.categories.find((entry) => entry.year === year && entry.category === 'Pre-Rolls')!.salesMillions;
    expect(index[0]!.figure).toBe(`+${Math.round((rolls(last) / rolls(yearsOf(market)[0]!) - 1) * 100)}%`);
    expect(index[1]!.figure).toBe(changeText(sold(last), sold(last - 1)));
    expect(index[2]!.figure).toBe(percent(districtShare(home, last, 'Flower')!));
    expect(index[4]!.figure).toBe(largeMoney(latest.deliverySales!));
    expect(index[3]!.figure).toBe(percent(Math.max(...market.factors.map((factor) => factor.share))));
    expect(market.survey[0]!.answers).toMatch(/^10 cut prices, 6 kept them about the same, 2 raised them\.$/);
    expect(index[6]!.figure).toBe(home.allJobs.toLocaleString('en-US'));
  });

  it('says so plainly when there is nothing loaded, without failing', () => {
    const empty = sectionIndex({ ...market, years: [], districts: [], factors: [], survey: [] });
    expect(empty.map((entry) => entry.figure)).toEqual(['Not loaded', 'Not loaded', 'Not loaded', 'Not loaded', 'Not loaded', 'Not loaded', 'Not loaded']);
    expect(empty).toHaveLength(7);
  });
});

