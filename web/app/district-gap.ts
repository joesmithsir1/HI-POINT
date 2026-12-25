import type { Market, StoreSalesMonth } from '../../src/shared/api';
import { DEFAULT_MONTHLY_SALES } from '../../src/shared/sales';
import { districtName, inYear, yearsOf } from './market/figures';

const MONTHS = 12;
const DAYS = 365;

export interface Position {
  yearly: number;
  months: number;
  latest: string | null;
}

export interface Goal {
  id: string;
  name: string;
  yearly: number;
  added: number;
  growth: number;
  visits: number;
}

export interface DistrictGap {
  district: string;
  year: number;
  sales: number;
  change: number;
  stateChange: number;
  dispensaries: number;
  average: number;
  stateAverage: number;
  place: number;
  districts: number;
  even: number;
  short: number;
  goals: Goal[];
}

export function positionOf(sales: StoreSalesMonth[]): Position {
  const months = [...sales].sort((a, b) => b.month.localeCompare(a.month)).slice(0, MONTHS);
  if (months.length > 0) return { yearly: (months.reduce((sum, row) => sum + row.dollars, 0) / months.length) * MONTHS, months: months.length, latest: months[0]!.month };
  return { yearly: DEFAULT_MONTHLY_SALES * MONTHS, months: 0, latest: null };
}

export function districtGap(market: Market, position: Position, visitDollars: number): DistrictGap | null {
  const home = market.districts.find((district) => district.holdsHiPointe);
  const year = yearsOf(market).at(-1);
  if (home === undefined || year === undefined) return null;
  const now = inYear(home, year);
  const before = inYear(home, year - 1);
  const state = market.years.find((row) => row.year === year);
  const stateBefore = market.years.find((row) => row.year === year - 1);
  if (now === undefined || before === undefined || state?.dispensarySales == null || stateBefore?.dispensarySales == null || state.salesPerDispensary == null) return null;
  const averages = market.districts.map((district) => inYear(district, year)?.salesPerDispensary ?? 0).sort((a, b) => a - b);
  const even = state.dispensarySales / market.districts.length;
  const goal = (id: string, name: string, yearly: number): Goal => {
    const added = yearly - position.yearly;
    return { id, name, yearly, added, growth: added / position.yearly, visits: added / DAYS / visitDollars };
  };
  return {
    district: districtName(home),
    year,
    sales: now.sales,
    change: now.sales / before.sales - 1,
    stateChange: state.dispensarySales / stateBefore.dispensarySales - 1,
    dispensaries: now.dispensaries,
    average: now.salesPerDispensary,
    stateAverage: state.salesPerDispensary,
    place: averages.indexOf(now.salesPerDispensary) + 1,
    districts: averages.length,
    even,
    short: even - now.sales,
    goals: [goal('district', `The average dispensary in ${districtName(home)}`, now.salesPerDispensary), goal('state', 'The average dispensary in Missouri', state.salesPerDispensary)],
  };
}
