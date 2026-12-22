import { useEffect, useState } from 'preact/hooks';
import type { Desk, DeskKind } from '../../src/shared/api';
import { api } from './api';
import { currentView, type Placed } from './desk';

let desk: Desk | null = null;
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('hp-desk');

function keep(next: Desk, elsewhere: boolean): void {
  desk = next;
  for (const listener of listeners) listener();
  if (elsewhere) channel?.postMessage('changed');
}

async function load(): Promise<void> {
  const result = await api<Desk>('GET', '/api/desk');
  if (result.ok && result.data !== null) keep(result.data, false);
}

channel?.addEventListener('message', () => void load());

export function useDesk(): Desk | null {
  const [value, setValue] = useState(desk);
  useEffect(() => {
    const update = (): void => setValue(desk);
    listeners.add(update);
    void load();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return value;
}

async function change(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> {
  const result = await api<Desk>(method, `/api/desk${path}`, body);
  if (!result.ok || result.data === null) return false;
  keep(result.data, true);
  return true;
}

export function addDeskPiece(input: { kind: DeskKind; refKey?: string; title?: string; body?: string }): Promise<boolean> {
  return change('POST', '', { ...input, view: currentView() });
}

export function arrangeDesk(pieces: Placed[]): Promise<boolean> {
  return change('POST', '/arrange', { pieces: pieces.map(({ id, x, y, w, h, z }) => ({ id, x, y, w, h, z })) });
}

export function changeDeskNote(id: number, input: { title?: string; body?: string }): Promise<boolean> {
  return change('PATCH', `/${id}`, input);
}

export function removeDeskPiece(id: number): Promise<boolean> {
  return change('DELETE', `/${id}`);
}
