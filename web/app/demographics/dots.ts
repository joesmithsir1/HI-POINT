import type { ZipArea } from '../../../src/shared/api';
import { AGE_BANDS, ROUTES, type BandKey, type Route } from '../../../src/shared/consumers';
import type { Sex } from '../target-groups';
import { ROUTE_FACTS, type BandUse } from './consumers';
import type { MapFrame, Ring, Shapes } from './projection';

export const CONSUMERS_PER_DOT = 100;
const SPOTS = 240;
const TRIES = 60;

export type AgeChoice = 'all' | BandKey;
export type UseChoice = 'all' | Route | 'daily';

export const AGE_CHOICES: Array<{ id: AgeChoice; label: string }> = [{ id: 'all', label: 'All ages' }, ...AGE_BANDS.map((band) => ({ id: band.key, label: band.label }))];

export const USE_CHOICES: Array<{ id: UseChoice; label: string }> = [
  { id: 'all', label: 'Anything' },
  ...ROUTES.map((route) => ({ id: route, label: ROUTE_FACTS[route].products })),
  { id: 'daily', label: 'Daily or near-daily' },
];

export type Point = [number, number];

export function inside([x, y]: Point, rings: Ring[]): boolean {
  let within = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const [ax, ay] = ring[i]!;
      const [bx, by] = ring[j]!;
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) within = !within;
    }
  }
  return within;
}

