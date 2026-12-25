import type { Market } from '../../../src/shared/api';
import { joined, NOUN, type FitCategory, type Verdict } from '../menu-fit';
import { districtName, inYear, yearsOf } from './figures';

export interface Growth {
  category: string;
  from: number;
  to: number;
  change: number;
  word: string;
}

export interface MarketAnswer {
  text: string;
  district: string;
  fromYear: number;
  toYear: number;
  growth: Growth[];
  dispensaries: number;
}

const moved = (change: number): string => `${change < 0 ? 'fell' : 'grew'} ${Math.abs(Math.round(change * 100))}%`;

export function marketAnswer(market: Market, found: Verdict[]): MarketAnswer | null {
  const home = market.districts.find((district) => district.holdsHiPointe);
  const years = yearsOf(market);
  const [fromYear, toYear] = [years[0], years.at(-1)];
  if (home === undefined || fromYear === undefined || toYear === undefined || fromYear === toYear) return null;
  const sold = (category: string, year: number): number => home.categories.find((row) => row.year === year && row.category === category)?.salesMillions ?? 0;
  const growth = (Object.keys(NOUN) as FitCategory[])
    .map((category): Growth => {
      const [from, to] = [sold(category, fromYear), sold(category, toYear)];
      return { category, from, to, change: from === 0 ? 0 : to / from - 1, word: found.find((verdict) => verdict.category === category)?.word ?? '' };
    })
    .filter((row) => row.from > 0);
  const dispensaries = inYear(home, toYear)?.dispensaries ?? 0;
  const [now, before] = [inYear(home, toYear)?.sales, inYear(home, toYear - 1)?.sales];
  const [state, stateBefore] = [toYear, toYear - 1].map((year) => market.years.find((row) => row.year === year)?.dispensarySales ?? null);
  if (now === undefined || before === undefined || growth.length === 0) return null;
  const whole = state == null || stateBefore == null ? '' : ` ${now < before && state > stateBefore ? 'while' : 'and'} Missouri ${moved(state / stateBefore - 1)}`;
  const up = growth.filter((row) => row.change >= 0.05).sort((a, b) => b.change - a.change);
  const rising = up.length === 0 ? '' : ` The growth is in ${joined(up.map((row) => NOUN[row.category as FitCategory]))}.`;
  return { text: `${districtName(home)} sales ${moved(now / before - 1)}${whole} in ${toYear}.${rising}`, district: districtName(home), fromYear, toYear, dispensaries, growth: [...growth].sort((a, b) => b.change - a.change) };
}
