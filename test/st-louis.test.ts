import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { AreaDispensary, Company, CompanyDirectory, MarketDispensary, MenuFit, StLouisMarket } from '../src/shared/api';
import {
  companyDispensaries,
  companyTitle,
  ownershipCounts,
  place,
  searchBrands,
  searchCompanies,
  searchDispensaries,
  searchLicenses,
} from '../web/app/company-directory';
import {
  barShare,
  brandAnswer,
  discountRange,
  flowerAnswer,
  flowerRanges,
  hiPointeStanding,
  measureText,
  missingLines,
  ordinal,
  placeOf,
  ranked,
  standingOf,
} from '../web/app/market/st-louis';
import { COMPETITOR_VIEWS, matchRoute, storePath } from '../web/app/sections';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
let database: LocalDatabase;
let site: TestSite;
let market: StLouisMarket;
let directory: CompanyDirectory;

beforeAll(async () => {
  database = await openLocalDatabase();
});

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', PASSWORD);
  const token = sessionToken(await site.signIn('gm', PASSWORD));
  market = (await (await site.signedIn(token, '/api/st-louis-market')).json()) as StLouisMarket;
  directory = (await (await site.signedIn(token, '/api/companies')).json()) as CompanyDirectory;
});

function door(name: string, values: Partial<MarketDispensary> = {}): MarketDispensary {
  return {
    name,
    storeName: name,
    ownershipGroup: 'St. Louis-area owned',
    isHiPointe: false,
    nearest: false,
    promotionPercent: 0,
    discountLowPercent: null,
    discountHighPercent: null,
    flowerStrains: 0,
    listings: 0,
    capturedOn: '2026-12-19',
    ...values,
  };
}

