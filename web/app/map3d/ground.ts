export type Point = [number, number];
export type RoadClass = 'motorway' | 'ramp' | 'main' | 'second' | 'third' | 'minor';

export const ROAD_CLASSES: RoadClass[] = ['minor', 'third', 'second', 'main', 'ramp', 'motorway'];

export interface GroundIndex {
  unit: number;
  home: Point;
  metersPerDegree: Point;
  parts: Record<string, [string, number]>;
  zips: Record<string, { t: [number, number]; o: Point[][] }>;
  counted: Record<string, Point[][]>;
  streets: Array<[string, number, number, number, number]>;
  places: Array<[string, number, number, number]>;
  landmarks: Array<[string, number, number, number]>;
  shields: Array<[string, number, number]>;
}

type Numbers = Int16Array | Uint16Array | Uint32Array | Uint8Array;

const READERS: Record<string, { bytes: number; read: (buffer: ArrayBuffer, at: number, length: number) => Numbers }> = {
  '<i2': { bytes: 2, read: (buffer, at, length) => new Int16Array(buffer, at, length) },
  '<u2': { bytes: 2, read: (buffer, at, length) => new Uint16Array(buffer, at, length) },
  '<u4': { bytes: 4, read: (buffer, at, length) => new Uint32Array(buffer, at, length) },
  u1: { bytes: 1, read: (buffer, at, length) => new Uint8Array(buffer, at, length) },
};

export function readParts(index: Pick<GroundIndex, 'parts'>, buffer: ArrayBuffer): Record<string, Numbers> {
  const parts: Record<string, Numbers> = {};
  let at = 0;
  for (const [name, [type, length]] of Object.entries(index.parts)) {
    const reader = READERS[type]!;
    parts[name] = reader.read(buffer, at, length);
    at += Math.ceil((length * reader.bytes) / 4) * 4;
  }
  if (at !== buffer.byteLength) throw new Error('The map file does not match its index');
  return parts;
}

export function toMeters(index: Pick<GroundIndex, 'home' | 'metersPerDegree'>, longitude: number, latitude: number): Point {
  return [(longitude - index.home[0]) * index.metersPerDegree[0], (latitude - index.home[1]) * index.metersPerDegree[1]];
}

export interface Mesh {
  vertices: ArrayBuffer;
  indices: Uint32Array;
}

export const RIBBON_BYTES = 8;

export function ribbon(points: ArrayLike<number>, lengths: ArrayLike<number>): Mesh {
  let count = 0;
  let segments = 0;
  for (let line = 0; line < lengths.length; line += 1) {
    count += lengths[line]!;
    segments += lengths[line]! - 1;
  }
  const vertices = new ArrayBuffer(count * 2 * RIBBON_BYTES);
  const view = new DataView(vertices);
  const indices = new Uint32Array(segments * 6);
  let vertex = 0;
  let index = 0;
  let from = 0;
  for (let line = 0; line < lengths.length; line += 1) {
    const length = lengths[line]!;
    for (let step = 0; step < length; step += 1) {
      const at = (from + step) * 2;
      const [x, y] = [points[at]!, points[at + 1]!];
      const before = step === 0 ? null : [x - points[at - 2]!, y - points[at - 1]!];
      const after = step === length - 1 ? null : [points[at + 2]! - x, points[at + 3]! - y];
      const unit = (way: number[] | null): Point => {
        if (way === null) return [0, 0];
        const size = Math.hypot(way[0]!, way[1]!) || 1;
        return [way[0]! / size, way[1]! / size];
      };
      const [a, b] = [unit(before), unit(after)];
      let [wayX, wayY] = [a[0] + b[0], a[1] + b[1]];
      const size = Math.hypot(wayX, wayY) || 1;
      wayX /= size;
      wayY /= size;
      const bend = before === null || after === null ? 1 : Math.max(0.5, Math.abs(wayX * b[0] + wayY * b[1]));
      for (const side of [1, -1]) {
        view.setInt16(vertex * RIBBON_BYTES, x, true);
        view.setInt16(vertex * RIBBON_BYTES + 2, y, true);
        view.setInt8(vertex * RIBBON_BYTES + 4, Math.round(((-wayY * side) / bend) * 63));
        view.setInt8(vertex * RIBBON_BYTES + 5, Math.round(((wayX * side) / bend) * 63));
        view.setInt8(vertex * RIBBON_BYTES + 6, side);
        vertex += 1;
      }
      if (step < length - 1) {
        const base = vertex - 2;
        indices.set([base, base + 1, base + 2, base + 1, base + 3, base + 2], index);
        index += 6;
      }
    }
    from += length;
  }
  return { vertices, indices };
}

export const BLOCK_BYTES = 12;
export const TALL_METERS = 20;

export interface Blocks extends Mesh {
  tall: number;
  own: [number, number];
}

