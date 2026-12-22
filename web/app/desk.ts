import { DESK, type DeskPlace } from '../../src/shared/api';

export interface Placed extends DeskPlace {
  id: number;
}

export type Grip = 'move' | 'size';

export const KEY_STEP = 16;
export const BIG_STEP = 64;

export function clampPlace(place: DeskPlace): DeskPlace {
  const w = Math.round(Math.min(DESK.maxWidth, Math.max(DESK.minWidth, place.w)));
  const h = Math.round(Math.min(DESK.maxHeight, Math.max(DESK.minHeight, place.h)));
  const x = Math.round(Math.min(DESK.width - w, Math.max(0, place.x)));
  const y = Math.round(Math.min(DESK.height - h, Math.max(0, place.y)));
  return { x, y, w, h, z: place.z };
}

export function dragged(start: DeskPlace, acrossPx: number, downPx: number, grip: Grip): DeskPlace {
  if (grip === 'move') return clampPlace({ ...start, x: start.x + acrossPx, y: start.y + downPx });
  const w = Math.min(DESK.width - start.x, start.w + acrossPx);
  const h = Math.min(DESK.height - start.y, start.h + downPx);
  return clampPlace({ ...start, w, h });
}

export function keyed(start: DeskPlace, key: string, shift: boolean, sizing: boolean): DeskPlace | null {
  const step = shift ? BIG_STEP : KEY_STEP;
  const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
  const move = moves[key];
  if (move === undefined) return null;
  return sizing ? clampPlace({ ...start, w: start.w + move[0], h: start.h + move[1] }) : clampPlace({ ...start, x: start.x + move[0], y: start.y + move[1] });
}

export function topZ(pieces: Placed[]): number {
  return pieces.reduce((top, piece) => Math.max(top, piece.z), 0);
}

export function raised(pieces: Placed[], id: number): Placed | null {
  const piece = pieces.find((entry) => entry.id === id);
  if (piece === undefined) return null;
  const top = topZ(pieces);
  if (piece.z === top && pieces.filter((entry) => entry.z === top).length === 1) return null;
  return { ...piece, z: top + 1 };
}

export function inColumn<T extends Placed>(pieces: T[]): T[] {
  return [...pieces].sort((a, b) => a.y - b.y || a.x - b.x || a.id - b.id);
}

export function swapped(pieces: Placed[], id: number, direction: -1 | 1): Placed[] {
  const order = inColumn(pieces);
  const at = order.findIndex((piece) => piece.id === id);
  const other = order[at + direction];
  if (at < 0 || other === undefined) return [];
  const piece = order[at]!;
  if (piece.x === other.x && piece.y === other.y) return [{ ...piece, y: clampPlace({ ...piece, y: other.y + direction }).y }];
  return [
    { ...piece, x: other.x, y: other.y },
    { ...other, x: piece.x, y: piece.y },
  ].map((entry) => ({ ...entry, ...clampPlace(entry) }));
}

export function deskExtent(pieces: DeskPlace[], viewWidth: number, viewHeight: number): { width: number; height: number } {
  const right = pieces.reduce((edge, piece) => Math.max(edge, piece.x + piece.w), 0);
  const bottom = pieces.reduce((edge, piece) => Math.max(edge, piece.y + piece.h), 0);
  return { width: Math.min(DESK.width, Math.max(viewWidth, right + 240)), height: Math.min(DESK.height, Math.max(viewHeight, bottom + 240)) };
}

export function changedPlaces(before: Placed[], after: Placed[]): Placed[] {
  return after.filter((piece) => {
    const old = before.find((entry) => entry.id === piece.id);
    return old === undefined || old.x !== piece.x || old.y !== piece.y || old.w !== piece.w || old.h !== piece.h || old.z !== piece.z;
  });
}

export function currentView(): { x: number; y: number; w: number } | undefined {
  const mat = document.querySelector<HTMLElement>('.desk-mat:not(.is-column)');
  if (mat === null) return undefined;
  const drawer = document.querySelector<HTMLElement>('.desk-drawer');
  const covered = drawer === null ? 0 : Math.min(drawer.offsetWidth, mat.clientWidth - 200);
  const fromLeft = drawer?.classList.contains('is-left') === true ? covered : 0;
  return { x: Math.round(mat.scrollLeft) + fromLeft, y: Math.round(mat.scrollTop), w: Math.max(1, mat.clientWidth - covered) };
}