describe('the St. Louis market figures', () => {
  it('cover 24 dispensaries under 14 store names, and the products listed add up to the total', () => {
    expect(market.capturedOn).toBe('2026-12-19');
    expect(market.dispensaries).toHaveLength(24);
    expect(new Set(market.dispensaries.map((dispensary) => dispensary.name)).size).toBe(24);
    expect(new Set(market.dispensaries.map((dispensary) => dispensary.storeName)).size).toBe(14);
    expect(market.dispensaries.reduce((sum, dispensary) => sum + dispensary.listings, 0)).toBe(market.listings);
    expect(market.listings).toBe(24120);
    expect([market.brands, market.commonBrandCount, market.commonBrandDispensaries, market.commonBrands.length]).toEqual([246, 10, 22, 9]);
  });

  it('mark Hi-Pointe and its nearest competitors with a menu, each named as it is on its own page', async () => {
    expect(market.dispensaries.filter((dispensary) => dispensary.isHiPointe).map((dispensary) => dispensary.name)).toEqual(['Hi-Pointe Cannabis']);
    const nearest = market.dispensaries.filter((dispensary) => dispensary.nearest).map((dispensary) => dispensary.name);
    const stores = await database.db.prepare('SELECT name FROM stores WHERE is_hi_pointe = 0 AND menu_captured_on IS NOT NULL').all<{ name: string }>();
    expect([...nearest].sort()).toEqual(stores.results.map((store) => store.name).sort());
    for (const name of nearest) expect(matchRoute(storePath(name))).toMatchObject({ kind: 'section', section: { id: 'competitors' } });
    expect(market.dispensaries.filter((dispensary) => dispensary.isHiPointe && dispensary.nearest)).toEqual([]);
  });

  it('show for each tracked store with a menu the products and strains of its own menu, and at least its promotions as sale prices', async () => {
    const rows = await database.db
      .prepare(
        `SELECT stores.name AS name, stores.menu_captured_on AS capturedOn,
           (SELECT COUNT(*) FROM products WHERE products.store_id = stores.id) AS listed,
           (SELECT COUNT(promo_cents) FROM products WHERE products.store_id = stores.id) AS promoted,
           (SELECT COUNT(*) FROM flower_strains WHERE flower_strains.store_id = stores.id) AS strains
         FROM stores WHERE menu_captured_on IS NOT NULL`,
      )
      .all<{ name: string; capturedOn: string; listed: number; promoted: number; strains: number }>();
    expect(rows.results).toHaveLength(6);
    for (const store of rows.results) {
      expect(store.capturedOn).toBe(market.capturedOn);
      const shown = market.dispensaries.find((dispensary) => dispensary.name === store.name)!;
      expect([store.name, shown.listings, shown.flowerStrains]).toEqual([store.name, store.listed, store.strains]);
      expect(shown.promotionPercent).toBeGreaterThanOrEqual(Math.floor((store.promoted / store.listed) * 100));
    }
  });

  it('give a discount range only where one was stated, lowest first', () => {
    for (const dispensary of market.dispensaries) {
      expect(dispensary.discountLowPercent === null).toBe(dispensary.discountHighPercent === null);
      if (dispensary.discountLowPercent !== null) expect(dispensary.discountLowPercent).toBeLessThanOrEqual(dispensary.discountHighPercent!);
      expect(dispensary.promotionPercent).toBeGreaterThanOrEqual(0);
      expect(dispensary.promotionPercent).toBeLessThanOrEqual(100);
    }
    expect(market.dispensaries.filter((dispensary) => dispensary.discountHighPercent !== null)).toHaveLength(22);
  });

  it('list categories in the site order and flower prices in dollars from lowest to highest', () => {
    expect(market.categories.map((category) => [category.category, category.percent])).toEqual([
      ['Flower', 32],
      ['Vape', 20],
      ['Pre-Rolls', 21],
      ['Concentrates', 8],
      ['Edibles', 17],
    ]);
    expect(market.categories[0]!.listings).toBe(7623);
    for (const weight of ['1 g', '3.5 g', '7 g', '14 g', '28 g']) {
      const prices = market.flowerPrices.filter((price) => price.weight === weight);
      expect(prices.map((price) => price.price)).toEqual([...prices.map((price) => price.price)].sort((a, b) => a - b));
      expect(prices[0]!.standing).toBe('lowest');
      expect(prices.at(-1)!.standing).toBe('highest');
      expect(prices.slice(1, -1).every((price) => price.standing === 'between')).toBe(true);
    }
    expect(market.flowerPrices.find((price) => price.weight === '28 g' && price.standing === 'highest')).toMatchObject({ price: 370, product: 'Vivid Special Smoke Alien Mintz', soldAt: 'Hi-Pointe Cannabis' });
    expect(market.flowerPrices.find((price) => price.weight === '3.5 g' && price.standing === 'lowest')).toMatchObject({ price: 18 });
    expect(market.reviewCounts.map((review) => [review.reviews, review.rounded])).toEqual([
      [2140, true],
      [2140, true],
      [2107, false],
      [1748, false],
    ]);
  });

  it('give each store name the ownership group of the company that trades under it', () => {
    const unmatched: string[] = [];
    for (const name of [...new Map(market.dispensaries.map((dispensary) => [dispensary.storeName, dispensary])).values()]) {
      const company = directory.companies.find((candidate) => candidate.tradesAs.includes(name.storeName));
      if (company === undefined) unmatched.push(name.storeName);
      else expect([name.storeName, name.ownershipGroup]).toEqual([name.storeName, company.ownershipGroup]);
    }
    expect(unmatched.sort()).toEqual(['3Fifteen Primo', 'Bloc', 'Key Missouri']);
    expect(market.dispensaries.filter((dispensary) => dispensary.ownershipGroup === null).map((dispensary) => dispensary.storeName).sort()).toEqual(['3Fifteen Primo', 'Bloc']);
    expect(directory.companies.find((company) => company.tradesAs.includes('Key Cannabis'))!.ownershipGroup).toBe(
      market.dispensaries.find((dispensary) => dispensary.storeName === 'Key Missouri')!.ownershipGroup,
    );
  });

  it('never name where the menu figures came from', () => {
    expect(JSON.stringify(market)).not.toMatch(/menuiq|headset|collected|scrap/i);
    expect(JSON.stringify(directory)).not.toMatch(/menuiq|headset/i);
    for (const file of ['web/app/pages/StLouisMarketPage.tsx', 'web/app/parts/CompanyDirectory.tsx', 'migrations/0036_st_louis_market_december_19_2026.sql', 'migrations/0037_companies_december_19_2026.sql']) {
      expect(read(file)).not.toMatch(/menuiq|headset/i);
    }
  });
});

