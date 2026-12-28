import { useEffect } from 'preact/hooks';
import type { ProjectSummary } from '../../src/shared/api';

export const CURRENT_PROJECT_KEY = 'hp-grab-project';

export function currentProjectId(): number | null {
  try {
    const id = Number(localStorage.getItem(CURRENT_PROJECT_KEY) ?? '');
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

export function keepCurrentProject(id: number): void {
  try {
    localStorage.setItem(CURRENT_PROJECT_KEY, String(id));
  } catch {
    return;
  }
}

export function useAsCurrent(id: number | null): void {
  useEffect(() => {
    if (id !== null) keepCurrentProject(id);
  }, [id]);
}

export function lastOpenedFirst(projects: ProjectSummary[], current: number | null): ProjectSummary[] {
  const open = projects.filter((project) => !project.archived);
  return [...open.filter((project) => project.id === current), ...open.filter((project) => project.id !== current)];
}
