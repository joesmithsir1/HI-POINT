import { useEffect, useState } from 'preact/hooks';
import type { Regulations } from '../../src/shared/api';
import { api } from './api';

let regulations: Regulations | null = null;
const listeners = new Set<() => void>();

function keep(next: Regulations): void {
  regulations = next;
  for (const listener of listeners) listener();
}

async function load(): Promise<void> {
  const result = await api<Regulations>('GET', '/api/regulations');
  if (result.ok && result.data !== null) keep(result.data);
}

export function useRegulations(): Regulations | null {
  const [value, setValue] = useState(regulations);
  useEffect(() => {
    const update = (): void => setValue(regulations);
    listeners.add(update);
    void load();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return value;
}

export async function markRegulationDone(id: number, done: boolean): Promise<boolean> {
  const result = await api<Regulations>('PATCH', `/api/regulations/rows/${id}`, { done });
  if (!result.ok || result.data === null) return false;
  keep(result.data);
  return true;
}