describe('ranking the dispensaries', () => {
  const doors = [door('B', { promotionPercent: 20, flowerStrains: 5, nearest: true }), door('A', { promotionPercent: 20, flowerStrains: 9, isHiPointe: true }), door('C', { promotionPercent: 50, listings: 1200 })];

  it('puts the highest first, ties by name, and can show only Hi-Pointe and its five nearest', () => {
    expect(ranked(doors, 'promotion', false).map((each) => each.name)).toEqual(['C', 'A', 'B']);
    expect(ranked(doors, 'strains', false).map((each) => each.name)).toEqual(['A', 'B', 'C']);
    expect(ranked(doors, 'promotion', true).map((each) => each.name)).toEqual(['A', 'B']);
    expect(doors.map((each) => each.name)).toEqual(['B', 'A', 'C']);
  });

  it('gives tied dispensaries the same place, counted against all of them', () => {
    expect(doors.map((each) => placeOf(doors, each, 'promotion'))).toEqual([2, 2, 1]);
    expect(placeOf(doors, doors[0]!, 'strains')).toBe(2);
  });

  it('writes places, figures, bar lengths and discount ranges in plain words', () => {
    expect([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 23, 24].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '21st', '22nd', '23rd', '24th']);
    expect([measureText(doors[2]!, 'promotion'), measureText(doors[2]!, 'listings'), measureText(doors[1]!, 'strains')]).toEqual(['50%', '1,200', '9']);
    expect([barShare(0, 90), barShare(1, 1456), barShare(45, 90), barShare(90, 90), barShare(5, 0)]).toEqual([0, 1, 50, 100, 0]);
    expect(discountRange(door('X'))).toBe('Not stated');
    expect(discountRange(door('X', { discountLowPercent: 0, discountHighPercent: 50 }))).toBe('Up to 50% off');
    expect(discountRange(door('X', { discountLowPercent: 15, discountHighPercent: 40 }))).toBe('15% to 40% off');
  });

  it('states where Hi-Pointe stands on each figure, with the unit', () => {
    expect(standingOf(doors, doors[1]!, 'promotion')).toBe('20% of its menu with a sale price, 2nd highest of 3');
    expect(standingOf(doors, doors[1]!, 'strains')).toBe('9 distinct flower strains, 1st of 3');
    expect(hiPointeStanding(market.dispensaries)).toBe(
      '30% of its menu with a sale price, 5th highest of 24. 81 distinct flower strains, 17th of 24. 977 products listed, 14th of 24',
    );
    expect(hiPointeStanding(doors.filter((each) => !each.isHiPointe))).toBe('');
  });
});

