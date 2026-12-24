import type { PanelKind, Project, ProjectPanel } from '../../src/shared/api';

export const BOARD_PATH = (projectId: number): string => `/workspace/projects/${projectId}/board`;

export const PANEL_TITLES: Record<PanelKind, string> = {
  note: 'Note',
  plan: 'The plan',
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

export const ADDABLE: PanelKind[] = ['note', 'plan', 'tasks', 'ideas', 'materials', 'partners', 'shopping', 'timeline', 'budget'];

export function canAdd(kind: PanelKind, panels: ProjectPanel[]): boolean {
  return kind === 'note' || !panels.some((panel) => panel.kind === kind);
}

const counted = (amount: number, one: string, many: string): string => `${amount} ${amount === 1 ? one : many}`;

export function projectParts(project: Project): Array<{ kind: PanelKind; detail: string }> {
  const dated = project.milestones.length + project.tasks.filter((task) => task.dueOn !== '').length;
  const parts: Array<[PanelKind, number, string]> = [
    ['plan', project.sections.length, counted(project.sections.length, 'section', 'sections')],
    ['timeline', dated, counted(dated, 'date', 'dates')],
    ['tasks', project.tasks.length, `${project.tasks.filter((task) => task.doneAt !== null).length} of ${project.tasks.length} done`],
    ['ideas', project.ideaList.length, counted(project.ideaList.length, 'idea', 'ideas')],
    ['partners', project.partners.length, counted(project.partners.length, 'person or company', 'people and companies')],
    ['materials', project.materialList.length, counted(project.materialList.length, 'item', 'items')],
    ['shopping', project.shopping.length, counted(project.shopping.length, 'item', 'items')],
    ['budget', project.costs.length, counted(project.costs.length, 'cost', 'costs')],
  ];
  return parts.filter(([, amount]) => amount > 0).map(([kind, , detail]) => ({ kind, detail }));
}
