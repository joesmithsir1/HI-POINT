import type { PanelKind, ProjectPanel } from '../../src/shared/api';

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

export function canAdd(kind: PanelKind, panels: ProjectPanel[]): boolean {
  return kind === 'note' || !panels.some((panel) => panel.kind === kind);
}
