import type { TrafficCount, TrafficKind } from '../../src/shared/api';

export const TRAFFIC_KINDS: TrafficKind[] = ['highway', 'ramp', 'street'];

export const KIND_TITLES: Record<TrafficKind, string> = {
  highway: 'Highway 40 (I-64)',
  ramp: 'Ramps at McCausland Ave and Skinker Blvd',
  street: 'Streets around the store',
};

export interface TrafficGroup {
  kind: TrafficKind;
  title: string;
  counts: TrafficCount[];
}

export function grouped(counts: TrafficCount[]): TrafficGroup[] {
  return TRAFFIC_KINDS.map((kind) => ({
    kind,
    title: KIND_TITLES[kind],
    counts: counts.filter((count) => count.kind === kind).sort((a, b) => b.vehiclesPerDay - a.vehiclesPerDay),
  })).filter((group) => group.counts.length > 0);
}

export function barShare(value: number, largest: number): number {
  return largest <= 0 ? 0 : Math.max(1, Math.round((value / largest) * 100));
}

export function besideStore(counts: TrafficCount[], kind: TrafficKind): TrafficCount | undefined {
  return counts.find((count) => count.kind === kind && count.passesStore);
}

export function roadLabel(count: TrafficCount): string {
  return `${count.road}: ${count.stretch}`;
}

export function amount(text: string): number | null {
  const value = Number(text.replace(/[$,%\s]/g, ''));
  return text.trim() === '' || !Number.isFinite(value) || value <= 0 ? null : value;
}

export interface Needed {
  customers: number;
  perDay: number | null;
  oneIn: number | null;
}

export function customersNeeded(cost: number | null, sale: number | null, keptPercent: number | null, days: number | null, vehiclesPerDay: number | null): Needed | null {
  if (cost === null || sale === null || keptPercent === null || keptPercent > 100) return null;
  const customers = Math.ceil(cost / (sale * (keptPercent / 100)));
  const perDay = days === null ? null : Math.round((customers / days) * 10) / 10;
  const oneIn = days === null || vehiclesPerDay === null ? null : Math.floor((vehiclesPerDay * days) / customers);
  return { customers, perDay, oneIn: oneIn !== null && oneIn >= 1 ? oneIn : null };
}
