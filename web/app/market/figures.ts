import type { District, DistrictYear, Market } from '../../../src/shared/api';

export interface Figures {
  headers: string[];
  rows: string[][];
}

export function largeMoney(dollars: number): string {
  return dollars >= 999_500_000 ? `$${(dollars / 1_000_000_000).toFixed(2)} billion` : `$${(dollars / 1_000_000).toFixed(1)} million`;
}

const ONE_PLACE = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const AS_GIVEN = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

export function inMillions(dollars: number): string {
  return ONE_PLACE.format(dollars / 1_000_000);
}

export function asGiven(value: number): string {
  return AS_GIVEN.format(value);
}

export function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}

export function changeText(now: number, before: number | undefined): string {
  return before === undefined || before === 0 ? '' : `${(((now - before) / before) * 100).toFixed(1)}%`;
}

export function yearsOf(market: Market): number[] {
  return [...new Set(market.districts.flatMap((district) => district.years.map((entry) => entry.year)))].sort();
}

export function inYear(district: District, year: number): DistrictYear | undefined {
  return district.years.find((entry) => entry.year === year);
}

export function categoriesOf(market: Market): string[] {
  const first = market.districts[0];
  if (first === undefined) return [];
  const year = first.categories[0]?.year;
  return first.categories.filter((entry) => entry.year === year).map((entry) => entry.category);
}

export function districtShare(district: District, year: number, category: string): number | undefined {
  return district.categories.find((entry) => entry.year === year && entry.category === category)?.share;
}

export function stateShare(market: Market, year: number, category: string): number {
  const inYearRows = market.districts.flatMap((district) => district.categories.filter((entry) => entry.year === year));
  const all = inYearRows.reduce((sum, entry) => sum + entry.salesMillions, 0);
  const part = inYearRows.filter((entry) => entry.category === category).reduce((sum, entry) => sum + entry.salesMillions, 0);
  return all === 0 ? 0 : part / all;
}

export function districtsOnMap(market: Market): District[] {
  return market.districts.filter((district) => district.zipsOnMap.length > 0);
}

export function districtName(district: District): string {
  return `District ${district.district}`;
}

export function districtTable(market: Market, year: number): Figures {
  const compared = market.districts.some((district) => inYear(district, year - 1) !== undefined);
  const change = (cells: string[]): string[] => (compared ? cells : []);
  return {
    headers: ['District', 'Area', `Dispensary sales ${year}, in millions of dollars`, ...change([`Change from ${year - 1}`]), 'Dispensaries with sales', 'Sales per dispensary, in millions of dollars', 'Sales concentration score'],
    rows: market.districts.flatMap((district) => {
      const now = inYear(district, year);
      if (now === undefined) return [];
      return [[districtName(district), district.area, inMillions(now.sales), ...change([changeText(now.sales, inYear(district, year - 1)?.sales)]), String(now.dispensaries), inMillions(now.salesPerDispensary), now.concentration.toFixed(1)]];
    }),
  };
}

export function categoryTable(market: Market, year: number): Figures {
  return {
    headers: ['Category', ...market.districts.map(districtName), 'Missouri'],
    rows: categoriesOf(market).map((category) => [
      category,
      ...market.districts.map((district) => percent(districtShare(district, year, category) ?? 0)),
      percent(stateShare(market, year, category)),
    ]),
  };
}

export function compareTable(market: Market, districts: District[], year: number): Figures {
  const state = market.years.find((entry) => entry.year === year);
  const before = market.years.find((entry) => entry.year === year - 1);
  const each = (read: (district: District) => string): string[] => districts.map(read);
  const rows: string[][] = [
    ['Area', ...each((district) => district.area), 'All eight districts'],
    [`Dispensary sales ${year}`, ...each((district) => largeMoney(inYear(district, year)?.sales ?? 0)), state?.dispensarySales == null ? '' : largeMoney(state.dispensarySales)],
    [
      `Change in sales from ${year - 1}`,
      ...each((district) => changeText(inYear(district, year)?.sales ?? 0, inYear(district, year - 1)?.sales)),
      state?.dispensarySales == null ? '' : changeText(state.dispensarySales, before?.dispensarySales ?? undefined),
    ],
    ['Dispensaries with sales', ...each((district) => String(inYear(district, year)?.dispensaries ?? '')), state?.dispensaries == null ? '' : String(state.dispensaries)],
    ['Sales per dispensary', ...each((district) => largeMoney(inYear(district, year)?.salesPerDispensary ?? 0)), state?.salesPerDispensary == null ? '' : largeMoney(state.salesPerDispensary)],
    ...categoriesOf(market).map((category) => [
      `${category}, share of ${year} sales`,
      ...each((district) => percent(districtShare(district, year, category) ?? 0)),
      percent(stateShare(market, year, category)),
    ]),
    ...market.factors.map((factor) => [`Say this affects what they buy: ${factor.factor}`, ...each((district) => percent(district.factors[factor.factor] ?? 0)), percent(factor.share)]),
    ['Cannabis tax revenue, fiscal year 2025, in millions of dollars', ...each((district) => district.tax2025Millions.toFixed(1)), market.districts.reduce((sum, district) => sum + district.tax2025Millions, 0).toFixed(1)],
  ];
  return { headers: ['Measure', ...districts.map(districtName), 'Missouri'], rows: rows.filter((row) => row.slice(1).some((cell) => cell !== '')) };
}

