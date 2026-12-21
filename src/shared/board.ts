import { BOARD, type PanelRect } from './api';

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
