import type { Ring } from './projection';
import type { MapLabel } from './context';
import { inside, type Point } from './dots';

export interface Box {
  at: Point;
  wide: number;
  tall: number;
}

export const TOP_LABEL_WIDE = 74;
export const TOP_LABEL_TALL = 38;

const REACH = 66;
const STEP = 6;
const COVERED = 0.12;
const LETTER = 0.56;
const NAME_SIZE: Record<string, number> = { city: 11.5, street: 8.5, landmark: 9, shield: 12 };

export function nameBox(label: Pick<MapLabel, 'kind' | 'text' | 'angle'>, at: Point, scale: number): Box {
  const size = (NAME_SIZE[label.kind] ?? 10) * scale;
  const long = label.text.length * size * LETTER;
  const turn = ((label.angle ?? 0) * Math.PI) / 180;
  const across = Math.abs(Math.cos(turn));
  const down = Math.abs(Math.sin(turn));
  return { at, wide: long * across + size * down, tall: long * down + size * across };
}

export function overlap(a: Box, b: Box): number {
  const wide = Math.min(a.at[0] + a.wide / 2, b.at[0] + b.wide / 2) - Math.max(a.at[0] - a.wide / 2, b.at[0] - b.wide / 2);
  const tall = Math.min(a.at[1] + a.tall / 2, b.at[1] + b.tall / 2) - Math.max(a.at[1] - a.tall / 2, b.at[1] - b.tall / 2);
  return wide <= 0 || tall <= 0 ? 0 : wide * tall;
}

export const covers = (labels: Box[], name: Box): boolean => labels.some((label) => overlap(label, name) > name.wide * name.tall * COVERED);

export function labelSpots(areas: Array<{ at: Point; rings: Ring[] }>, stores: Box[], names: Box[], scale: number): Box[] {
  const placed: Box[] = [];
  for (const { at, rings } of areas) {
    let best: Box | null = null;
    let least = Infinity;
    for (let across = -REACH; across <= REACH; across += STEP) {
      for (let down = -REACH; down <= REACH; down += STEP) {
        const box: Box = { at: [at[0] + across, at[1] + down], wide: TOP_LABEL_WIDE * scale, tall: TOP_LABEL_TALL * scale };
        const hidden = [...stores, ...placed].reduce((sum, other) => sum + overlap(box, other), 0);
        const cost = hidden * 50 + names.reduce((sum, name) => sum + overlap(box, name), 0) + Math.hypot(across, down) + (inside(box.at, rings) ? 0 : 5000);
        if (cost < least) {
          best = box;
          least = cost;
        }
      }
    }
    placed.push(best!);
  }
  return placed;
}