export function barShare(value: number, values: number[]): number {
  const top = Math.max(...values, 0);
  return top === 0 ? 0 : Math.round((value / top) * 1000) / 10;
}

export function districtsOfZip(market: Market, zip: string): number[] {
  return market.districts.filter((district) => district.zipsOnMap.includes(zip)).map((district) => district.district);
}

export function districtsText(districts: number[]): string {
  if (districts.length === 0) return '';
  return districts.length === 1 ? `State district ${districts[0]}` : `Split between state districts ${districts.slice(0, -1).join(', ')} and ${districts.at(-1)}`;
}

export function zipSplit(market: Market): { zips: number; whole: Array<{ district: number; zips: number }>; split: number } {
  const zips = [...new Set(market.districts.flatMap((district) => district.zipsOnMap))];
  const single = zips.filter((zip) => districtsOfZip(market, zip).length === 1);
  return {
    zips: zips.length,
    whole: market.districts.map((district) => ({ district: district.district, zips: single.filter((zip) => district.zipsOnMap.includes(zip)).length })).filter((entry) => entry.zips > 0),
    split: zips.length - single.length,
  };
}

export type MarketSection = 'sales' | 'districts' | 'categories' | 'consumers' | 'supply' | 'groups' | 'economy';

export const MARKET_SECTIONS: MarketSection[] = ['sales', 'districts', 'categories', 'consumers', 'supply', 'groups', 'economy'];

export function sectionOfHash(hash: string): MarketSection | 'all' | null {
  const id = hash.replace(/^#market-/, '');
  if (id === 'all') return 'all';
  return MARKET_SECTIONS.find((section) => section === id) ?? null;
}

export function sectionHash(section: MarketSection | 'all'): string {
  return `#market-${section}`;
}

export interface SectionEntry {
  id: MarketSection;
  title: string;
  figure: string;
  label: string;
}

export function sectionIndex(market: Market): SectionEntry[] {
  const latest = market.years.at(-1);
  const year = yearsOf(market).at(-1);
  const home = market.districts.find((district) => district.holdsHiPointe) ?? market.districts[0];
  const homeYear = home === undefined || year === undefined ? undefined : inYear(home, year);
  const yearBefore = home === undefined || year === undefined ? undefined : inYear(home, year - 1);
  const firstYear = yearsOf(market)[0];
  const sold = (category: string, when: number | undefined): number => home?.categories.find((entry) => entry.year === when && entry.category === category)?.salesMillions ?? 0;
  const fastest = categoriesOf(market)
    .filter((category) => category !== 'Other' && sold(category, firstYear) > 0)
    .map((category) => ({ category, change: sold(category, year) / sold(category, firstYear) - 1 }))
    .sort((a, b) => b.change - a.change)[0];
  const largest = home?.categories.filter((entry) => entry.year === year).sort((a, b) => b.share - a.share)[0];
  const topFactor = [...market.factors].sort((a, b) => b.share - a.share)[0];
  const cuts = /^(\d+) cut prices, (\d+) kept them about the same, (\d+) raised them\.$/.exec(market.survey[0]?.answers ?? '');
  const none = 'Not loaded';
  return [
    {
      id: 'sales',
      title: 'What is growing',
      figure: fastest === undefined || firstYear === year ? none : `${fastest.change > 0 ? '+' : ''}${Math.round(fastest.change * 100)}%`,
      label: fastest === undefined || home === undefined ? '' : `${fastest.category} sales in ${districtName(home)}, ${firstYear} to ${year}`,
    },
    {
      id: 'districts',
      title: 'The eight districts',
      figure: homeYear === undefined || yearBefore === undefined ? none : changeText(homeYear.sales, yearBefore.sales),
      label: home === undefined || year === undefined ? '' : `${districtName(home)} sales, ${year} against ${year - 1}`,
    },
    {
      id: 'categories',
      title: 'What sells in each district',
      figure: largest === undefined ? none : percent(largest.share),
      label: largest === undefined || home === undefined ? '' : `${largest.category}, share of ${districtName(home)} sales, ${year}`,
    },
    {
      id: 'consumers',
      title: 'What consumers say affects what they buy',
      figure: topFactor === undefined ? none : percent(topFactor.share),
      label: topFactor === undefined ? '' : `${topFactor.factor}: say it affects what they buy`,
    },
    {
      id: 'supply',
      title: 'Growers, makers and delivery',
      figure: latest?.deliverySales == null ? none : largeMoney(latest.deliverySales),
      label: latest === undefined ? '' : `Delivery sales, ${latest.year}`,
    },
    {
      id: 'groups',
      title: 'What dispensary groups told the state',
      figure: cuts === null ? none : `${cuts[1]} of ${Number(cuts[1]) + Number(cuts[2]) + Number(cuts[3])}`,
      label: 'Ownership groups that cut prices in the past 12 months',
    },
    {
      id: 'economy',
      title: 'Jobs and tax by district',
      figure: home === undefined ? none : home.allJobs.toLocaleString('en-US'),
      label: home === undefined ? '' : `Jobs supported, ${districtName(home)}`,
    },
  ];
}
