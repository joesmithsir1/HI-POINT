import { useEffect, useState } from 'preact/hooks';
import type { ListKind, WorkList, WorkspaceCopy, WorkspaceExtra } from '../../src/shared/api';
import type { ListEntry } from './area-events';
import { api } from './api';

let lists: WorkList[] | null = null;
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('hp-lists');

function keep(result: WorkList[] | null, elsewhere: boolean): void {
  if (!Array.isArray(result)) return;
  lists = result;
  for (const listener of listeners) listener();
  if (elsewhere) channel?.postMessage('changed');
}

export async function loadLists(): Promise<void> {
  keep((await api<WorkList[]>('GET', '/api/lists')).data, false);
}

channel?.addEventListener('message', () => void loadLists());

export function useLists(): WorkList[] | null {
  const [value, setValue] = useState(lists);
  useEffect(() => {
    const update = (): void => setValue(lists);
    listeners.add(update);
    void loadLists();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return value;
}

export async function changeLists(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> {
  const result = await api<WorkList[]>(method, `/api/lists${path}`, body);
  if (result.ok) keep(result.data, true);
  return result.ok;
}

export async function sendCopy(path: string, accountId: number): Promise<string | null> {
  const result = await api<{ to: string }>('POST', path, { accountId });
  return result.ok && result.data !== null ? result.data.to : null;
}

export async function sendWorkspace(accountId: number, include: WorkspaceExtra[]): Promise<WorkspaceCopy | null> {
  const result = await api<WorkspaceCopy>('POST', '/api/workspace/send', { accountId, include });
  return result.ok ? result.data : null;
}

export const EVENTS_OF_INTEREST = 'Events of interest';
export const POTENTIAL_COLLABORATORS = 'Potential collaborators';

export interface ListAdd {
  title: string;
  added: boolean;
}

async function addToList(kind: ListKind, title: string, entry: ListEntry): Promise<ListAdd | null> {
  if (lists === null) await loadLists();
  const pick = (): WorkList | undefined => {
    const ofKind = (lists ?? []).filter((list) => list.kind === kind);
    return ofKind.find((list) => list.title === title) ?? ofKind[0];
  };
  if (pick() === undefined && !(await changeLists('POST', '', { kind, title }))) return null;
  const list = pick();
  if (list === undefined) return null;
  if (list.items.some((item) => item.name === entry.name)) return { title: list.title, added: false };
  return (await changeLists('POST', `/${list.id}/items`, entry)) ? { title: list.title, added: true } : null;
}

export function listAddText(result: ListAdd | null): string {
  if (result === null) return 'This was not added. Try again.';
  return result.added ? `Added to the list "${result.title}" in your workspace.` : `Already on the list "${result.title}" in your workspace.`;
}

export const addToEventsOfInterest = (entry: ListEntry): Promise<ListAdd | null> => addToList('events', EVENTS_OF_INTEREST, entry);
export const addToPotentialCollaborators = (entry: ListEntry): Promise<ListAdd | null> => addToList('collaborators', POTENTIAL_COLLABORATORS, entry);
