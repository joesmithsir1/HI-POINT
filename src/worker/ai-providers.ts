import type { AiFailure, AiModel, AiProvider, AiSource } from '../shared/api';

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

export interface Turn {
  role: 'person' | 'assistant';
  text: string;
}

export interface Question {
  system: string;
  turns: Turn[];
  webSearch: boolean;
  maxOutput: number;
}

export interface Answer {
  text: string;
  sources: AiSource[];
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; failure: AiFailure; detail: string };

const RESPONSES_BASE: Record<'openai' | 'xai' | 'meta', string> = {
  openai: 'https://api.openai.com/v1',
  xai: 'https://api.x.ai/v1',
  meta: 'https://api.meta.ai/v1',
};
const ANTHROPIC_BASE = 'https://api.anthropic.com/v1';
const ANTHROPIC_VERSION = '2026-10-21';
const GOOGLE_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const ANTHROPIC_SEARCHES = 5;
const ANTHROPIC_CONTINUATIONS = 3;
const LIST_TIMEOUT_MS = 20_000;
const ANSWER_TIMEOUT_MS = 240_000;
const DETAIL_LENGTH = 300;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const words = (value: unknown): string => (typeof value === 'string' ? value : '');

function headers(provider: AiProvider, key: string): Record<string, string> {
  if (provider === 'anthropic') return { 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION, 'content-type': 'application/json' };
  if (provider === 'google') return { 'x-goog-api-key': key, 'content-type': 'application/json' };
  return { Authorization: `Bearer ${key}`, 'content-type': 'application/json' };
}

export function failureOf(status: number): AiFailure {
  if (status === 401 || status === 403) return 'key_refused';
  if (status === 404) return 'model_missing';
  if (status === 408 || status === 429 || status >= 500) return 'provider_busy';
  return 'provider_failed';
}

function detailOf(body: unknown, key: string): string {
  const error = isObject(body) ? body.error : undefined;
  const message = isObject(error) ? words(error.message) : typeof error === 'string' ? error : '';
  const clean = (key === '' ? message : message.split(key).join('[key]')).replace(/\s+/g, ' ').trim();
  return clean.length > DETAIL_LENGTH ? `${clean.slice(0, DETAIL_LENGTH - 1)}…` : clean;
}

async function call(fetcher: Fetcher, url: string, init: RequestInit, key: string, timeout: number): Promise<Outcome<Json>> {
  let response: Response;
  try {
    response = await fetcher(url, { ...init, signal: AbortSignal.timeout(timeout) });
  } catch {
    return { ok: false, failure: 'provider_unreachable', detail: '' };
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = detailOf(body, key);
    const failure = failureOf(response.status);
    return { ok: false, failure: failure === 'provider_failed' && /\bapi key\b/i.test(detail) ? 'key_refused' : failure, detail };
  }
  if (!isObject(body)) return { ok: false, failure: 'provider_failed', detail: '' };
  return { ok: true, value: body };
}

export async function listModels(fetcher: Fetcher, provider: AiProvider, key: string): Promise<Outcome<AiModel[]>> {
  const init: RequestInit = { method: 'GET', headers: headers(provider, key) };
  if (provider === 'google') {
    const result = await call(fetcher, `${GOOGLE_BASE}/models?pageSize=1000`, init, key, LIST_TIMEOUT_MS);
    if (!result.ok) return result;
    const models = list(result.value.models)
      .filter(isObject)
      .filter((model) => list(model.supportedGenerationMethods).includes('generateContent'))
      .map((model): AiModel => {
        const id = words(model.name).replace(/^models\//, '');
        return { id, name: words(model.displayName) || id };
      })
      .filter((model) => model.id !== '');
    return { ok: true, value: models };
  }
  const url = provider === 'anthropic' ? `${ANTHROPIC_BASE}/models?limit=1000` : `${RESPONSES_BASE[provider]}/models`;
  const result = await call(fetcher, url, init, key, LIST_TIMEOUT_MS);
  if (!result.ok) return result;
  const entries = list(result.value.data).filter(isObject);
  const ordered = provider === 'anthropic' ? entries : [...entries].sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0) || words(a.id).localeCompare(words(b.id)));
  const models = ordered.map((model): AiModel => ({ id: words(model.id), name: words(model.display_name) || words(model.id) })).filter((model) => model.id !== '');
  return { ok: true, value: models };
}