describe('what the St. Louis market opens with', () => {
  it('names the brands nearly every dispensary sells that are not on the Hi-Pointe menu, checked against the menu itself', async () => {
    const { results } = await database.db.prepare('SELECT DISTINCT LOWER(brand) AS brand FROM products WHERE store_id = 1').all<{ brand: string }>();
    const ours = new Set(results.map((row) => row.brand));
    expect(market.commonBrandsNotHere).toEqual(market.commonBrands.filter((brand) => !ours.has(brand.toLowerCase())));
    expect(brandAnswer(market)).toBe('Nearly every St. Louis dispensary sells Curio Wellness and Jeeter. Hi-Pointe does not.');
    expect(brandAnswer({ ...market, commonBrandsNotHere: [] })).toBe('Hi-Pointe sells every brand that 22 or more of 24 St. Louis dispensaries sell.');
    expect(brandAnswer({ ...market, commonBrandsNotHere: market.commonBrands.slice(0, 5) })).toBe('Hi-Pointe does not sell 5 of the 9 brands nearly every St. Louis dispensary sells.');
  });

  it('shows where those brands are sold nearby, and no other brand', () => {
    const row = { category: 'Vape', stores: 4, products: 9, lowest: 45, carried: false };
    const fit = { missing: [{ ...row, brand: 'Jeeter' }, { ...row, brand: 'Elsewhere' }] } as unknown as MenuFit;
    expect(missingLines(market, fit).map((line) => line.brand)).toEqual(['Jeeter']);
    expect(missingLines(market, null)).toEqual([]);
  });

  it('sets the Hi-Pointe flower prices inside the range of the area at each weight', () => {
    const ranges = flowerRanges(market);
    expect(ranges.map((row) => row.weight)).toEqual(['1 g', '3.5 g', '7 g', '14 g', '28 g']);
    const ounce = ranges.at(-1)!;
    expect([ounce.low.price, ounce.here!.from, ounce.here!.to, ounce.high.price]).toEqual([93.75, 120, 370, 370]);
    expect(ounce.here!.left).toBeCloseTo(9.5, 1);
    expect(ounce.here!.left + ounce.here!.width).toBeCloseTo(100, 5);
    const { text, widest } = flowerAnswer(ranges);
    expect(text).toBe('Hi-Pointe’s flower starts above the lowest price in the area at every weight.');
    expect([widest!.weight, widest!.here!.from, widest!.low.price]).toEqual(['14 g', 80, 55]);
    expect(flowerAnswer(ranges.map((row, index) => (index === 0 ? row : { ...row, here: { ...row.here!, from: row.low.price } }))).text).toContain('at 1 of 5 weights');
    expect(flowerAnswer(ranges.map((row) => ({ ...row, here: { ...row.here!, from: row.low.price } }))).text).toBe('Hi-Pointe has the lowest flower price in the area at every weight.');
    expect(flowerAnswer(flowerRanges({ ...market, hiPointeFlower: [] })).widest).toBeNull();
  });
});