function holds(points: ArrayLike<number>, from: number, count: number, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = count - 1; i < count; j = i, i += 1) {
    const [ax, ay, bx, by] = [points[(from + i) * 2]!, points[(from + i) * 2 + 1]!, points[(from + j) * 2]!, points[(from + j) * 2 + 1]!];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

function nearest(points: ArrayLike<number>, from: number, count: number, x: number, y: number): number {
  let best = Infinity;
  for (let step = 0; step < count; step += 1) best = Math.min(best, Math.hypot(points[(from + step) * 2]! - x, points[(from + step) * 2 + 1]! - y));
  return best;
}

export function blocks(counts: ArrayLike<number>, heights: ArrayLike<number>, points: ArrayLike<number>, triangles: ArrayLike<number>, own: Point): Blocks {
  let corners = 0;
  for (let each = 0; each < counts.length; each += 1) corners += counts[each]!;
  const vertices = new ArrayBuffer(corners * 5 * BLOCK_BYTES);
  const view = new DataView(vertices);
  const order: Array<{ each: number; from: number; triangle: number }> = [];
  let from = 0;
  let triangle = 0;
  let ownBuilding = -1;
  let closest = 80;
  for (let each = 0; each < counts.length; each += 1) {
    order.push({ each, from, triangle });
    const gap = holds(points, from, counts[each]!, own[0], own[1]) ? 0 : nearest(points, from, counts[each]!, own[0], own[1]);
    if (gap < closest) {
      closest = gap;
      ownBuilding = each;
    }
    from += counts[each]!;
    triangle += (counts[each]! - 2) * 3;
  }
  const rank = (each: number): number => (each === ownBuilding ? 0 : heights[each]! >= TALL_METERS ? 1 : 2);
  order.sort((a, b) => rank(a.each) - rank(b.each));
  const indices = new Uint32Array(triangle + corners * 6);
  let vertex = 0;
  let index = 0;
  let tall = 0;
  let ownEnd = 0;
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, top: number): number => {
    const at = vertex * BLOCK_BYTES;
    view.setInt16(at, x, true);
    view.setInt16(at + 2, y, true);
    view.setInt16(at + 4, z * 2, true);
    view.setInt8(at + 6, Math.round(nx * 127));
    view.setInt8(at + 7, Math.round(ny * 127));
    view.setInt8(at + 8, Math.round(nz * 127));
    view.setUint8(at + 9, top);
    vertex += 1;
    return vertex - 1;
  };
  for (const item of order) {
    const count = counts[item.each]!;
    const height = heights[item.each]!;
    let area = 0;
    for (let i = 0, j = count - 1; i < count; j = i, i += 1) area += points[(item.from + j) * 2]! * points[(item.from + i) * 2 + 1]! - points[(item.from + i) * 2]! * points[(item.from + j) * 2 + 1]!;
    const out = area > 0 ? 1 : -1;
    const roof = vertex;
    for (let i = 0; i < count; i += 1) put(points[(item.from + i) * 2]!, points[(item.from + i) * 2 + 1]!, height, 0, 0, 1, 255);
    for (let step = 0; step < (count - 2) * 3; step += 1) indices[index++] = roof + triangles[item.triangle + step]!;
    for (let i = 0, j = count - 1; i < count; j = i, i += 1) {
      const [ax, ay, bx, by] = [points[(item.from + j) * 2]!, points[(item.from + j) * 2 + 1]!, points[(item.from + i) * 2]!, points[(item.from + i) * 2 + 1]!];
      const size = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [((by - ay) / size) * out, (-(bx - ax) / size) * out];
      const first = put(ax, ay, 0, nx, ny, 0, 0);
      put(bx, by, 0, nx, ny, 0, 0);
      put(ax, ay, height, nx, ny, 0, 255);
      put(bx, by, height, nx, ny, 0, 255);
      indices.set([first, first + 1, first + 2, first + 1, first + 3, first + 2], index);
      index += 6;
    }
    if (rank(item.each) === 0) ownEnd = index;
    if (rank(item.each) <= 1) tall = index;
  }
  return { vertices, indices, tall, own: [0, ownEnd] };
}

export function insideRings(rings: Point[][], x: number, y: number): boolean {
  return rings.some((ring) => holds(ring.flat(), 0, ring.length, x, y));
}

export function lineLength(line: Point[]): number {
  let total = 0;
  for (let step = 1; step < line.length; step += 1) total += Math.hypot(line[step]![0] - line[step - 1]![0], line[step]![1] - line[step - 1]![1]);
  return total;
}

export function pointAlong(line: Point[], part: number): Point {
  let left = lineLength(line) * Math.min(1, Math.max(0, part));
  for (let step = 1; step < line.length; step += 1) {
    const [a, b] = [line[step - 1]!, line[step]!];
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= size) return [a[0] + ((b[0] - a[0]) * left) / (size || 1), a[1] + ((b[1] - a[1]) * left) / (size || 1)];
    left -= size;
  }
  return line.at(-1)!;
}