function addSource(sources: AiSource[], url: unknown, title: unknown): void {
  const link = words(url);
  if (!/^https?:\/\//.test(link) || sources.some((source) => source.url === link)) return;
  sources.push({ url: link, title: words(title).trim() || link });
}

async function askResponses(fetcher: Fetcher, provider: 'openai' | 'xai' | 'meta', key: string, model: string, question: Question): Promise<Outcome<Answer>> {
  const body: Json = {
    model,
    instructions: question.system,
    input: question.turns.map((turn) => ({ role: turn.role === 'person' ? 'user' : 'assistant', content: turn.text })),
    max_output_tokens: question.maxOutput,
    store: false,
  };
  if (question.webSearch) body.tools = [{ type: 'web_search' }];
  const result = await call(fetcher, `${RESPONSES_BASE[provider]}/responses`, { method: 'POST', headers: headers(provider, key), body: JSON.stringify(body) }, key, ANSWER_TIMEOUT_MS);
  if (!result.ok) return result;
  const sources: AiSource[] = [];
  const parts: string[] = [];
  for (const item of list(result.value.output).filter(isObject)) {
    if (item.type !== 'message') continue;
    for (const content of list(item.content).filter(isObject)) {
      if (content.type !== 'output_text') continue;
      parts.push(words(content.text));
      for (const note of list(content.annotations).filter(isObject)) if (note.type === 'url_citation') addSource(sources, note.url, note.title);
    }
  }
  const text = parts.join('\n\n').trim();
  return text === '' ? { ok: false, failure: 'provider_failed', detail: 'The answer came back empty.' } : { ok: true, value: { text, sources } };
}

async function askAnthropic(fetcher: Fetcher, key: string, model: string, question: Question): Promise<Outcome<Answer>> {
  const messages: Json[] = question.turns.map((turn) => ({ role: turn.role === 'person' ? 'user' : 'assistant', content: turn.text }));
  const body: Json = { model, max_tokens: question.maxOutput, system: question.system, messages };
  if (question.webSearch) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: ANTHROPIC_SEARCHES }];
  const sources: AiSource[] = [];
  const parts: string[] = [];
  for (let attempt = 0; attempt <= ANTHROPIC_CONTINUATIONS; attempt += 1) {
    const result = await call(fetcher, `${ANTHROPIC_BASE}/messages`, { method: 'POST', headers: headers('anthropic', key), body: JSON.stringify(body) }, key, ANSWER_TIMEOUT_MS);
    if (!result.ok) return result;
    const content = list(result.value.content).filter(isObject);
    for (const block of content) {
      if (block.type !== 'text') continue;
      parts.push(words(block.text));
      for (const citation of list(block.citations).filter(isObject)) if (citation.type === 'web_search_result_location') addSource(sources, citation.url, citation.title);
    }
    if (result.value.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content });
  }
  const text = parts.join('').trim();
  return text === '' ? { ok: false, failure: 'provider_failed', detail: 'The answer came back empty.' } : { ok: true, value: { text, sources } };
}

async function askGoogle(fetcher: Fetcher, key: string, model: string, question: Question): Promise<Outcome<Answer>> {
  const body: Json = {
    systemInstruction: { parts: [{ text: question.system }] },
    contents: question.turns.map((turn) => ({ role: turn.role === 'person' ? 'user' : 'model', parts: [{ text: turn.text }] })),
    generationConfig: { maxOutputTokens: question.maxOutput },
  };
  if (question.webSearch) body.tools = [{ google_search: {} }];
  const url = `${GOOGLE_BASE}/models/${encodeURIComponent(model)}:generateContent`;
  const result = await call(fetcher, url, { method: 'POST', headers: headers('google', key), body: JSON.stringify(body) }, key, ANSWER_TIMEOUT_MS);
  if (!result.ok) return result;
  const candidate = list(result.value.candidates).find(isObject);
  const content = isObject(candidate?.content) ? candidate.content : {};
  const text = list(content.parts)
    .filter(isObject)
    .filter((part) => part.thought !== true)
    .map((part) => words(part.text))
    .join('')
    .trim();
  const sources: AiSource[] = [];
  const grounding = isObject(candidate?.groundingMetadata) ? candidate.groundingMetadata : {};
  for (const chunk of list(grounding.groundingChunks).filter(isObject)) if (isObject(chunk.web)) addSource(sources, chunk.web.uri, chunk.web.title);
  return text === '' ? { ok: false, failure: 'provider_failed', detail: 'The answer came back empty.' } : { ok: true, value: { text, sources } };
}

export function ask(fetcher: Fetcher, provider: AiProvider, key: string, model: string, question: Question): Promise<Outcome<Answer>> {
  if (provider === 'anthropic') return askAnthropic(fetcher, key, model, question);
  if (provider === 'google') return askGoogle(fetcher, key, model, question);
  return askResponses(fetcher, provider, key, model, question);
}
