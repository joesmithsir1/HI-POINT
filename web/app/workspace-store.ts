import { useEffect, useState } from 'preact/hooks';
import type { Pin, PinInput, Todo, Workspace } from '../../src/shared/api';
import { api } from './api';

export interface WorkspaceState {
  loaded: boolean;
  failed: boolean;
  pins: Pin[];
  todos: Todo[];
}

let state: WorkspaceState = { loaded: false, failed: false, pins: [], todos: [] };
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('hp-workspace');

function set(next: Partial<WorkspaceState>, announce: boolean): void {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
  if (announce) channel?.postMessage('changed');
}

export async function loadWorkspace(): Promise<void> {
  const result = await api<Workspace>('GET', '/api/workspace');
  if (result.ok && result.data !== null) set({ loaded: true, failed: false, pins: result.data.pins, todos: result.data.todos }, false);
  else set({ failed: true }, false);
}

channel?.addEventListener('message', () => void loadWorkspace());

export function useWorkspace(): WorkspaceState {
  const [current, setCurrent] = useState(state);
  useEffect(() => {
    const update = (): void => setCurrent(state);
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return current;
}

export function findPin(pins: Pin[], itemKey: string): Pin | undefined {
  return pins.find((pin) => pin.itemKey === itemKey);
}

export async function savePin(input: PinInput): Promise<Pin | null> {
  const result = await api<Pin>('POST', '/api/pins', input);
  if (!result.ok || result.data === null) return null;
  const saved = result.data;
  set({ pins: [saved, ...state.pins.filter((pin) => pin.id !== saved.id)] }, true);
  return saved;
}

export async function updatePin(id: number, change: { note?: string; done?: boolean }): Promise<boolean> {
  const result = await api<Pin>('PATCH', `/api/pins/${id}`, change);
  if (!result.ok || result.data === null) return false;
  const saved = result.data;
  set({ pins: state.pins.map((pin) => (pin.id === id ? saved : pin)) }, true);
  return true;
}

export async function removePin(id: number): Promise<boolean> {
  const result = await api<null>('DELETE', `/api/pins/${id}`);
  if (!result.ok && result.status !== 404) return false;
  set({ pins: state.pins.filter((pin) => pin.id !== id) }, true);
  return true;
}

export async function addTodo(text: string): Promise<boolean> {
  const result = await api<Todo>('POST', '/api/todos', { text });
  if (!result.ok || result.data === null) return false;
  set({ todos: [...state.todos, result.data] }, true);
  return true;
}

export async function updateTodo(id: number, change: { text?: string; done?: boolean }): Promise<boolean> {
  const result = await api<Todo>('PATCH', `/api/todos/${id}`, change);
  if (!result.ok || result.data === null) return false;
  const saved = result.data;
  set({ todos: state.todos.map((todo) => (todo.id === id ? saved : todo)) }, true);
  return true;
}

export async function removeTodo(id: number): Promise<boolean> {
  const result = await api<null>('DELETE', `/api/todos/${id}`);
  if (!result.ok && result.status !== 404) return false;
  set({ todos: state.todos.filter((todo) => todo.id !== id) }, true);
  return true;
}
