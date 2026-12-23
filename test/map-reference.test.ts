import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Demographics } from '../src/shared/api';
import { eased, shownLabels, viewBoxAt, type MapContext, type MapLabel } from '../web/app/demographics/context';
import { boundsOf, frameOf, mapFrame, type Ring, type Shapes } from '../web/app/demographics/projection';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken } from './support/site';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const shapes = JSON.parse(read('web/app/data/zip-shapes.json')) as Shapes;
const context = JSON.parse(read('web/app/data/map-context.json')) as MapContext;
const PAD = 0.013;
let database: LocalDatabase;
let data: Demographics;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  const site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  const token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  data = (await (await site.signedIn(token, '/api/demographics')).json()) as Demographics;
});

afterAll(async () => {
  await database.close();
});

function within(points: Ring, [west, south, east, north]: [number, number, number, number], pad: number): boolean {
  return points.every(([longitude, latitude]) => longitude >= west - pad && longitude <= east + pad && latitude >= south - pad && latitude <= north + pad);
}

describe('the map reference file', () => {
  it('covers the same area as the zip code outlines and stays inside it', () => {
    expect(context.bounds).toEqual(boundsOf(shapes));
    for (const road of context.roads) for (const line of road.lines) expect([road.name, within(line, context.bounds, PAD)]).toEqual([road.name, true]);
    for (const area of [...context.water, ...context.parks]) for (const ring of area.rings) expect([area.name, within(ring, context.bounds, PAD)]).toEqual([area.name, true]);
    for (const label of context.labels) expect([label.text, within([label.at], context.bounds, 0)]).toEqual([label.text, true]);
  });

  it('holds the six interstates, the main streets near the store, the parks and the river', () => {
    const interstates = context.roads.filter((road) => road.kind === 'interstate').map((road) => road.name);
    expect(interstates).toEqual(['I-64', 'I-44', 'I-55', 'I-70', 'I-170', 'I-270']);
    const streets = context.roads.filter((road) => road.kind === 'street').map((road) => road.name);
    for (const name of ['Hampton Ave', 'McCausland Ave', 'Kingshighway Blvd', 'Skinker Blvd', 'Clayton Rd', 'Manchester Rd', 'Big Bend Blvd', 'Oakland Ave']) expect(streets).toContain(name);
    for (const road of context.roads) expect(road.lines.every((line) => line.length >= 2)).toBe(true);
    for (const name of ['Forest Park', 'Tower Grove Park', 'Carondelet Park', 'Missouri Botanical Garden']) expect(context.parks.map((park) => park.name)).toContain(name);
    expect(context.water.map((water) => water.name)).toEqual(expect.arrayContaining(['Mississippi River', 'River des Peres']));
    for (const area of [...context.water, ...context.parks]) expect(area.rings.every((ring) => ring.length >= 4)).toBe(true);
  });

  it('names every interstate, the nearby cities, Forest Park and the river in the whole-area view, and the store neighborhood in the closer view', () => {
    const first = context.labels.filter((label) => label.level === 1);
    for (const shield of ['64', '44', '55', '70', '170', '270']) expect(first.some((label) => label.kind === 'shield' && label.text === shield)).toBe(true);
    for (const city of ['Clayton', 'Maplewood', 'Brentwood', 'University City', 'Webster Groves', 'Ladue']) expect(first.some((label) => label.kind === 'city' && label.text === city)).toBe(true);
    expect(first.some((label) => label.kind === 'park' && label.text === 'Forest Park')).toBe(true);
    expect(first.some((label) => label.kind === 'water' && label.text === 'Mississippi River')).toBe(true);
    const second = context.labels.filter((label) => label.level === 2);
    for (const name of ['Hi-Pointe', 'Richmond Heights', 'McCausland Ave', 'Oakland Ave']) expect(second.some((label) => label.text === name)).toBe(true);
    const named = context.labels.filter((label) => label.kind !== 'shield').map((label) => `${label.kind}:${label.text}`);
    expect(new Set(named).size).toBe(named.length);
  });

  it('keeps the whole-area names clear of each other', () => {
    const frame = mapFrame(shapes, 760, 14);
    const size = { shield: 9.5, city: 11.5, neighborhood: 9.5, park: 10, water: 10.5, landmark: 9, street: 8.5 };
    const box = (label: MapLabel): [number, number, number, number] => {
      const [x, y] = frame.point(label.at[0], label.at[1]);
      const wide = label.text.length * size[label.kind] * 0.56 + (label.kind === 'shield' ? 8 : 4);
      const tall = size[label.kind] * 1.25 + (label.kind === 'shield' ? 5 : 0);
      const turn = ((label.angle ?? 0) * Math.PI) / 180;
      const across = Math.abs(wide * Math.cos(turn)) + Math.abs(tall * Math.sin(turn));
      const down = Math.abs(wide * Math.sin(turn)) + Math.abs(tall * Math.cos(turn));
      return [x - across / 2, y - down / 2, x + across / 2, y + down / 2];
    };
    const first = context.labels.filter((label) => label.level === 1);
    const clashes: string[] = [];
    first.forEach((a, index) => {
      for (const b of first.slice(index + 1)) {
        const [one, two] = [box(a), box(b)];
        if (!(one[2] < two[0] || two[2] < one[0] || one[3] < two[1] || two[3] < one[1])) clashes.push(`${a.text} and ${b.text}`);
      }
    });
    expect(clashes).toEqual([]);
  });

  it('draws a zoomed-out St. Louis area with its interstates, rivers and towns, and the zip code map inside it', () => {
    const [west, south, east, north] = context.wide.bounds;
    expect(west).toBeLessThan(context.bounds[0]);
    expect(south).toBeLessThan(context.bounds[1]);
    expect(east).toBeGreaterThan(context.bounds[2]);
    expect(north).toBeGreaterThan(context.bounds[3]);
    expect(context.wide.roads.map((road) => road.name)).toEqual(['I-170', 'I-255', 'I-270', 'I-44', 'I-55', 'I-64', 'I-70']);
    expect(context.wide.water.map((water) => water.name).sort()).toEqual(['Meramec River', 'Mississippi River', 'Missouri River']);
    for (const town of ['St. Charles', 'Chesterfield', 'Florissant', 'Arnold', 'Belleville', 'East St. Louis', 'Lambert airport']) expect(context.wide.places.map((place) => place.name)).toContain(town);
    for (const place of context.wide.places) expect([place.name, within([place.at], context.wide.bounds, 0)]).toEqual([place.name, true]);
  });

  it('is small enough to load with the page', () => {
    expect(statSync(join(ROOT, 'web/app/data/map-context.json')).size).toBeLessThan(90_000);
  });
});

