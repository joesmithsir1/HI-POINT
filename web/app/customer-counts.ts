import { COUNT_BOUGHT, COUNT_HEARD, COUNT_USED, type CustomerCount } from '../../src/shared/api';
import { addDays, longDate } from './dates';

export type CountPeriod = '7' | '30' | '90' | 'all';

export const COUNT_PERIODS: Array<{ id: CountPeriod; label: string }> = [
  { id: '7', label: 'Last 7 days' },
  { id: '30', label: 'Last 30 days' },
  { id: '90', label: 'Last 90 days' },
  { id: 'all', label: 'Last 12 months' },
];

export interface CountShare {
  label: string;
  people: number;
  share: number;
}

export interface CountSummary {
  people: number;
  firstTime: number;
  newToCannabis: number;
  firstVisits: number;
  newAtFirstVisit: number;
  used: CountShare[];
  bought: CountShare[];
  heard: CountShare[];
}

export interface CountWeek {
  monday: string;
  label: string;
  people: number;
  newToCannabis: number;
}

const isNew = (row: CustomerCount): boolean => row.used === 'first' || row.used === 'under-1';
const total = (rows: CustomerCount[]): number => rows.reduce((sum, row) => sum + row.people, 0);
const shares = (rows: CustomerCount[], labels: readonly string[], of: (row: CustomerCount) => string): CountShare[] => {
  const answered = total(rows.filter((row) => labels.includes(of(row))));
  return labels
    .map((label) => ({ label, people: total(rows.filter((row) => of(row) === label)) }))
    .filter((row) => row.people > 0)
    .map((row) => ({ ...row, share: (row.people / answered) * 100 }));
};

export function inPeriod(counts: CustomerCount[], period: CountPeriod, today: string): CustomerCount[] {
  if (period === 'all') return counts;
  const from = addDays(today, 1 - Number(period));
  return counts.filter((row) => row.onDate >= from);
}

export function summaryOf(rows: CustomerCount[]): CountSummary {
  const fresh = rows.filter(isNew);
  const most = (a: CountShare, b: CountShare): number => b.people - a.people;
  return {
    people: total(rows),
    firstTime: total(rows.filter((row) => row.used === 'first')),
    newToCannabis: total(fresh),
    firstVisits: total(rows.filter((row) => row.firstVisit)),
    newAtFirstVisit: total(fresh.filter((row) => row.firstVisit)),
    used: shares(rows, COUNT_USED.map((each) => each.label), (row) => COUNT_USED.find((each) => each.id === row.used)!.label),
    bought: shares(fresh, COUNT_BOUGHT, (row) => row.bought),
    heard: shares(rows.filter((row) => row.firstVisit), COUNT_HEARD, (row) => row.heard).sort(most),
  };
}

export function mondayOf(iso: string): string {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return addDays(iso, -((day + 6) % 7));
}

export function weeksOf(rows: CustomerCount[], today: string, weeks = 12): CountWeek[] {
  const first = rows.map((row) => row.onDate).sort()[0];
  if (first === undefined) return [];
  const last = mondayOf(today);
  const list: CountWeek[] = [];
  for (let monday = last; monday >= mondayOf(first) && list.length < weeks; monday = addDays(monday, -7)) {
    const inWeek = rows.filter((row) => mondayOf(row.onDate) === monday);
    list.unshift({ monday, label: `Week of ${longDate(monday)}`, people: total(inWeek), newToCannabis: total(inWeek.filter(isNew)) });
  }
  return list;
}

export const outOf = (part: number, whole: number): string => (whole === 0 ? 'None counted yet' : `${Math.round((part / whole) * 100)}% of the ${whole} counted`);
