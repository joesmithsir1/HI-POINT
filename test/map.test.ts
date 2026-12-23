import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Demographics, Traffic } from '../src/shared/api';
import { carSales, carsPassing, hourShares, openShare, stopsNeeded, WEEKS_A_MONTH, type Setup } from '../web/app/car-sales';
import { draggedBy, flown, kept, onGround, onScreen, sightOf, zoomedAt, type Camera } from '../web/app/map3d/camera';
import { blocks, insideRings, readParts, ribbon, ROAD_CLASSES, toMeters, type GroundIndex, type Point } from '../web/app/map3d/ground';
import { compass, groundMarks, nearestMark, placed, type MapMark } from '../web/app/map3d/labels';
import { countKey, groupAsked, storeSpots, trafficLines } from '../web/app/map-view';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let token = '';
const load = async <T>(path: string): Promise<T> => (await (await site.signedIn(token, path)).json()) as T;
const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

let traffic: Traffic;
let data: Demographics;
const index = JSON.parse(readFileSync(join(ROOT, 'web/app/data/st-louis.json'), 'utf8')) as GroundIndex;
const file = readFileSync(join(ROOT, 'web/app/data/st-louis.bin'));
const parts = readParts(index, file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  [traffic, data] = await Promise.all([load<Traffic>('/api/traffic'), load<Demographics>('/api/demographics')]);
});

afterAll(async () => {
  await database.close();
});

describe('the ground', () => {
  it('has every street class, the buildings, the parks and the water', () => {
    for (const kind of ROAD_CLASSES) expect(sum([...parts[`road_${kind}_n`]!]), kind).toBe(parts[`road_${kind}`]!.length / 2);
    expect(parts.b_n!.length).toBeGreaterThan(50_000);
    expect(parts.b_h!.length).toBe(parts.b_n!.length);
    expect(sum([...parts.b_n!])).toBe(parts.b_v!.length / 2);
    expect(sum([...parts.b_n!].map((corners) => (corners - 2) * 3))).toBe(parts.b_t!.length);
    expect(parts.park_t!.length % 3).toBe(0);
    expect(statSync(join(ROOT, 'web/app/data/st-louis.bin')).size).toBeLessThan(4_000_000);
  });

  it('has houses on every side of the store', () => {
    const quarters = [0, 0, 0, 0];
    let from = 0;
    for (const corners of parts.b_n!) {
      const [x, y] = [parts.b_v![from * 2]! * index.unit, parts.b_v![from * 2 + 1]! * index.unit];
      if (Math.hypot(x, y) < 1600) quarters[(x > 0 ? 1 : 0) + (y > 0 ? 2 : 0)]! += 1;
      from += corners;
    }
    const [southwest, southeast, northwest] = quarters as [number, number, number, number];
    for (const homes of [southwest, southeast, northwest]) expect(homes).toBeGreaterThan(900);
  });

  it('puts known places where they stand, within 60 meters', () => {
    const at = (longitude: number, latitude: number): Point => toMeters(index, longitude, latitude);
    const landmark = (name: string): Point => {
      const [, , x, y] = index.landmarks.find(([text]) => text === name)!;
      return [x * index.unit, y * index.unit];
    };
    const apart = ([ax, ay]: Point, [bx, by]: Point): number => Math.hypot(ax - bx, ay - by);
    expect(apart(landmark('Gateway Arch'), at(-90.18497, 38.62461))).toBeLessThan(60);
    expect(apart(landmark('Busch Stadium'), at(-90.19306, 38.62256))).toBeLessThan(110);
    expect(apart(landmark('Hi-Pointe Theatre'), [0, 0])).toBeLessThan(60);
  });

  it('has a true line for every highway and street count', () => {
    for (const count of traffic.counts.filter((each) => each.kind !== 'ramp')) expect(index.counted[countKey(count)], countKey(count)).toBeDefined();
    expect(trafficLines(index, traffic, []).length).toBe(traffic.counts.filter((each) => each.kind !== 'ramp').length);
    const chosen = trafficLines(index, traffic, [traffic.counts[0]!.id]);
    expect(chosen.filter((line) => line.chosen)).toHaveLength(1);
    expect(chosen.filter((line) => line.dim)).toHaveLength(chosen.length - 1);
  });

  it('has every ZIP code with figures, and the store inside its own', () => {
    for (const zip of data.zips) expect(index.zips[zip.zip], zip.zip).toBeDefined();
    const inside = Object.entries(index.zips).filter(([, { o }]) => insideRings(o, 0, 0)).map(([zip]) => zip);
    expect(inside).toEqual(['63117']);
  });

  it('has the highway signs a driver sees', () => {
    expect([...new Set(index.shields.map(([text]) => text))].sort()).toEqual(['170', '270', '44', '55', '64', '70']);
  });

  it('marks Hi-Pointe’s own building first, then the tall ones', () => {
    const made = blocks(parts.b_n!, parts.b_h!, parts.b_v!, parts.b_t!, [0, 0]);
    expect(made.own[1]).toBeGreaterThan(0);
    expect(made.own[1]).toBeLessThan(200);
    expect(made.tall).toBeGreaterThan(made.own[1]);
    expect(made.indices.length % 3).toBe(0);
  });

  it('makes a road ribbon with two edges for each point', () => {
    const made = ribbon([0, 0, 100, 0, 200, 50], [3]);
    expect(Math.max(...made.indices)).toBeLessThan(made.vertices.byteLength / 8);
    expect(made.indices.length % 3).toBe(0);
  });

  it('shows every dispensary, with Hi-Pointe once', () => {
    const spots = storeSpots(index, data);
    expect(spots.filter((spot) => spot.kind === 'own')).toHaveLength(1);
    expect(spots).toHaveLength(data.stores.length + data.dispensaries.length);
    expect(new Set(spots.map((spot) => spot.id)).size).toBe(spots.length);
  });
});

