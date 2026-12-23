import type { TrafficCount, TrafficHourRow } from '../../src/shared/api';
import { spanOf } from '../../src/shared/store-hours';
import { carsOn } from './open-hours';

export const PER = 1000;
export const DAYS_A_MONTH = 365.25 / 12;
export const WEEKS_A_MONTH = DAYS_A_MONTH / 7;

export function hourShares(rows: TrafficHourRow[], day: number): number[] {
  const days = Array.from({ length: 7 }, (_unused, each) => carsOn(rows, each));
  const usual = days.flat().reduce((sum, cars) => sum + cars, 0) / 7;
  return usual === 0 ? Array.from({ length: 24 }, () => 0) : days[day]!.map((cars) => cars / usual);
}

export function carsPassing(counts: TrafficCount[], ids: number[]): number {
  const byRoad = new Map<string, number>();
  for (const count of counts) if (ids.includes(count.id)) byRoad.set(count.road, Math.max(byRoad.get(count.road) ?? 0, count.vehiclesPerDay));
  return [...byRoad.values()].reduce((sum, cars) => sum + cars, 0);
}

export interface Setup {
  roads: number[];
  days: number[];
  fromHour: number;
  toHour: number;
  stops: number;
  sale: number;
}

export interface HourLine {
  hour: number;
  cars: number;
  customers: number;
  sales: number;
  open: boolean;
}

export interface CarSales {
  hours: HourLine[];
  cars: number;
  customers: number;
  sales: number;
  closedCars: number;
  closedSales: number;
  month: number;
}

export function openShare(hours: string[] | null, day: number, hour: number): number {
  if (hours === null) return 1;
  const span = spanOf(hours[day] ?? '');
  if (span === null) return 1;
  if (span === 'closed') return 0;
  return Math.max(0, Math.min(span.closes, (hour + 1) * 60) - Math.max(span.opens, hour * 60)) / 60;
}

export function carSales(counts: TrafficCount[], rows: TrafficHourRow[], hours: string[] | null, setup: Setup): CarSales {
  const passing = carsPassing(counts, setup.roads);
  const lines: HourLine[] = [];
  let closedCars = 0;
  for (let hour = setup.fromHour; hour < setup.toHour; hour += 1) {
    let cars = 0;
    let reached = 0;
    for (const day of setup.days) {
      const each = passing * (hourShares(rows, day)[hour] ?? 0);
      cars += each;
      reached += each * openShare(hours, day, hour);
    }
    closedCars += cars - reached;
    const customers = (reached * setup.stops) / PER;
    lines.push({ hour, cars, customers, sales: customers * setup.sale, open: reached > 0 });
  }
  const total = (read: (line: HourLine) => number): number => lines.reduce((sum, line) => sum + read(line), 0);
  const sales = total((line) => line.sales);
  return { hours: lines, cars: total((line) => line.cars), customers: total((line) => line.customers), sales, closedCars, closedSales: ((closedCars * setup.stops) / PER) * setup.sale, month: sales * WEEKS_A_MONTH };
}

export function stopsNeeded(goal: number, result: CarSales, setup: Pick<Setup, 'stops' | 'sale'>): number | null {
  const reached = result.cars - result.closedCars;
  return goal <= 0 || reached <= 0 || setup.sale <= 0 ? null : (goal / WEEKS_A_MONTH / setup.sale / reached) * PER;
}
