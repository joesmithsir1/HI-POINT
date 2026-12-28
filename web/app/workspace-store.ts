import { useEffect, useState } from 'preact/hooks';
import type { CalendarInput, CalendarItem, JournalEntry, Pin, PinInput, Todo, Workspace } from '../../src/shared/api';
import { api } from './api';

export interface WorkspaceState {
  loaded: boolean;
  failed: boolean;
  pins: Pin[];
  todos: Todo[];
  calendar: CalendarItem[];
  journal: JournalEntry[];
}

let state: WorkspaceState = { loaded: false, failed: false, pins: [], todos: [], calendar: [], journal: [] };
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('hp-workspace');

function set(next: Partial<WorkspaceState>, announce: boolean): void {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
  if (announce) channel?.postMessage('changed');
}

export async function loadWorkspace(): Promise<void> {
  const result = await api<Workspace>('GET', '/api/workspace');
  if (result.ok && result.data !== null) set({ loaded: true, failed: false, ...result.data }, false);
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

export const workspaceNow = (): WorkspaceState => state;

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

function inCalendarOrder(items: CalendarItem[]): CalendarItem[] {
  return [...items].sort(
    (a, b) => a.onDate.localeCompare(b.onDate) || Number(a.atTime !== null) - Number(b.atTime !== null) || (a.atTime ?? '').localeCompare(b.atTime ?? '') || a.id - b.id,
  );
}

function inJournalOrder(entries: JournalEntry[]): JournalEntry[] {
  return [...entries].sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.id - a.id);
}

export async function addCalendarItem(input: CalendarInput): Promise<boolean> {
  const result = await api<CalendarItem>('POST', '/api/calendar', input);
  if (!result.ok || result.data === null) return false;
  set({ calendar: inCalendarOrder([...state.calendar, result.data]) }, true);
  return true;
}

export async function updateCalendarItem(id: number, change: Partial<CalendarInput> & { done?: boolean }): Promise<boolean> {
  const result = await api<CalendarItem>('PATCH', `/api/calendar/${id}`, change);
  if (!result.ok || result.data === null) return false;
  const saved = result.data;
  set({ calendar: inCalendarOrder(state.calendar.map((item) => (item.id === id ? saved : item))) }, true);
  return true;
}

export async function removeCalendarItem(id: number): Promise<boolean> {
  const result = await api<null>('DELETE', `/api/calendar/${id}`);
  if (!result.ok && result.status !== 404) return false;
  set({ calendar: state.calendar.filter((item) => item.id !== id) }, true);
  return true;
}

export async function addJournalEntry(entryDate: string, text: string): Promise<boolean> {
  const result = await api<JournalEntry>('POST', '/api/journal', { entryDate, text });
  if (!result.ok || result.data === null) return false;
  set({ journal: inJournalOrder([...state.journal, result.data]) }, true);
  return true;
}

export async function updateJournalEntry(id: number, text: string): Promise<boolean> {
  const result = await api<JournalEntry>('PATCH', `/api/journal/${id}`, { text });
  if (!result.ok || result.data === null) return false;
  const saved = result.data;
  set({ journal: state.journal.map((entry) => (entry.id === id ? saved : entry)) }, true);
  return true;
}

export async function removeJournalEntry(id: number): Promise<boolean> {
  const result = await api<null>('DELETE', `/api/journal/${id}`);
  if (!result.ok && result.status !== 404) return false;
  set({ journal: state.journal.filter((entry) => entry.id !== id) }, true);
  return true;
}

export function remindersDue(calendar: CalendarItem[], today: string): CalendarItem[] {
  return calendar.filter((item) => item.kind === 'reminder' && item.doneAt === null && item.onDate <= today);
}