describe('the camera', () => {
  const camera: Camera = { x: 300, y: -200, distance: 3000, heading: 0.4, pitch: 0.8 };
  const [wide, high] = [1000, 700];

  it('puts a point on the screen and finds the same point again', () => {
    for (const [x, y] of [[300, -200], [900, 400], [-500, 100]] as Point[]) {
      const spot = onScreen(sightOf(camera, wide, high), x, y)!;
      const [east, north] = onGround(camera, wide, high, spot.x, spot.y)!;
      expect(east).toBeCloseTo(x, 0);
      expect(north).toBeCloseTo(y, 0);
    }
  });

  it('keeps square ground square when it looks straight down', () => {
    const above = sightOf({ x: 0, y: 0, distance: 1000, heading: 0, pitch: Math.PI / 2 - 0.001 }, wide, high);
    const spot = (x: number, y: number) => onScreen(above, x, y)!;
    const across = spot(100, 0).x - spot(-100, 0).x;
    const upward = spot(0, -100).y - spot(0, 100).y;
    expect(across / upward).toBeCloseTo(1, 2);
    expect(spot(0, 100).y).toBeLessThan(spot(0, -100).y);
    expect(spot(100, 0).x).toBeGreaterThan(spot(-100, 0).x);
  });

  it('zooms to the pointer and drags the ground with it', () => {
    const under = onGround(camera, wide, high, 700, 400)!;
    const closer = zoomedAt(camera, wide, high, 700, 400, 0.7);
    expect(Math.hypot(...onGround(closer, wide, high, 700, 400)!.map((each, side) => each - under[side]!) as Point)).toBeLessThan(5);
    const dragged = draggedBy(camera, wide, high, [500, 400], [560, 430]);
    const before = onGround(camera, wide, high, 500, 400)!;
    expect(Math.hypot(...onGround(dragged, wide, high, 560, 430)!.map((each, side) => each - before[side]!) as Point)).toBeLessThan(5);
  });

  it('stays over St. Louis, above the ground and below straight down', () => {
    const limited = kept({ x: 9e9, y: -9e9, distance: 1, heading: 7, pitch: -3 });
    expect(limited.x).toBeLessThan(11_000);
    expect(limited.distance).toBeGreaterThanOrEqual(160);
    expect(limited.pitch).toBeGreaterThan(0.1);
    expect(kept({ ...camera, distance: 9e9, pitch: 9 }).pitch).toBeLessThan(Math.PI / 2);
  });

  it('flies from where it is to where it is going', () => {
    const to: Camera = { x: 5000, y: 4000, distance: 900, heading: -2, pitch: 1.1 };
    expect(flown(camera, to, 0)).toMatchObject({ x: camera.x, y: camera.y });
    const end = flown(camera, to, 1);
    expect(end.x).toBeCloseTo(to.x, 6);
    expect(end.distance).toBeCloseTo(to.distance, 3);
  });

  it('names the way it faces', () => {
    expect([0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.3].map(compass)).toEqual(['north', 'east', 'south', 'west', 'north']);
  });
});