function randomFrom(seed: string): () => number {
  let state = 2166136261;
  for (const letter of seed) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

interface Edges {
  rings: Ring[];
  west: number;
  south: number;
  east: number;
  north: number;
}

function edgesOf(rings: Ring[]): Edges {
  const points = rings.flat();
  const across = points.map((point) => point[0]);
  const up = points.map((point) => point[1]);
  return { rings, west: Math.min(...across), south: Math.min(...up), east: Math.max(...across), north: Math.max(...up) };
}

const holds = (area: Edges, [x, y]: Point): boolean => x >= area.west && x <= area.east && y >= area.south && y <= area.north && inside([x, y], area.rings);

export function spotsIn(name: string, rings: Ring[], empty: Ring[][], howMany = SPOTS): Point[] {
  if (rings.length === 0) return [];
  const area = edgesOf(rings);
  const gaps = empty.map(edgesOf).filter((gap) => gap.west <= area.east && gap.east >= area.west && gap.south <= area.north && gap.north >= area.south);
  const random = randomFrom(name);
  const spots: Point[] = [];
  for (let tries = howMany * TRIES; tries > 0 && spots.length < howMany; tries -= 1) {
    const spot: Point = [area.west + random() * (area.east - area.west), area.south + random() * (area.north - area.south)];
    if (holds(area, spot) && !gaps.some((gap) => holds(gap, spot))) spots.push(spot);
  }
  return spots;
}

export function closestArea(home: Point, others: Point[], width: number, height: number): Point[] {
  let area: Point[] = [[0, 0], [width, 0], [width, height], [0, height]];
  for (const other of others) {
    const across = other[0] - home[0];
    const down = other[1] - home[1];
    if (across === 0 && down === 0) continue;
    const limit = (other[0] ** 2 - home[0] ** 2 + other[1] ** 2 - home[1] ** 2) / 2;
    const beyond = ([x, y]: Point): number => x * across + y * down - limit;
    const kept: Point[] = [];
    area.forEach((corner, index) => {
      const next = area[(index + 1) % area.length]!;
      const from = beyond(corner);
      const to = beyond(next);
      if (from <= 0) kept.push(corner);
      if (from < 0 !== to < 0 && from !== to) {
        const part = from / (from - to);
        kept.push([corner[0] + (next[0] - corner[0]) * part, corner[1] + (next[1] - corner[1]) * part]);
      }
    });
    area = kept;
  }
  return area;
}

export interface Spot {
  at: Point;
  closest: boolean;
}

export interface Homes {
  spots: Record<string, Spot[]>;
  closestShare: Record<string, number>;
  closest: Point[];
}

export function homesOn(frame: MapFrame, shapes: Shapes, empty: Ring[][], home: Point, others: Point[]): Homes {
  const closest = closestArea(home, others, frame.width, frame.height);
  const ring = [closest as Ring];
  const spots: Homes['spots'] = {};
  const closestShare: Homes['closestShare'] = {};
  for (const [zip, rings] of Object.entries(shapes)) {
    const found = spotsIn(zip, rings, empty).map(([longitude, latitude]): Spot => {
      const at = frame.point(longitude, latitude);
      return { at, closest: inside(at, ring) };
    });
    spots[zip] = found;
    closestShare[zip] = found.length === 0 ? 0 : found.filter((spot) => spot.closest).length / found.length;
  }
  return { spots, closestShare, closest };
}

export function consumersIn(zip: ZipArea, uses: BandUse[], age: AgeChoice, use: UseChoice): number {
  return uses
    .filter((entry) => age === 'all' || entry.band.key === age)
    .reduce((total, entry) => total + ((zip[entry.band.key] ?? 0) * entry.part * (use === 'all' ? 100 : use === 'daily' ? entry.daily : entry.routes[use])) / 100, 0);
}

export interface GroupHome {
  zip: ZipArea;
  consumers: number;
  closest: number;
}

export function groupHomes(zips: ZipArea[], homes: Homes, countOf: (zip: ZipArea) => number): GroupHome[] {
  return zips
    .map((zip) => {
      const consumers = countOf(zip);
      return { zip, consumers, closest: consumers * (homes.closestShare[zip.zip] ?? 0) };
    })
    .sort((a, b) => b.consumers - a.consumers || a.zip.zip.localeCompare(b.zip.zip));
}

export interface DotPaths {
  closest: string;
  others: string;
  top: string;
  dots: number;
}

export function peoplePerDot(people: number): number {
  return people >= 10000 ? CONSUMERS_PER_DOT : people >= 2500 ? 25 : 10;
}

const TOP_ZIPS = 5;

export const leaders = (groups: GroupHome[]): GroupHome[] => groups.slice(0, TOP_ZIPS).filter((group) => group.consumers > 0);

export function dotPaths(groups: GroupHome[], homes: Homes, perDot: number = CONSUMERS_PER_DOT, top: string[] = []): DotPaths {
  const paths = { closest: '', others: '', top: '', dots: 0 };
  let counted = 0;
  for (const { zip, consumers } of groups) {
    const before = Math.round(counted / perDot);
    counted += consumers;
    for (const spot of (homes.spots[zip.zip] ?? []).slice(0, Math.round(counted / perDot) - before)) {
      paths[spot.closest ? 'closest' : top.includes(zip.zip) ? 'top' : 'others'] += `M${spot.at[0].toFixed(1)} ${spot.at[1].toFixed(1)}h0`;
      paths.dots += 1;
    }
  }
  return paths;
}

const USE_WORDS: Record<UseChoice, string> = { all: '', smoke: ' who smoke flower or pre-rolls', vape: ' who vape', dab: ' who use concentrates', eat: ' who eat edibles', daily: ' who use on 20 or more days a month' };

export type SexChoice = 'all' | Sex;

export const SEX_CHOICES: Array<{ id: SexChoice; label: string }> = [
  { id: 'all', label: 'Everyone' },
  { id: 'women', label: 'Women' },
  { id: 'men', label: 'Men' },
];

export function groupWords(age: AgeChoice, use: UseChoice, sex: SexChoice = 'all'): string {
  const band = AGE_BANDS.find((candidate) => candidate.key === age);
  return `${sex === 'all' ? 'consumers' : sex}${band === undefined ? '' : ` aged ${band.label}`}${sex !== 'all' && use === 'all' ? ' who use cannabis' : USE_WORDS[use]}`;
}