describe('the area shown on the map', () => {
  const frame = mapFrame(shapes, 760, 14);

  it('is the whole map before zooming and a third of it, centered on the store, after', () => {
    expect(viewBoxAt(frame, [300, 300], 3, 0)).toEqual({ x: 0, y: 0, width: frame.width, height: frame.height });
    const near = viewBoxAt(frame, [300, 300], 3, 1);
    expect(near.width).toBeCloseTo(frame.width / 3, 6);
    expect(near.height).toBeCloseTo(frame.height / 3, 6);
    expect(near.x + near.width / 2).toBeCloseTo(300, 6);
    expect(near.y + near.height / 2).toBeCloseTo(300, 6);
    const half = viewBoxAt(frame, [300, 300], 3, 0.5);
    expect(half.width).toBeCloseTo(frame.width / 2, 6);
  });

  it('never runs past the edge of the map', () => {
    const corner = viewBoxAt(frame, [5, frame.height - 5], 3, 1);
    expect(corner.x).toBe(0);
    expect(corner.y).toBeCloseTo(frame.height - corner.height, 6);
  });

  it('holds Hi-Pointe and all seven competitors in the closer view', () => {
    const home = data.stores.find((store) => store.isHiPointe)!;
    const near = viewBoxAt(frame, frame.point(home.longitude, home.latitude), context.near.zoom, 1);
    expect(data.stores).toHaveLength(8);
    for (const store of data.stores) {
      const [x, y] = frame.point(store.longitude, store.latitude);
      expect([store.name, x > near.x + 12 && x < near.x + near.width - 12 && y > near.y + 12 && y < near.y + near.height - 12]).toEqual([store.name, true]);
    }
  });

  it('eases from start to finish without overshooting', () => {
    expect([eased(0), eased(0.5), eased(1)]).toEqual([0, 0.5, 1]);
    for (const part of [0.1, 0.3, 0.7, 0.9]) {
      expect(eased(part)).toBeGreaterThan(0);
      expect(eased(part)).toBeLessThan(1);
    }
  });

  it('shows the closer names only in the closer view, and each kind only with its tick box', () => {
    const labels: MapLabel[] = [
      { text: '64', kind: 'shield', at: [0, 0], level: 1 },
      { text: 'Clayton', kind: 'city', at: [0, 0], level: 1 },
      { text: 'Forest Park', kind: 'park', at: [0, 0], level: 1 },
      { text: 'Mississippi River', kind: 'water', at: [0, 0], level: 1 },
      { text: 'Hi-Pointe', kind: 'neighborhood', at: [0, 0], level: 2 },
      { text: 'Oakland Ave', kind: 'street', at: [0, 0], level: 2 },
    ];
    const texts = (...args: Parameters<typeof shownLabels>): string[] => shownLabels(...args).map((label) => label.text);
    expect(texts(labels, 'all', true, true, true)).toEqual(['64', 'Clayton', 'Forest Park', 'Mississippi River']);
    expect(texts(labels, 'near', true, true, true)).toEqual(['64', 'Clayton', 'Forest Park', 'Mississippi River', 'Hi-Pointe', 'Oakland Ave']);
    expect(texts(labels, 'near', false, true, true)).toEqual(['64', 'Forest Park', 'Mississippi River', 'Oakland Ave']);
    expect(texts(labels, 'near', true, false, true)).toEqual(['Clayton', 'Forest Park', 'Mississippi River', 'Hi-Pointe']);
    expect(texts(labels, 'near', true, true, false)).toEqual(['64', 'Clayton', 'Hi-Pointe', 'Oakland Ave']);
  });

  it('draws an open line for a road and a closed ring for an area, from the same bounds as the zip codes', () => {
    const frameFromBounds = frameOf(boundsOf(shapes), 760, 14);
    expect([frameFromBounds.width, frameFromBounds.height]).toEqual([frame.width, frame.height]);
    const road: Ring = [
      [-90.3, 38.63],
      [-90.29, 38.64],
    ];
    expect(frame.line(road)).toMatch(/^M[\d.]+ [\d.]+L[\d.]+ [\d.]+$/);
    expect(frame.path([road])).toBe(`${frame.line(road)}Z`);
  });
});

