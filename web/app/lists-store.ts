import { useEffect, useState } from 'preact/hooks';
import type { WorkList, WorkspaceCopy, WorkspaceExtra } from '../../src/shared/api';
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

export async function addToEventsOfInterest(entry: ListEntry): Promise<string | null> {
  if (lists === null) await loadLists();
  const pick = (): WorkList | undefined => {
    const events = (lists ?? []).filter((list) => list.kind === 'events');
    return events.find((list) => list.title === EVENTS_OF_INTEREST) ?? events[0];
  };
  if (pick() === undefined && !(await changeLists('POST', '', { kind: 'events', title: EVENTS_OF_INTEREST }))) return null;
  const list = pick();
  if (list === undefined) return null;
  return (await changeLists('POST', `/${list.id}/items`, entry)) ? list.title : null;
}