describe('St. Louis cannabis companies', () => {
  it('load every company, dispensary entry, cultivation license row and brand, with the date of the state map', () => {
    expect([directory.companies.length, directory.dispensaries.length, directory.licenses.length, directory.brands.length]).toEqual([36, 88, 12, 90]);
    expect(directory.stateMapUpdatedOn).toBe('2026-12-10');
    expect(ownershipCounts(directory.dispensaries)).toEqual([
      { group: 'St. Louis-area owned', dispensaries: 27 },
      { group: 'Owned outside Missouri', dispensaries: 18 },
      { group: 'Good Day Farm network', dispensaries: 14 },
      { group: 'Ownership not confirmed', dispensaries: 13 },
      { group: 'Missouri owned, based elsewhere', dispensaries: 9 },
      { group: 'Multi-state, Missouri roots', dispensaries: 7 },
    ]);
    expect(directory.dispensaries.filter((dispensary) => dispensary.address === '')).toHaveLength(10);
  });

  it('split trading names and brands into lists and name a company by what it trades as', () => {
    const goodDay = directory.companies.find((company) => company.company === 'Good Day Farm')!;
    expect(goodDay.tradesAs).toEqual(['Good Day Farm', 'CODES']);
    expect(companyTitle(goodDay)).toBe('Good Day Farm and CODES');
    const curio = directory.companies.find((company) => company.company === 'Curio Wellness')!;
    expect([curio.tradesAs, companyTitle(curio), curio.brands]).toEqual([[], 'Curio Wellness', ['Curio']]);
    expect(directory.companies.find((company) => company.company === 'SLCC, LLC')).toMatchObject({
      tradesAs: ['Hi-Pointe Cannabis'],
      ownershipGroup: 'St. Louis-area owned',
      brands: ['Lush Gardens', 'Lush Labs', '1st Smoke'],
      cultivation: 'Yes',
    });
  });

  it('list under a company the dispensaries whose trading name begins with one of its trading names', () => {
    const find = (name: string): Company => directory.companies.find((company) => company.company === name)!;
    expect(companyDispensaries(find('Good Day Farm'), directory.dispensaries)).toHaveLength(11);
    expect(companyDispensaries(find('Flora Farms'), directory.dispensaries)).toHaveLength(4);
    expect(companyDispensaries(find('SLCC, LLC'), directory.dispensaries).map((dispensary) => dispensary.license)).toHaveLength(1);
    expect(companyDispensaries(find('Curio Wellness'), directory.dispensaries)).toEqual([]);
  });

  it('search every list by any word, in any order, and by ownership group', () => {
    expect(searchCompanies(directory.companies, 'lush labs', null).map((company) => company.company)).toEqual(['SLCC, LLC']);
    expect(searchCompanies(directory.companies, 'ARKANSAS little', null).map((company) => company.company)).toEqual(['Good Day Farm']);
    expect(searchCompanies(directory.companies, '', 'Good Day Farm network')).toHaveLength(2);
    expect(searchCompanies(directory.companies, 'lush', 'Good Day Farm network')).toEqual([]);
    expect(searchDispensaries(directory.dispensaries, 'hampton kind', null)).toHaveLength(1);
    expect(searchDispensaries(directory.dispensaries, '', 'Ownership not confirmed')).toHaveLength(13);
    expect(searchBrands(directory.brands, 'lush hi-pointe', null).map((brand) => brand.brand)).toEqual(['Lush Gardens', 'Lush Labs']);
    expect(searchLicenses(directory.licenses, 'pagedale')).toHaveLength(1);
    expect(searchLicenses(directory.licenses, '')).toHaveLength(12);
  });

  it('say so when the state record has no store address', () => {
    const entry = (values: Partial<AreaDispensary>): AreaDispensary => ({ ...directory.dispensaries[0]!, ...values });
    expect(place(entry({ address: '', city: '' }))).toBe('No store address on the state record');
    expect(place(entry({ address: '1015 McCausland Ave', city: 'St. Louis' }))).toBe('1015 McCausland Ave, St. Louis');
    expect(place(entry({ address: '1015 McCausland Ave', city: '' }))).toBe('1015 McCausland Ave');
  });
});

describe('where the two are shown', () => {
  it('adds St. Louis market as the last Competitors view and draws it there', () => {
    expect(COMPETITOR_VIEWS.at(-1)).toEqual({ id: 'st-louis-market', label: 'St. Louis market' });
    const page = read('web/app/pages/SectionPage.tsx');
    expect(page).toMatch(/\{view\?\.id === 'st-louis-market' && <StLouisMarketPage path=\{path\} \/>\}/);
    expect(page).toContain('isStoreView(view)');
  });

  it('says which day the figures are from, and when the other pages use a different day', () => {
    const page = read('web/app/pages/StLouisMarketPage.tsx');
    expect(page).toMatch(/Menus as of \{longDate\(market\.capturedOn\)\}\./);
    expect(page).toMatch(/siteDate !== null && siteDate !== market\.capturedOn &&/);
  });

  it('shows the ranking as bars first, with every figure in a table one press away and in the export', () => {
    const page = read('web/app/pages/StLouisMarketPage.tsx');
    expect(page.indexOf('<ol class="rank-list"')).toBeLessThan(page.indexOf('Show every figure as a table'));
    expect(page).toMatch(/headers: \['Dispensary', 'Store name', 'Ownership group', 'Share of the menu with a sale price', 'Discounts where there is a sale price', 'Distinct flower strains', 'Products listed'\]/);
    expect(page).not.toMatch(/median|average|typical/i);
  });

  it('puts the companies on their own reference page', () => {
    expect(read('web/app/pages/ReferencePages.tsx')).toMatch(/<section class="plate reference-directory" aria-label="St\. Louis cannabis companies">\s*<CompanyDirectory \/>/);
    expect(read('web/app/pages/SectionPage.tsx')).toContain("{section.id === 'st-louis-cannabis-companies' && <CompaniesPage />}");
    expect(read('web/app/parts/SidePanel.tsx')).not.toContain('CompanyDirectory');
  });
});
