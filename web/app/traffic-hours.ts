import type { TrafficHourRow } from '../../src/shared/api';

export const DIRECTIONS = ['Eastbound', 'Westbound'] as const;
export type Direction = (typeof DIRECTIONS)[number];
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export type DayChoice = 'weekdays' | number;

export const DAY_CHOICES: Array<[DayChoice, string]> = [['weekdays', 'Weekdays'], ...WEEKDAY_NAMES.map((name, index): [DayChoice, string] => [index + 1, name.slice(0, 3)])];

export function chosenDays(choice: DayChoice): number[] {
  return choice === 'weekdays' ? [1, 2, 3, 4, 5] : [choice];
}

export function hourly(rows: TrafficHourRow[], direction: Direction, choice: DayChoice): { hours: number[]; days: number } | null {
  const picked = rows.filter((row) => row.direction === direction && chosenDays(choice).includes(row.weekday));
  const days = picked.reduce((sum, row) => sum + row.days, 0);
  if (days === 0) return null;
  const hours = Array.from({ length: 24 }, (_, hour) => Math.round(picked.reduce((sum, row) => sum + row.vehicleSums[hour]!, 0) / days));
  return { hours, days };
}

export function hourName(hour: number): string {
  const at = (value: number): string => (value % 24 === 0 ? 'midnight' : value === 12 ? 'noon' : `${value % 12} ${value < 12 ? 'AM' : 'PM'}`);
  const text = `${at(hour)} to ${at(hour + 1)}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function peaks(hours: number[]): { morning: number; afternoon: number } {
  const best = (from: number, to: number): number => {
    let found = from;
    for (let hour = from; hour < to; hour += 1) if (hours[hour]! > hours[found]!) found = hour;
    return found;
  };
  return { morning: best(0, 12), afternoon: best(12, 24) };
}

export function rushHours(hours: number[], share: number): number[] {
  const top = Math.max(...hours);
  return hours.flatMap((value, hour) => (top > 0 && value >= top * share ? [hour] : []));
}

export function dailyByWeekday(rows: TrafficHourRow[]): Array<{ weekday: number; name: string; vehicles: number; days: number }> {
  return WEEKDAY_NAMES.map((name, index) => {
    const picked = rows.filter((row) => row.weekday === index + 1);
    const vehicles = picked.reduce((sum, row) => sum + (row.days === 0 ? 0 : Math.round(row.vehicleSums.reduce((total, value) => total + value, 0) / row.days)), 0);
    return { weekday: index + 1, name, vehicles, days: Math.min(...picked.map((row) => row.days)) };
  });
}

export function chartPoints(hours: number[], top: number, width: number, height: number): string {
  return hours.map((value, hour) => `${((hour + 0.5) / 24) * width},${height - (top <= 0 ? 0 : (value / top) * height)}`).join(' ');
}
