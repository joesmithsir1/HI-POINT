import { useEffect, useState } from 'preact/hooks';
import { LIMITS, type AccountName, type Deadline, type PinInput, type Project, type ProjectKind, type ProjectSummary, type ReadyProject } from '../../src/shared/api';
import { api } from './api';

let list: ProjectSummary[] | null = null;
let current: Project | null = null;
let missing = false;
let accounts: AccountName[] | null = null;
let deadlines: Deadline[] | null = null;
let deadlinesWanted = false;
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('hp-projects');

function announce(elsewhere: boolean): void {
  for (const listener of listeners) listener();
  if (elsewhere) channel?.postMessage('changed');
}

async function loadDeadlines(): Promise<void> {
  const result = await api<Deadline[]>('GET', '/api/deadlines');
  if (result.ok && result.data !== null) {
    deadlines = result.data;
    announce(false);
  }
}

export async function loadProjects(): Promise<void> {
  if (deadlinesWanted) void loadDeadlines();
  const result = await api<ProjectSummary[]>('GET', '/api/projects');
  if (result.ok && result.data !== null) {
    list = result.data;
    announce(false);
  }
}

async function loadProject(id: number): Promise<void> {
  const result = await api<Project>('GET', `/api/projects/${id}`);
  current = result.ok ? result.data : null;
  missing = result.status === 404;
  announce(false);
}

channel?.addEventListener('message', () => {
  void loadProjects();
  if (current !== null) void loadProject(current.id);
});

function useStore<T>(read: () => T): T {
  const [value, setValue] = useState(read);
  useEffect(() => {
    const update = (): void => setValue(read);
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return value;
}

export function useProjects(): ProjectSummary[] | null {
  useEffect(() => {
    void loadProjects();
  }, []);
  return useStore(() => list);
}

export function useDeadlines(): Deadline[] | null {
  useEffect(() => {
    deadlinesWanted = true;
    void loadDeadlines();
  }, []);
  return useStore(() => deadlines);
}

export function useProject(id: number): { project: Project | null; missing: boolean } {
  useEffect(() => {
    current = null;
    missing = false;
    void loadProject(id);
  }, [id]);
  const project = useStore(() => current);
  const gone = useStore(() => missing);
  return { project: project?.id === id ? project : null, missing: gone };
}

export function useProjectSummary(id: number): ProjectSummary | null {
  return useStore(() => list?.find((project) => project.id === id) ?? null);
}

export function useAccounts(): AccountName[] {
  useEffect(() => {
    if (accounts !== null) return;
    void api<AccountName[]>('GET', '/api/accounts').then((result) => {
      accounts = result.data ?? [];
      announce(false);
    });
  }, []);
  return useStore(() => accounts ?? []);
}

export interface NewProject {
  kind: ProjectKind;
  title: string;
  goal: string;
  eventDate: string;
  sections?: Array<{ heading: string; body: string }>;
  tasks?: string[];
}

export async function createProject(input: NewProject): Promise<Project | null> {
  const result = await api<Project>('POST', '/api/projects', input);
  if (!result.ok || result.data === null) return null;
  await loadProjects();
  announce(true);
  return result.data;
}

export function useReadyProjects(): { ready: ReadyProject[] | null; reload: () => void } {
  const [ready, setReady] = useState<ReadyProject[] | null>(null);
  const reload = (): void => void api<ReadyProject[]>('GET', '/api/ready-projects').then((result) => result.ok && setReady(result.data));
  useEffect(reload, []);
  return { ready, reload };
}

export async function addReadyProject(id: number): Promise<Project | null> {
  const result = await api<Project>('POST', `/api/ready-projects/${id}`, {});
  if (!result.ok || result.data === null) return null;
  await loadProjects();
  announce(true);
  return result.data;
}

export async function copyProject(id: number): Promise<Project | null> {
  const result = await api<Project>('POST', `/api/projects/${id}/copy`, {});
  if (!result.ok || result.data === null) return null;
  await loadProjects();
  announce(true);
  return result.data;
}

export async function changeProject(id: number, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> {
  const result = await api<Project | { left: true }>(method, `/api/projects/${id}${path}`, body);
  if (!result.ok || result.data === null) return false;
  if ('left' in result.data) {
    current = null;
    missing = true;
  } else if (current === null || current.id === result.data.id) {
    current = result.data;
  }
  void loadProjects();
  announce(true);
  return true;
}

export function announceProjects(project: Project): void {
  if (current?.id === project.id) current = project;
  void loadProjects();
  announce(true);
}

export function addMaterial(projectId: number, item: PinInput): Promise<boolean> {
  return changeProject(projectId, 'POST', '/materials', item);
}

export async function putOnBoard(projectId: number, item: PinInput, view?: { x: number; y: number; w: number }): Promise<boolean> {
  if (!(await addMaterial(projectId, item))) return false;
  return changeProject(projectId, 'POST', '/panels', { kind: 'material', refKey: item.itemKey, title: item.title.slice(0, LIMITS.panelTitle), view });
}
