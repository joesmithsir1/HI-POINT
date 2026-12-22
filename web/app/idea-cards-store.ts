import { useEffect, useState } from 'preact/hooks';
import type { IdeaDeck } from '../../src/shared/api';
import { api } from './api';

let deck: IdeaDeck | null = null;
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('hp-idea-cards');

function keep(next: IdeaDeck, elsewhere: boolean): void {
  deck = next;
  for (const listener of listeners) listener();
  if (elsewhere) channel?.postMessage('changed');
}

async function load(): Promise<void> {
  const result = await api<IdeaDeck>('GET', '/api/idea-cards');
  if (result.ok && result.data !== null) keep(result.data, false);
}

channel?.addEventListener('message', () => void load());

export function useIdeaDeck(): IdeaDeck | null {
  const [value, setValue] = useState(deck);
  useEffect(() => {
    const update = (): void => setValue(deck);
    listeners.add(update);
    void load();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return value;
}

async function change(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> {
  const result = await api<IdeaDeck>(method, `/api/idea-cards${path}`, body);
  if (!result.ok || result.data === null) return false;
  keep(result.data, true);
  return true;
}

export function addIdeaCard(input: { theme: string; title: string; idea: string }): Promise<boolean> {
  return change('POST', '', input);
}

export function setIdeaCardAside(id: number, setAside: boolean): Promise<boolean> {
  return change('PATCH', `/${id}`, { setAside });
}

export function setIdeaCardPicture(id: number, pictureId: number | null): Promise<boolean> {
  return change('PATCH', `/${id}`, { pictureId });
}

export function removeIdeaCard(id: number): Promise<boolean> {
  return change('DELETE', `/${id}`);
}
