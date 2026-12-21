import { useEffect, useState } from 'preact/hooks';
import type { AreaEvent, AreaEventInput } from '../../src/shared/api';
import { api } from './api';

let cached: AreaEvent[] | null = null;
let failed = false;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(events: AreaEvent[] | null): void {
  if (events !== null) cached = events;
  failed = events === null;
  for (const listener of listeners) listener();
}

async function write(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> {
  const result = await api<AreaEvent[]>(method, path, body);
  if (!result.ok || result.data === null) return false;
  set(result.data);
  return true;
}

export const addAreaEvent = (input: AreaEventInput): Promise<boolean> => write('POST', '/api/events', input);
export const saveAreaEvent = (id: number, input: AreaEventInput): Promise<boolean> => write('PATCH', `/api/events/${id}`, input);
export const removeAreaEvent = (id: number): Promise<boolean> => write('DELETE', `/api/events/${id}`);

export function useAreaEvents(): { events: AreaEvent[] | null; failed: boolean } {
  const [state, setState] = useState({ events: cached, failed });
  useEffect(() => {
    const update = (): void => setState({ events: cached, failed });
    listeners.add(update);
    update();
    if (cached === null) {
      pending ??= api<AreaEvent[]>('GET', '/api/events').then((result) => {
        pending = null;
        set(result.data);
      });
    }
    return () => {
      listeners.delete(update);
    };
  }, []);
  return state;
}
