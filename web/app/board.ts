import { BOARD, type PanelKind, type PanelRect, type ProjectPanel } from '../../src/shared/api';
import { overlaps } from '../../src/shared/board';

export { overlaps };

export interface Placed extends PanelRect {
  id: number;
}

export type Nudge = 'left' | 'right' | 'up' | 'down' | 'wider' | 'narrower' | 'taller' | 'shorter';

export const BOARD_PATH = (projectId: number): string => `/workspace/projects/${projectId}/board`;

export const PANEL_TITLES: Record<PanelKind, string> = {
  note: 'Note',
  tasks: 'Tasks',
  ideas: 'Ideas',
  materials: 'Saved from the site',
  material: 'One saved item',
  partners: 'People',
  shopping: 'Shopping list',
  picture: 'Picture',
  timeline: 'Timeline',
  budget: 'Budget',
};

export const ADDABLE: PanelKind[] = ['note', 'tasks', 'ideas', 'materials', 'partners', 'shopping', 'timeline', 'budget'];

export const NUDGES: Array<[Nudge, string]> = [
  ['left', 'Left'],
  ['right', 'Right'],
  ['up', 'Up'],
  ['down', 'Down'],
  ['wider', 'Wider'],
  ['narrower', 'Narrower'],
  ['taller', 'Taller'],
  ['shorter', 'Shorter'],
];

export function canAdd(kind: PanelKind, panels: ProjectPanel[]): boolean {
  return kind === 'note' || !panels.some((panel) => panel.kind === kind);
}

export function clamp(rect: PanelRect): PanelRect {
  const width = Math.min(BOARD.columns, Math.max(BOARD.minWidth, Math.round(rect.width)));
  const height = Math.min(BOARD.maxHeight, Math.max(BOARD.minHeight, Math.round(rect.height)));
  const col = Math.min(BOARD.columns - width + 1, Math.max(1, Math.round(rect.col)));
  const row = Math.min(BOARD.maxRow, Math.max(1, Math.round(rect.row)));
  return { col, row, width, height };
}

export function settle(panels: Placed[], movedId: number): Placed[] {
  const moved = panels.find((panel) => panel.id === movedId);
  if (moved === undefined) return panels;
  const fixed: Placed[] = [moved];
  const rest = panels.filter((panel) => panel.id !== movedId).sort((a, b) => a.row - b.row || a.col - b.col || a.id - b.id);
  for (const panel of rest) {
    let next = panel;
    while (next.row < BOARD.maxRow && fixed.some((other) => overlaps(next, other))) next = { ...next, row: next.row + 1 };
    fixed.push(next);
  }
  return panels.map((panel) => fixed.find((placed) => placed.id === panel.id)!);
}

export function place(panels: Placed[], id: number, rect: PanelRect): Placed[] {
  const next = clamp(rect);
  return settle(
    panels.map((panel) => (panel.id === id ? { id, ...next } : panel)),
    id,
  );
}

export function changed(before: Placed[], after: Placed[]): Placed[] {
  return after.filter((panel) => {
    const old = before.find((candidate) => candidate.id === panel.id);
    return old === undefined || old.col !== panel.col || old.row !== panel.row || old.width !== panel.width || old.height !== panel.height;
  });
}

export function nudge(rect: PanelRect, action: Nudge): PanelRect {
  const steps: Record<Nudge, Partial<PanelRect>> = {
    left: { col: rect.col - 1 },
    right: { col: rect.col + 1 },
    up: { row: rect.row - 1 },
    down: { row: rect.row + 1 },
    wider: { width: rect.width + 1 },
    narrower: { width: rect.width - 1 },
    taller: { height: rect.height + 1 },
    shorter: { height: rect.height - 1 },
  };
  const next = { ...rect, ...steps[action] };
  if (action === 'wider' && next.col + next.width - 1 > BOARD.columns) return rect;
  return clamp(next);
}

export function dragged(start: PanelRect, acrossPx: number, downPx: number, columnPx: number, rowPx: number, mode: 'move' | 'size'): PanelRect {
  const across = Math.round(acrossPx / columnPx);
  const down = Math.round(downPx / rowPx);
  if (mode === 'move') return clamp({ ...start, col: start.col + across, row: start.row + down });
  const width = Math.min(BOARD.columns - start.col + 1, start.width + across);
  return clamp({ ...start, width, height: start.height + down });
}

export function stacked<T extends Placed>(panels: T[]): T[] {
  return [...panels].sort((a, b) => a.row - b.row || a.col - b.col || a.id - b.id);
}

export function boardRows(panels: PanelRect[]): number {
  return Math.max(8, ...panels.map((panel) => panel.row + panel.height));
}
