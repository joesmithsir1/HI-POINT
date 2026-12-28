import { useEffect, useState } from 'preact/hooks';
import type { Plans, ProjectShape } from '../../src/shared/api';
import { EMPTY_SHAPE } from '../../src/shared/project-shape';
import { api } from './api';
import { loadProjects } from './projects-store';

let plans: Plans | null = null;
let failed = false;
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('hp-plans');

function keep(result: Plans | null, elsewhere: boolean): void {
  if (result === null) return;
  plans = { ideas: result.ideas, plans: result.plans };
  for (const listener of listeners) listener();
  if (elsewhere) channel?.postMessage('changed');
}

async function loadPlans(): Promise<void> {
  const result = await api<Plans>('GET', '/api/plans');
  failed = !result.ok;
  keep(result.data, false);
  if (failed) for (const listener of listeners) listener();
}

channel?.addEventListener('message', () => void loadPlans());

export function usePlans(): { plans: Plans | null; failed: boolean } {
  const [value, setValue] = useState({ plans, failed });
  useEffect(() => {
    const update = (): void => setValue({ plans, failed });
    listeners.add(update);
    void loadPlans();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return value;
}

export async function changePlans(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> {
  const result = await api<Plans>(method, `/api/plans${path}`, body);
  if (result.ok) keep(result.data, true);
  return result.ok;
}

export interface ProjectStart {
  title: string;
  goal: string;
  eventDate: string;
  ideaIds: number[];
  shape: ProjectShape;
  longTerm: boolean;
}

const BLANK: ProjectStart = { title: '', goal: '', eventDate: '', ideaIds: [], shape: EMPTY_SHAPE, longTerm: true };

let start = BLANK;

export const projectStart = (): ProjectStart => start;

export function keepProjectStart(changed: ProjectStart): void {
  start = changed;
}

export function clearProjectStart(): void {
  start = BLANK;
}

export function beginProjectWith(ideaIds: number[]): void {
  start = { ...start, ideaIds: [...new Set([...start.ideaIds, ...ideaIds])] };
}

async function build(body: ProjectStart | { ideaIds: number[]; projectId: number }): Promise<number | null> {
  const result = await api<Plans & { projectId: number }>('POST', '/api/plans/ideas', body);
  if (!result.ok || result.data === null) return null;
  keep(result.data, true);
  await loadProjects();
  return result.data.projectId;
}

export const startProject = (body: ProjectStart): Promise<number | null> => build(body);
export const addToProject = (ideaIds: number[], projectId: number): Promise<number | null> => build({ ideaIds, projectId });
