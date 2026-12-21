import { useEffect, useState } from 'preact/hooks';
import type { SavedScenario } from '../../src/shared/api';
import { api } from './api';

let cached: SavedScenario[] | null = null;
let failed = false;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(scenarios: SavedScenario[] | null): void {
  if (scenarios !== null) cached = scenarios;
  failed = scenarios === null;
  for (const listener of listeners) listener();
}

export async function changeScenarios(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<SavedScenario[] | null> {
  const result = await api<SavedScenario[]>(method, `/api/scenarios${path}`, body);
  if (!result.ok || result.data === null) return null;
  set(result.data);
  return result.data;
}

export function useScenarios(): { scenarios: SavedScenario[] | null; failed: boolean } {
  const [state, setState] = useState({ scenarios: cached, failed });
  useEffect(() => {
    const update = (): void => setState({ scenarios: cached, failed });
    listeners.add(update);
    update();
    pending ??= api<SavedScenario[]>('GET', '/api/scenarios').then((result) => {
      pending = null;
      set(result.data);
    });
    return () => {
      listeners.delete(update);
    };
  }, []);
  return state;
}
