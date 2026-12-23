import type { GroundIndex, Point } from './ground';
import { onScreen, type Camera, type Sight } from './camera';

export type LabelKind = 'own' | 'store' | 'value' | 'place' | 'landmark' | 'street' | 'shield' | 'traffic';

export interface MapMark {
  id: string;
  text: string;
  detail?: string;
  kind: LabelKind;
  x: number;
  y: number;
  z?: number;
  rank: number;
  farthest: number;
  closest?: number;
  angle?: number;
  chosen?: boolean;
}

export interface PlacedLabel {
  mark: MapMark;
  x: number;
  y: number;
  turn: number;
}

const SIZE: Record<LabelKind, { wide: number; tall: number }> = {
  own: { wide: 8.2, tall: 24 },
  store: { wide: 6.8, tall: 20 },
  value: { wide: 7.4, tall: 32 },
  place: { wide: 7.2, tall: 18 },
  landmark: { wide: 6.4, tall: 18 },
  street: { wide: 6, tall: 14 },
  shield: { wide: 9, tall: 20 },
  traffic: { wide: 7, tall: 20 },
};

export const MOST_LABELS = 90;

export function groundMarks(index: GroundIndex): MapMark[] {
  const at = index.unit;
  return [
    ...index.places.map(([text, level, x, y]): MapMark => ({ id: `place:${text}`, text, kind: 'place', x: x * at, y: y * at, rank: 40 + level * 5, farthest: level === 1 ? 45_000 : level === 2 ? 15_000 : 17_000, closest: level === 1 ? 2500 : 500 })),
    ...index.landmarks.map(([text, level, x, y]): MapMark => ({ id: `landmark:${text}`, text, kind: 'landmark', x: x * at, y: y * at, rank: 30 + level * 4, farthest: level === 1 ? 45_000 : level === 2 ? 14_000 : 6500 })),
    ...index.streets.map(([text, level, x, y, angle], each): MapMark => ({ id: `street:${each}`, text, kind: 'street', x: x * at, y: y * at, angle, rank: 60 + level * 5 + Math.hypot(x, y) / 100_000, farthest: [0, 11_000, 7500, 4500, 2000][level]! })),
    ...index.shields.map(([text, x, y], each): MapMark => ({ id: `shield:${each}`, text: text === '64' ? '64 / 40' : text, kind: 'shield', x: x * at, y: y * at, rank: 35, farthest: 45_000, closest: 1500 })),
  ];
}

export function placed(marks: MapMark[], camera: Camera, sight: Sight): PlacedLabel[] {
  const taken: Array<[number, number, number, number]> = [];
  const shown: PlacedLabel[] = [];
  const ordered = [...marks].sort((a, b) => Number(b.chosen ?? false) - Number(a.chosen ?? false) || a.rank - b.rank);
  for (const mark of ordered) {
    if (shown.length >= MOST_LABELS) break;
    if (!mark.chosen && (camera.distance > mark.farthest || camera.distance < (mark.closest ?? 0))) continue;
    const spot = onScreen(sight, mark.x, mark.y, mark.z ?? 0);
    if (spot === null || spot.x < -20 || spot.y < 8 || spot.x > sight.width + 20 || spot.y > sight.height - 4) continue;
    if (mark.kind === 'street' && spot.depth > mark.farthest * 1.6) continue;
    if (mark.kind !== 'own' && !mark.chosen && spot.depth > mark.farthest * 2.6) continue;
    let turn = 0;
    if (mark.kind === 'street') {
      const reach = Math.max(20, spot.depth * 0.02);
      const way = ((mark.angle ?? 0) * Math.PI) / 180;
      const next = onScreen(sight, mark.x + Math.cos(way) * reach, mark.y + Math.sin(way) * reach);
      if (next === null) continue;
      turn = Math.atan2(next.y - spot.y, next.x - spot.x);
      if (turn > Math.PI / 2) turn -= Math.PI;
      if (turn < -Math.PI / 2) turn += Math.PI;
    }
    const size = SIZE[mark.kind];
    const wide = Math.max(mark.text.length, (mark.detail ?? '').length) * size.wide + 10;
    const [across, down] = [Math.abs(Math.cos(turn)) * wide + Math.abs(Math.sin(turn)) * size.tall, Math.abs(Math.sin(turn)) * wide + Math.abs(Math.cos(turn)) * size.tall];
    const raised = mark.kind === 'street' || mark.kind === 'place' || mark.kind === 'shield' ? 0 : size.tall / 2 + 4;
    const box: [number, number, number, number] = [spot.x - across / 2, spot.y - raised - down / 2, spot.x + across / 2, spot.y - raised + down / 2];
    if (!mark.chosen && taken.some((other) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1])) continue;
    taken.push(box);
    shown.push({ mark, x: spot.x, y: spot.y - raised, turn });
  }
  return shown;
}

export function nearestMark(marks: MapMark[], sight: Sight, x: number, y: number, reach: number): MapMark | null {
  let best: MapMark | null = null;
  let closest = reach;
  for (const mark of marks) {
    for (const z of [0, mark.z ?? 0]) {
      const spot = onScreen(sight, mark.x, mark.y, z);
      if (spot === null) continue;
      const gap = Math.hypot(spot.x - x, spot.y - y);
      if (gap < closest) {
        closest = gap;
        best = mark;
      }
    }
  }
  return best;
}

export const degreesOf = (angle: number): number => (angle * 180) / Math.PI;

export function compass(heading: number): string {
  const names = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  return names[Math.round(degreesOf(heading) / 45 + 8) % 8]!;
}

export type { Point };