describe('the map on the page', () => {
  const page = read('web/app/pages/DemographicsPage.tsx');
  const css = read('web/app/styles/demographics.css');

  it('draws water and parks, then roads, then the names, under the store marks', () => {
    const order = ['<MapGround ', '<MapRoads ', 'class={`zip-label', '<MapNames ', 'class="map-dispensary"', 'class="map-pin map-competitor"', 'class="map-pin map-home"'].map((part) => page.indexOf(part));
    expect(order.every((at) => at > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('lets the reader choose the area shown and what is drawn, and still works without the reference file', () => {
    expect(page).toMatch(/const MAP_VIEWS: MapView\[\] = \['all', 'near'\];/);
    expect(page).toMatch(/\['roads', 'Roads'\],\s*\['parks', 'Parks and water'\],\s*\['names', 'Place names'\],\s*\['others', 'Other licensed dispensaries'\]/);
    expect(page).toMatch(/MAP_LAYERS\.filter\(\(\[layer\]\) => layer === 'others' \|\| data\.context !== null\)/);
    expect(page).toMatch(/\{data\.context !== null && \(\s*<div class="field">/);
    expect(read('web/app/demographics-store.ts')).toMatch(/shapes === null \? null : \{ \.\.\.data\.data, shapes, context \}/);
  });

  it('moves between the two areas smoothly, and at once for a reader who asked for less motion', () => {
    expect(page).toMatch(/if \(matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches\) \{\s*progress\.current = to;\s*return place\(to\);/);
    expect(page).toMatch(/place\(from \+ \(to - from\) \* eased\(part\)\);/);
    expect(page).toMatch(/return \(\) => cancelAnimationFrame\(frameId\);/);
    expect(page).toMatch(/svg\.current\?\.style\.setProperty\('--z', \(1 \+ \(zoom - 1\) \* amount\)\.toFixed\(3\)\);/);
  });

  it('keeps names, marks and lines the same size on screen when zoomed in', () => {
    expect(css).toMatch(/\.zip-label \{[^}]*stroke-width: calc\(3px \/ var\(--z\)\);[^}]*font-size: calc\(11px \/ var\(--z\)\);/);
    expect(css).toMatch(/\.map-pin \{\s*transform: scale\(calc\(1 \/ var\(--z\)\)\);\s*transform-box: fill-box;\s*transform-origin: center;/);
    expect(css).toMatch(/\.map-name \{[^}]*font-size: calc\(9\.5px \/ var\(--z\)\);/);
    expect(css).toMatch(/\.map-road-interstate \.map-road-core \{\s*stroke-width: calc\(2\.4px \/ var\(--z\)\);/);
    expect(css).toMatch(/\.zip-map \{\s*--z: 1;/);
  });

  it('gives the map the full width of its panel, with the zip code detail under it', () => {
    expect(css).toMatch(/\.zip-map-layout \{\s*display: grid;\s*grid-template-columns: minmax\(0, 1fr\);/);
    expect(css).not.toMatch(/minmax\(0, 1\.55fr\)/);
    expect(page).toMatch(/<div class="zip-detail-head">[\s\S]*<div class="zip-detail-groups">/);
  });

  it('says where the roads, names and parks come from', () => {
    expect(page).toContain('Roads, rivers, city names and campuses are from the U.S. Census Bureau, 2025. St. Louis neighborhoods and city parks are from the City of St. Louis.');
  });

  it('shows where the map sits in the wider area, with the store marked', () => {
    const part = read('web/app/parts/MapReference.tsx');
    expect(part).toMatch(/<figcaption class="zip-key-title">Where this map sits in the St\. Louis area<\/figcaption>/);
    expect(part).toMatch(/<rect class="locator-box"/);
    expect(part).toMatch(/\{mark !== null && <path class="locator-home"/);
    expect(page).toMatch(/\{context !== null && <AreaLocator context=\{context\} home=\{homeStore === undefined \? null : \[homeStore\.longitude, homeStore\.latitude\]\} \/>\}/);
  });
});
