import type { CrosswordLine, CrosswordRules } from '../../src/shared/crossword';
import { useEffect, useState } from 'preact/hooks';
import { AI_PROVIDERS, type AiChat, type AiChats, type AiFailure, type AiModels, type AiProvider, type AiSettings, type AiSuggestionKind } from '../../src/shared/api';
import { SCENARIO_SECTIONS, SOURCE_TAG } from '../../src/shared/scenario';
import { api, noteSave } from './api';
import { reloadContacts } from './contacts-store';
import { currentView } from './desk';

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

export function aiNeeds(value: AiSettings): string {
  if (!value.serverReady) return 'AI mode is not set up on the server yet. The server needs its AI key secret before a key can be saved.';
  if (value.provider === null) return 'To turn it on, choose a provider below and save a key from it. Then choose a model.';
  return value.model === '' ? 'The key is saved. Choose a model below, then press On.' : '';
}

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

export function writeCrosswords(theme: string, rules: CrosswordRules): Promise<Done<{ boards: CrosswordLine[][] }>> {
  return fetchJson<{ boards: CrosswordLine[][] }>('POST', '/api/ai/crossword', { theme, rules });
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

export type AiPlace = { desk: 'mine' } | { desk: 'project'; projectId: number };

export function askAi(chatId: number | null, text: string, place?: AiPlace): Promise<Done<AiChat>> {
  return chatId === null ? fetchJson<AiChat>('POST', '/api/ai/chats', { text, ...place }) : fetchJson<AiChat>('POST', `/api/ai/chats/${chatId}`, { text });
}

const PROJECTS = ['hp-projects'];
const WORKSPACE = ['hp-workspace'];
export const CHANGED_BY: Record<AiSuggestionKind, string[]> = {
  task: PROJECTS,
  task_change: PROJECTS,
  idea: PROJECTS,
  note: ['hp-projects', 'hp-desk'],
  section: PROJECTS,
  milestone: PROJECTS,
  cost: PROJECTS,
  shopping: PROJECTS,
  person: PROJECTS,
  part: PROJECTS,
  project: PROJECTS,
  todo: WORKSPACE,
  reminder: WORKSPACE,
  event: WORKSPACE,
  journal: WORKSPACE,
  contact: [],
  list_entry: ['hp-lists'],
  place: ['hp-desk'],
  idea_card: ['hp-idea-cards'],
};

export async function decideSuggestion(messageId: number, index: number, add: boolean, kind: AiSuggestionKind): Promise<Done<AiChat>> {
  noteSave('start');
  const result = await fetchJson<AiChat>('POST', `/api/ai/messages/${messageId}/suggestions`, { index, add, view: currentView() });
  noteSave(result.ok ? 'done' : 'failed');
  if (result.ok && add) {
    for (const name of CHANGED_BY[kind]) {
      const changed = new BroadcastChannel(name);
      changed.postMessage('changed');
      changed.close();
    }
    if (kind === 'contact') void reloadContacts();
  }
  return result;
}

export interface ScenarioRequest {
  title: string;
  label: string;
  factors: string[];
  notes: string;
  rowIds: number[];
  blockIds: number[];
}

export function startAiScenario(request: ScenarioRequest): Promise<Done<AiChat>> {
  return fetchJson<AiChat>('POST', '/api/ai/scenarios', request);
}

export function endAiScenario(id: number): Promise<Done<AiChat>> {
  return fetchJson<AiChat>('POST', `/api/ai/chats/${id}/end`);
}

export const chatHash = (id: number): string => `#chat-${id}`;

export function chatOfHash(hash: string): number | null {
  const found = /^#chat-([1-9][0-9]{0,9})$/.exec(hash);
  return found === null ? null : Number(found[1]);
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
    case 'scenario_ended':
      return 'This scenario session has ended. Start a new one from Scenario mode on the regulations page.';
    case 'project_gone':
      return 'This project is gone, or this account is no longer on it.';
    case 'already_added':
      return 'This was already added.';
    case 'not_added':
      return 'This could not be added. What it goes into may be full or gone.';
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
  kind: 'paragraph' | 'list' | 'heading';
  lines: string[];
}

const HEADING = new Map(SCENARIO_SECTIONS.map((name) => [name.toLowerCase(), name]));

export function sectionHeading(line: string): string | null {
  const bare = line.replace(/^#+\s*/, '').replace(/^\*\*(.*)\*\*$/, '$1').replace(/:$/, '').trim().toLowerCase();
  return HEADING.get(bare) ?? null;
}

export interface Piece {
  text: string;
  tag: string | null;
}

export function tagPieces(line: string): Piece[] {
  const pieces: Piece[] = [];
  let at = 0;
  for (const found of line.matchAll(SOURCE_TAG)) {
    if (found.index > at) pieces.push({ text: line.slice(at, found.index), tag: null });
    pieces.push({ text: found[0], tag: found[1]! });
    at = found.index + found[0].length;
  }
  if (at < line.length) pieces.push({ text: line.slice(at), tag: null });
  return pieces;
}

export function unknownTags(text: string, known: { has: (tag: string) => boolean }): string[] {
  return [...new Set(tagPieces(text).flatMap((piece) => (piece.tag !== null && !known.has(piece.tag) ? [piece.tag] : [])))];
}

export function answerBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    const item = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    const last = blocks.at(-1);
    const heading = sectionHeading(line);
    if (heading !== null) {
      blocks.push({ kind: 'heading', lines: [heading] });
      continue;
    }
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
