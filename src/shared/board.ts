import { BOARD, DESK, type DeskPlace, type PanelRect } from './api';

export const GRID_COLUMN_PX = 90;
export const GRID_ROW_PX = 48;

export function gridPlace(rect: PanelRect): { x: number; y: number; w: number; h: number } {
  return { x: (rect.col - 1) * GRID_COLUMN_PX + 24, y: (rect.row - 1) * GRID_ROW_PX + 24, w: rect.width * GRID_COLUMN_PX - 12, h: rect.height * GRID_ROW_PX - 12 };
}

export function overlaps(a: PanelRect, b: PanelRect): boolean {
  return a.col < b.col + b.width && b.col < a.col + a.width && a.row < b.row + b.height && b.row < a.row + a.height;
}

export function firstFree(taken: PanelRect[], width: number, height: number): PanelRect {
  for (let row = 1; row <= BOARD.maxRow; row += 1) {
    for (let col = 1; col + width - 1 <= BOARD.columns; col += 1) {
      const spot = { col, row, width, height };
      if (!taken.some((other) => overlaps(spot, other))) return spot;
    }
  }
  return { col: 1, row: BOARD.maxRow, width, height };
}

export interface DeskView {
  x: number;
  y: number;
  w: number;
}

export const DEFAULT_VIEW: DeskView = { x: 0, y: 0, w: 1200 };

const SPOT_GAP = 16;
const SPOT_STEP = 24;

export function freeSpot(taken: DeskPlace[], w: number, h: number, view: DeskView): { x: number; y: number } {
  const left = Math.min(Math.max(0, view.x + SPOT_STEP), DESK.width - w);
  const right = Math.max(left, Math.min(DESK.width, view.x + view.w) - w - SPOT_STEP);
  const clear = (x: number, y: number): boolean =>
    !taken.some((other) => x < other.x + other.w + SPOT_GAP && other.x < x + w + SPOT_GAP && y < other.y + other.h + SPOT_GAP && other.y < y + h + SPOT_GAP);
  for (let y = Math.min(Math.max(0, view.y + SPOT_STEP), DESK.height - h); y <= DESK.height - h; y += SPOT_STEP) {
    for (let x = left; x <= right; x += SPOT_STEP) {
      if (clear(x, y)) return { x, y };
    }
  }
  const top = taken.reduce((edge, other) => Math.max(edge, other.y + other.h), 0);
  return { x: left, y: Math.min(DESK.height - h, top + SPOT_GAP) };
}
