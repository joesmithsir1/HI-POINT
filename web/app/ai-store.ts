import { useEffect, useState } from 'preact/hooks';
import { AI_PROVIDERS, type AiChat, type AiChats, type AiFailure, type AiModels, type AiProvider, type AiSettings } from '../../src/shared/api';
import { api } from './api';

export interface AiProblem {
  error: AiFailure | 'bad_request' | 'not_found' | 'limit_reached' | 'offline';
  detail: string;
}

export type Done<T> = { ok: true; value: T } | { ok: false; problem: AiProblem };

let settings: AiSettings | null = null;
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('hp-ai');

function keep(next: AiSettings, elsewhere: boolean): void {
  settings = next;
  for (const listener of listeners) listener();
  if (elsewhere) channel?.postMessage('changed');
}

async function load(): Promise<void> {
  const result = await api<AiSettings>('GET', '/api/ai');
  if (result.ok && result.data !== null) keep(result.data, false);
}

channel?.addEventListener('message', () => void load());

export function useAiSettings(): AiSettings | null {
  const [value, setValue] = useState(settings);
  useEffect(() => {
    const update = (): void => setValue(settings);
    listeners.add(update);
    void load();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return value;
}

export const aiOn = (value: AiSettings | null): boolean => value !== null && value.serverReady && value.enabled && value.model !== '';

export function providerLabel(provider: AiProvider | string | null): string {
  return AI_PROVIDERS.find((entry) => entry.id === provider)?.label ?? 'The provider';
}

function problemOf(status: number, data: unknown): AiProblem {
  if (status === 0) return { error: 'offline', detail: '' };
  const body = typeof data === 'object' && data !== null ? (data as { error?: unknown; detail?: unknown }) : {};
  const error = typeof body.error === 'string' ? (body.error as AiProblem['error']) : 'provider_failed';
  return { error, detail: typeof body.detail === 'string' ? body.detail : '' };
}

async function change(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Done<AiSettings>> {
  const result = await api<AiSettings>(method, path, body);
  if (!result.ok || result.data === null) return { ok: false, problem: problemOf(result.status, result.data) };
  keep(result.data, true);
  return { ok: true, value: result.data };
}

export function saveAiKey(provider: AiProvider, key: string): Promise<Done<AiSettings>> {
  return change('POST', '/api/ai/key', { provider, key });
}

export function removeAiKey(): Promise<Done<AiSettings>> {
  return change('DELETE', '/api/ai/key');
}

export function changeAi(body: { model?: string; webSearch?: boolean; enabled?: boolean }): Promise<Done<AiSettings>> {
  return change('PATCH', '/api/ai', body);
}

async function fetchJson<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<Done<T>> {
  let response: Response;
  try {
    response = await fetch(path, { method, headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    return { ok: false, problem: { error: 'offline', detail: '' } };
  }
  if (response.status === 401) {
    location.replace('/sign-in');
    return { ok: false, problem: { error: 'offline', detail: '' } };
  }
  const data: unknown = response.status === 204 ? null : await response.json().catch(() => null);
  return response.ok ? { ok: true, value: data as T } : { ok: false, problem: problemOf(response.status, data) };
}

export function loadAiModels(): Promise<Done<AiModels>> {
  return fetchJson<AiModels>('GET', '/api/ai/models');
}

export function loadAiChats(): Promise<Done<AiChats>> {
  return fetchJson<AiChats>('GET', '/api/ai/chats');
}

export function loadAiChat(id: number): Promise<Done<AiChat>> {
  return fetchJson<AiChat>('GET', `/api/ai/chats/${id}`);
}

export function askAi(chatId: number | null, text: string): Promise<Done<AiChat>> {
  return fetchJson<AiChat>('POST', chatId === null ? '/api/ai/chats' : `/api/ai/chats/${chatId}`, { text });
}

export function deleteAiChat(id: number): Promise<Done<null>> {
  return fetchJson<null>('DELETE', `/api/ai/chats/${id}`);
}

export function problemText(problem: AiProblem, provider: string): string {
  const who = providerLabel(provider);
  const said = problem.detail === '' ? '' : ` ${who} said: ${problem.detail}`;
  switch (problem.error) {
    case 'server_not_ready':
      return 'AI mode is not set up on the server yet. The server needs its AI key secret.';
    case 'ai_off':
      return 'AI mode is off. Turn it on in Settings.';
    case 'key_unreadable':
      return 'The saved key can no longer be read. Paste the key again and save it.';
    case 'key_refused':
      return `${who} refused this key.${said}`;
    case 'model_missing':
      return `${who} does not offer this model to this key. Choose another model in Settings.${said}`;
    case 'provider_busy':
      return `${who} is busy, or this key has reached its limit. Try again in a minute.${said}`;
    case 'provider_unreachable':
      return `${who} could not be reached. Check the connection and try again.`;
    case 'offline':
      return 'The site could not be reached. Check the connection and try again.';
    case 'limit_reached':
      return 'This chat is full. Start a new chat.';
    case 'not_found':
      return 'This chat was not found. It may have been deleted.';
    case 'bad_request':
      return 'That could not be sent. Check the text and try again.';
    default:
      return `${who} returned an error.${said}`;
  }
}

export interface Block {
  kind: 'paragraph' | 'list';
  lines: string[];
}

export function answerBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    const item = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    const last = blocks.at(-1);
    if (line === '') {
      if (last !== undefined && last.kind === 'paragraph' && last.lines.length > 0) blocks.push({ kind: 'paragraph', lines: [] });
      continue;
    }
    if (item !== null) {
      if (last?.kind === 'list') last.lines.push(item[1]!);
      else blocks.push({ kind: 'list', lines: [item[1]!] });
      continue;
    }
    if (last?.kind === 'paragraph') last.lines.push(line);
    else blocks.push({ kind: 'paragraph', lines: [line] });
  }
  return blocks.filter((block) => block.lines.length > 0);
}
