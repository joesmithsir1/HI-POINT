import type { Point } from './ground';

export interface Camera {
  x: number;
  y: number;
  distance: number;
  heading: number;
  pitch: number;
}

export const FIELD = 0.48;
export const HALF_SEEN = 0.376;
const BACK = HALF_SEEN / Math.tan(FIELD / 2);
export const CLOSEST = 160;
export const FARTHEST = 42_000;
export const FLATTEST = 0.2;
export const STEEPEST = Math.PI / 2 - 0.001;
const EDGE = { west: -15_400, east: 10_400, south: -13_400, north: 11_000 };

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

export function kept(camera: Camera): Camera {
  return {
    x: clamp(camera.x, EDGE.west, EDGE.east),
    y: clamp(camera.y, EDGE.south, EDGE.north),
    distance: clamp(camera.distance, CLOSEST, FARTHEST),
    heading: Math.atan2(Math.sin(camera.heading), Math.cos(camera.heading)),
    pitch: clamp(camera.pitch, FLATTEST, STEEPEST),
  };
}

export type Matrix = Float32Array;

export interface Sight {
  matrix: Matrix;
  eye: [number, number, number];
  width: number;
  height: number;
  perPixel: number;
}

export function sightOf(camera: Camera, width: number, height: number): Sight {
  const { x, y, heading, pitch } = camera;
  const distance = camera.distance * BACK;
  const [sinH, cosH, sinP, cosP] = [Math.sin(heading), Math.cos(heading), Math.sin(pitch), Math.cos(pitch)];
  const forward = [sinH * cosP, cosH * cosP, -sinP] as const;
  const right = [cosH, -sinH, 0] as const;
  const up = [sinH * sinP, cosH * sinP, cosP] as const;
  const eye: [number, number, number] = [x - forward[0] * distance, y - forward[1] * distance, -forward[2] * distance];
  const near = Math.max(2, distance * 0.08);
  const far = distance * 5 + 30_000;
  const tall = 1 / Math.tan(FIELD / 2);
  const wide = tall / (width / height);
  const [a, b] = [(far + near) / (far - near), (2 * far * near) / (far - near)];
  const dot = (way: readonly [number, number, number]): number => -(way[0] * eye[0] + way[1] * eye[1] + way[2] * eye[2]);
  const depth = dot(forward);
  const matrix = new Float32Array([
    right[0] * wide, up[0] * tall, forward[0] * a, forward[0],
    right[1] * wide, up[1] * tall, forward[1] * a, forward[1],
    right[2] * wide, up[2] * tall, forward[2] * a, forward[2],
    dot(right) * wide, dot(up) * tall, depth * a - b, depth,
  ]);
  return { matrix, eye, width, height, perPixel: (2 * Math.tan(FIELD / 2)) / height };
}

export function onScreen({ matrix: m, width, height }: Sight, x: number, y: number, z = 0): { x: number; y: number; depth: number } | null {
  const w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
  if (w <= 0) return null;
  return {
    x: (((m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / w) * 0.5 + 0.5) * width,
    y: (0.5 - ((m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / w) * 0.5) * height,
    depth: w,
  };
}

export function onGround(camera: Camera, width: number, height: number, screenX: number, screenY: number): Point | null {
  const { eye } = sightOf(camera, width, height);
  const { heading, pitch } = camera;
  const reach = Math.tan(FIELD / 2);
  const across = ((screenX / width) * 2 - 1) * reach * (width / height);
  const upward = (1 - (screenY / height) * 2) * reach;
  const [sinH, cosH, sinP, cosP] = [Math.sin(heading), Math.cos(heading), Math.sin(pitch), Math.cos(pitch)];
  const ray = [sinH * cosP + cosH * across + sinH * sinP * upward, cosH * cosP - sinH * across + cosH * sinP * upward, -sinP + cosP * upward];
  if (ray[2]! >= -1e-4) return null;
  const far = -eye[2] / ray[2]!;
  return [eye[0] + ray[0]! * far, eye[1] + ray[1]! * far];
}

export function zoomedAt(camera: Camera, width: number, height: number, screenX: number, screenY: number, times: number): Camera {
  const before = onGround(camera, width, height, screenX, screenY);
  const next = kept({ ...camera, distance: camera.distance * times });
  const after = onGround(next, width, height, screenX, screenY);
  if (before === null || after === null) return next;
  const limit = next.distance * 0.5;
  return kept({ ...next, x: next.x + clamp(before[0] - after[0], -limit, limit), y: next.y + clamp(before[1] - after[1], -limit, limit) });
}

export function draggedBy(camera: Camera, width: number, height: number, from: Point, to: Point): Camera {
  const [start, end] = [onGround(camera, width, height, ...from), onGround(camera, width, height, ...to)];
  if (start === null || end === null) return camera;
  const limit = camera.distance;
  return kept({ ...camera, x: camera.x + clamp(start[0] - end[0], -limit, limit), y: camera.y + clamp(start[1] - end[1], -limit, limit) });
}

const smooth = (part: number): number => (part < 0.5 ? 4 * part ** 3 : 1 - (-2 * part + 2) ** 3 / 2);

export function flown(from: Camera, to: Camera, part: number): Camera {
  const along = smooth(clamp(part, 0, 1));
  const gap = Math.hypot(to.x - from.x, to.y - from.y);
  const lift = Math.max(0, gap * 0.9 - Math.max(from.distance, to.distance)) * Math.sin(Math.PI * along);
  const turn = Math.atan2(Math.sin(to.heading - from.heading), Math.cos(to.heading - from.heading));
  return {
    x: from.x + (to.x - from.x) * along,
    y: from.y + (to.y - from.y) * along,
    distance: Math.exp(Math.log(from.distance) + (Math.log(to.distance) - Math.log(from.distance)) * along) + lift,
    heading: from.heading + turn * along,
    pitch: from.pitch + (to.pitch - from.pitch) * along,
  };
}