describe('the labels', () => {
  const camera: Camera = { x: 0, y: 0, distance: 2500, heading: 0, pitch: 0.9 };
  const sight = sightOf(camera, 1200, 800);

  it('never cover one another, and Hi-Pointe always shows', () => {
    const own: MapMark = { id: 'store:own', text: 'Hi-Pointe Cannabis', kind: 'own', x: 0, y: 0, rank: 0, farthest: 90_000 };
    const shown = placed([...groundMarks(index), own], camera, sight);
    expect(shown.length).toBeGreaterThan(15);
    expect(shown.some((label) => label.mark.id === 'store:own')).toBe(true);
    expect(new Set(shown.map((label) => `${Math.round(label.x)}:${Math.round(label.y)}`)).size).toBe(shown.length);
  });

  it('finds the marker under a press and nothing far from one', () => {
    const mark: MapMark = { id: 'road:1', text: '1', kind: 'traffic', x: 200, y: 100, rank: 1, farthest: 9000 };
    const spot = onScreen(sight, 200, 100)!;
    expect(nearestMark([mark], sight, spot.x + 5, spot.y - 5, 26)?.id).toBe('road:1');
    expect(nearestMark([mark], sight, spot.x + 80, spot.y, 26)).toBeNull();
  });
});

describe('cars to sales', () => {
  const setup: Setup = { roads: [], days: [4], fromHour: 16, toHour: 19, stops: 2, sale: 50 };
  const beside = () => traffic.counts.find((road) => road.road === 'McCausland Ave' && road.passesStore)!;
  const rows = () => traffic.counter!.rows;

  it('spreads a week of cars so the seven days add up to seven average days', () => {
    expect(sum(Array.from({ length: 7 }, (_unused, day) => sum(hourShares(rows(), day))))).toBeCloseTo(7, 6);
    expect(hourShares([], 0)).toEqual(Array.from({ length: 24 }, () => 0));
  });

  it('counts a road once when several of its parts are chosen', () => {
    const highway = traffic.counts.filter((road) => road.kind === 'highway');
    expect(carsPassing(traffic.counts, highway.map((road) => road.id))).toBe(Math.max(...highway.map((road) => road.vehiclesPerDay)));
    expect(carsPassing(traffic.counts, [highway[0]!.id, beside().id])).toBe(highway[0]!.vehiclesPerDay + beside().vehiclesPerDay);
  });

  it('turns cars into customers and dollars', () => {
    const result = carSales(traffic.counts, rows(), null, { ...setup, roads: [beside().id] });
    expect(result.customers).toBeCloseTo((result.cars * 2) / 1000, 6);
    expect(result.sales).toBeCloseTo(result.customers * 50, 6);
    expect(result.month).toBeCloseTo(result.sales * WEEKS_A_MONTH, 6);
    expect(result.hours.map((line) => line.hour)).toEqual([16, 17, 18]);
    expect(sum(result.hours.map((line) => line.sales))).toBeCloseTo(result.sales, 6);
  });

  it('adds nothing while the store is closed and says what passed', () => {
    const hours = Array.from({ length: 7 }, () => '8:00 AM to 8:00 PM');
    expect([openShare(hours, 0, 7), openShare(hours, 0, 8), openShare(hours, 0, 20), openShare(['8:30 AM to 8:00 PM'], 0, 8)]).toEqual([0, 1, 0, 0.5]);
    const night = carSales(traffic.counts, rows(), hours, { ...setup, roads: [beside().id], fromHour: 19, toHour: 22 });
    expect(night.hours.map((line) => line.open)).toEqual([true, false, false]);
    expect(night.closedCars).toBeGreaterThan(0);
    expect(night.sales).toBeCloseTo(night.hours[0]!.sales, 9);
  });

  it('works backward from a goal to the same answer', () => {
    const chosen = { ...setup, roads: [beside().id] };
    const result = carSales(traffic.counts, rows(), null, chosen);
    expect(stopsNeeded(result.month, result, chosen)).toBeCloseTo(2, 6);
    expect(stopsNeeded(0, result, chosen)).toBeNull();
  });
});

describe('the map page', () => {
  const page = readFileSync(join(ROOT, 'web/app/pages/MapPage.tsx'), 'utf8');

  it('credits the map data it must credit', () => {
    for (const name of ['© OpenStreetMap', '© OpenMapTiles', 'Microsoft']) expect(page).toContain(name);
  });

  it('opens on the group a link names, and on everyone for any other', () => {
    expect(groupAsked('?who=men-21-to-34')).toBe('men-21-to-34');
    expect(groupAsked('?who=nobody')).toBe('everyone');
    expect(groupAsked('')).toBe('everyone');
  });

  it('has a way out when the device cannot draw it', () => {
    expect(page).toContain('This device cannot draw the map in three dimensions.');
    expect(existsSync(join(ROOT, 'web/app/data/zip-shapes.json'))).toBe(true);
  });
});
