import { useEffect, useState } from 'preact/hooks';
import type { Picture } from '../../src/shared/api';
import { api } from './api';

let cached: Picture[] | null = null;
let failed = false;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(pictures: Picture[] | null): void {
  if (pictures !== null) cached = pictures;
  failed = pictures === null;
  for (const listener of listeners) listener();
}

async function write(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<number> {
  const result = await api<Picture[]>(method, path, body);
  if (result.ok && result.data !== null) set(result.data);
  return result.status;
}

export const addPicture = (input: { title: string; width: number; height: number; data: string }): Promise<number> => write('POST', '/api/pictures', input);
export async function keepPicture(input: { title: string; width: number; height: number; data: string }): Promise<Picture | 'full' | null> {
  const result = await api<Picture[]>('POST', '/api/pictures', input);
  if (!result.ok || result.data === null) return result.status === 409 ? 'full' : null;
  set(result.data);
  return result.data[0] ?? null;
}

export const savePicture = async (id: number, change: { title?: string; note?: string }): Promise<boolean> => (await write('PATCH', `/api/pictures/${id}`, change)) === 200;
export const removePicture = async (id: number): Promise<boolean> => (await write('DELETE', `/api/pictures/${id}`)) === 200;

export function usePictures(): { pictures: Picture[] | null; failed: boolean } {
  const [state, setState] = useState({ pictures: cached, failed });
  useEffect(() => {
    const update = (): void => setState({ pictures: cached, failed });
    listeners.add(update);
    update();
    if (cached === null) {
      pending ??= api<Picture[]>('GET', '/api/pictures').then((result) => {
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
