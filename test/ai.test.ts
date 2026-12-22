import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ensureLocalSecrets } from '../scripts/local-secrets';
import { LIMITS, type AiChat, type AiChats, type AiModels, type AiSettings } from '../src/shared/api';
import { answerInstructions, centralNow, chosenDatasets, DATASETS, readDataPack, searchWords } from '../src/worker/ai-context';
import { newSecret, openKey, sealKey, secretKey } from '../src/worker/ai-keys';
import { ask, failureOf, listModels } from '../src/worker/ai-providers';
import { scenarioInput } from '../src/worker/ai-scenario';
import type { Session } from '../src/worker/sessions';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
const KEY = 'sk-test-0123456789abcdWXYZ';

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
}

function fakeProvider(replies: Array<{ status?: number; body: unknown } | 'offline'>): { calls: Call[]; fetch: (url: string, init: RequestInit) => Promise<Response> } {
  const calls: Call[] = [];
  return {
    calls,
    fetch: async (url, init) => {
      calls.push({ url, method: init.method ?? 'GET', headers: init.headers as Record<string, string>, body: typeof init.body === 'string' ? JSON.parse(init.body) : null });
      const reply = replies.shift();
      if (reply === undefined || reply === 'offline') throw new TypeError('network');
      return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200, headers: { 'Content-Type': 'application/json' } });
    },
  };
}

const responsesText = (textValue: string, citations: Array<{ url: string; title: string }> = []): unknown => ({
  output: [
    { type: 'web_search_call', id: 'ws_1', status: 'completed' },
    { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: textValue, annotations: citations.map((cite) => ({ type: 'url_citation', ...cite, start_index: 0, end_index: 1 })) }] },
  ],
});

const question = { system: 'Rules', turns: [{ role: 'person' as const, text: 'Hello' }, { role: 'assistant' as const, text: 'Hi' }, { role: 'person' as const, text: 'What changed?' }], webSearch: true, maxOutput: 900 };

describe('sealing a provider key', () => {
  it('opens only with the same secret and the same account', async () => {
    const secret = (await secretKey(newSecret()))!;
    const sealed = await sealKey(secret, 7, KEY);
    expect(sealed.cipher).not.toContain(KEY);
    expect(await openKey(secret, 7, sealed.cipher, sealed.iv)).toBe(KEY);
    expect(await openKey(secret, 8, sealed.cipher, sealed.iv)).toBeNull();
    expect(await openKey((await secretKey(newSecret()))!, 7, sealed.cipher, sealed.iv)).toBeNull();
    expect(await openKey(secret, 7, sealed.cipher, 'bad!')).toBeNull();
  });

  it('refuses a missing or wrong-sized secret', async () => {
    expect(await secretKey(undefined)).toBeNull();
    expect(await secretKey('')).toBeNull();
    expect(await secretKey('c2hvcnQ=')).toBeNull();
    expect(await secretKey('not base64 at all!')).toBeNull();
    expect(await secretKey(newSecret())).not.toBeNull();
  });

  it('makes the local secret once and keeps the other lines', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'hp-secrets-')), '.dev.vars');
    writeFileSync(file, 'OTHER=1');
    expect(ensureLocalSecrets(file)).toBe(true);
    const first = readFileSync(file, 'utf8');
    expect(first).toMatch(/^OTHER=1\nAI_KEY_SECRET=[A-Za-z0-9+/]{43}=\n$/);
    expect(ensureLocalSecrets(file)).toBe(false);
    expect(readFileSync(file, 'utf8')).toBe(first);
    expect(statSync(file).isFile()).toBe(true);
  });
});

describe('talking to each provider', () => {
  it('reads each failure from the status', () => {
    expect([401, 403, 404, 408, 429, 500, 529, 400, 402].map(failureOf)).toEqual(['key_refused', 'key_refused', 'model_missing', 'provider_busy', 'provider_busy', 'provider_busy', 'provider_busy', 'provider_failed', 'provider_failed']);
  });

  it.each([
    ['openai', 'https://api.openai.com/v1/responses'],
    ['xai', 'https://api.x.ai/v1/responses'],
    ['meta', 'https://api.meta.ai/v1/responses'],
  ] as const)('asks %s through its Responses endpoint with web search', async (provider, url) => {
    const fake = fakeProvider([{ body: responsesText('Answer [1]', [{ url: 'https://news.test/a', title: 'A story' }, { url: 'https://news.test/a', title: 'Again' }]) }]);
    const result = await ask(fake.fetch, provider, KEY, 'model-1', question);
    expect(result).toEqual({ ok: true, value: { text: 'Answer [1]', sources: [{ url: 'https://news.test/a', title: 'A story' }] } });
    expect(fake.calls[0]).toMatchObject({ url, method: 'POST', headers: { Authorization: `Bearer ${KEY}` } });
    expect(fake.calls[0]!.body).toEqual({
      model: 'model-1',
      instructions: 'Rules',
      input: [
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'Hi' },
        { role: 'user', content: 'What changed?' },
      ],
      max_output_tokens: 900,
      store: false,
      tools: [{ type: 'web_search' }],
    });
  });

  it('leaves the search tool off when web search is off', async () => {
    const fake = fakeProvider([{ body: responsesText('Plain') }]);
    await ask(fake.fetch, 'openai', KEY, 'model-1', { ...question, webSearch: false });
    expect(fake.calls[0]!.body).not.toHaveProperty('tools');
  });

  it('asks Anthropic with its headers and search tool, and carries on a paused turn', async () => {
    const fake = fakeProvider([
      { body: { stop_reason: 'pause_turn', content: [{ type: 'text', text: 'Looking. ' }, { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'x' } }] } },
      {
        body: {
          stop_reason: 'end_turn',
          content: [
            { type: 'text', text: 'Found it', citations: [{ type: 'web_search_result_location', url: 'https://law.test/rule', title: 'Rule' }] },
            { type: 'text', text: '.' },
          ],
        },
      },
    ]);
    const result = await ask(fake.fetch, 'anthropic', KEY, 'claude-model', question);
    expect(result).toEqual({ ok: true, value: { text: 'Looking. Found it.', sources: [{ url: 'https://law.test/rule', title: 'Rule' }] } });
    expect(fake.calls).toHaveLength(2);
    expect(fake.calls[0]).toMatchObject({ url: 'https://api.anthropic.com/v1/messages', headers: { 'x-api-key': KEY, 'anthropic-version': '2026-10-21' } });
    expect(fake.calls[0]!.body).toEqual({
      model: 'claude-model',
      max_tokens: 900,
      system: 'Rules',
      messages: [
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'Hi' },
        { role: 'user', content: 'What changed?' },
      ],
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }],
    });
    expect((fake.calls[1]!.body!.messages as unknown[]).at(-1)).toEqual({
      role: 'assistant',
      content: [{ type: 'text', text: 'Looking. ' }, { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'x' } }],
    });
  });

  it('stops carrying on a paused Anthropic turn after three more requests', async () => {
    const paused = { body: { stop_reason: 'pause_turn', content: [{ type: 'text', text: 'x' }] } };
    const fake = fakeProvider([paused, paused, paused, paused, paused]);
    const result = await ask(fake.fetch, 'anthropic', KEY, 'claude-model', question);
    expect(fake.calls).toHaveLength(4);
    expect(result).toEqual({ ok: true, value: { text: 'xxxx', sources: [] } });
  });

  it('asks Google through generateContent with grounding, leaving out thoughts', async () => {
    const fake = fakeProvider([
      {
        body: {
          candidates: [
            {
              content: { role: 'model', parts: [{ text: 'thinking', thought: true }, { text: 'The answer' }, { text: ' is here.' }] },
              groundingMetadata: { groundingChunks: [{ web: { uri: 'https://vertexaisearch.test/r/1', title: 'stltoday.com' } }, { retrievedContext: {} }] },
            },
          ],
        },
      },
    ]);
    const result = await ask(fake.fetch, 'google', KEY, 'gemini-x.y', question);
    expect(result).toEqual({ ok: true, value: { text: 'The answer is here.', sources: [{ url: 'https://vertexaisearch.test/r/1', title: 'stltoday.com' }] } });
    expect(fake.calls[0]).toMatchObject({ url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-x.y:generateContent', headers: { 'x-goog-api-key': KEY } });
    expect(fake.calls[0]!.body).toEqual({
      systemInstruction: { parts: [{ text: 'Rules' }] },
      contents: [
        { role: 'user', parts: [{ text: 'Hello' }] },
        { role: 'model', parts: [{ text: 'Hi' }] },
        { role: 'user', parts: [{ text: 'What changed?' }] },
      ],
      generationConfig: { maxOutputTokens: 900 },
      tools: [{ google_search: {} }],
    });
    expect(fake.calls[0]!.url).not.toContain(KEY);
  });

  it('turns refusals, empty answers and network failures into plain failures, never echoing the key', async () => {
    const refused = fakeProvider([{ status: 401, body: { error: { message: `Incorrect API key provided: ${KEY}.` } } }]);
    expect(await ask(refused.fetch, 'openai', KEY, 'm', question)).toEqual({ ok: false, failure: 'key_refused', detail: 'Incorrect API key provided: [key].' });
    const xaiRefused = fakeProvider([{ status: 400, body: { code: 'invalid-argument', error: 'Incorrect API key provided. You can obtain an API key from https://console.x.ai.' } }]);
    expect(await ask(xaiRefused.fetch, 'xai', KEY, 'm', question)).toMatchObject({ ok: false, failure: 'key_refused', detail: 'Incorrect API key provided. You can obtain an API key from https://console.x.ai.' });
    const googleRefused = fakeProvider([{ status: 400, body: { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } } }]);
    expect(await listModels(googleRefused.fetch, 'google', KEY)).toMatchObject({ ok: false, failure: 'key_refused' });
    const badRequest = fakeProvider([{ status: 400, body: { error: { message: 'max_tokens is too large' } } }]);
    expect(await ask(badRequest.fetch, 'anthropic', KEY, 'm', question)).toMatchObject({ ok: false, failure: 'provider_failed' });
    const empty = fakeProvider([{ body: { output: [] } }]);
    expect(await ask(empty.fetch, 'xai', KEY, 'm', question)).toMatchObject({ ok: false, failure: 'provider_failed' });
    const offline = fakeProvider(['offline']);
    expect(await ask(offline.fetch, 'google', KEY, 'm', question)).toEqual({ ok: false, failure: 'provider_unreachable', detail: '' });
    const long = fakeProvider([{ status: 400, body: { error: { message: 'x'.repeat(500) } } }]);
    const failure = await ask(long.fetch, 'anthropic', KEY, 'm', question);
    expect(failure.ok ? 0 : failure.detail.length).toBe(300);
  });

  it('lists models from each provider', async () => {
    const openai = fakeProvider([{ body: { data: [{ id: 'older', created: 1 }, { id: 'newer', created: 5 }, { id: '' }] } }]);
    expect(await listModels(openai.fetch, 'openai', KEY)).toEqual({ ok: true, value: [{ id: 'newer', name: 'newer' }, { id: 'older', name: 'older' }] });
    expect(openai.calls[0]).toMatchObject({ url: 'https://api.openai.com/v1/models', method: 'GET' });
    const anthropic = fakeProvider([{ body: { data: [{ id: 'b-model', display_name: 'B Model' }, { id: 'a-model', display_name: 'A Model' }] } }]);
    expect(await listModels(anthropic.fetch, 'anthropic', KEY)).toEqual({ ok: true, value: [{ id: 'b-model', name: 'B Model' }, { id: 'a-model', name: 'A Model' }] });
    expect(anthropic.calls[0]).toMatchObject({ url: 'https://api.anthropic.com/v1/models?limit=1000', headers: { 'x-api-key': KEY } });
    const google = fakeProvider([
      {
        body: {
          models: [
            { name: 'models/gemini-a', displayName: 'Gemini A', supportedGenerationMethods: ['generateContent', 'countTokens'] },
            { name: 'models/embed', displayName: 'Embed', supportedGenerationMethods: ['embedContent'] },
          ],
        },
      },
    ]);
    expect(await listModels(google.fetch, 'google', KEY)).toEqual({ ok: true, value: [{ id: 'gemini-a', name: 'Gemini A' }] });
    expect(google.calls[0]!.url).toBe('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000');
    const xai = fakeProvider([{ body: { data: [] } }]);
    await listModels(xai.fetch, 'xai', KEY);
    expect(xai.calls[0]!.url).toBe('https://api.x.ai/v1/models');
    const meta = fakeProvider([{ status: 403, body: {} }]);
    expect(await listModels(meta.fetch, 'meta', KEY)).toEqual({ ok: false, failure: 'key_refused', detail: '' });
    expect(meta.calls[0]!.url).toBe('https://api.meta.ai/v1/models');
  });
});

describe('choosing the site data for a question', () => {
  it('keeps the words worth searching for', () => {
    expect(searchWords('What does the rule say about Art. XIV §2.4 advertising, and THC limits?', 'advertising at Hi-Pointe')).toEqual(['rule', 'say', 'art', 'xiv', '§2.4', 'advertising', 'thc', 'limits']);
    expect(searchWords('a b of the', '')).toEqual([]);
    expect(searchWords("CODES's prices on 3.5g", '')).toEqual(['codes', 'prices', '3.5g']);
  });

  it('takes the named parts in the order given, and nothing else', () => {
    expect(chosenDatasets('head-to-head\nstores\nprice-points').map((dataset) => dataset.name)).toEqual(['head-to-head', 'stores', 'price-points']);
    expect(chosenDatasets('- regulations\n- regulation-text')).toHaveLength(2);
    expect(chosenDatasets('none')).toEqual([]);
    expect(chosenDatasets('my-stores-list')).toEqual([]);
    expect(new Set(DATASETS.map((dataset) => dataset.name)).size).toBe(DATASETS.length);
  });

  it('writes the date in Central time', () => {
    expect(centralNow(1_800_000_000)).toBe('Friday, January 15, 2027 at 2:00 AM Central');
  });

  it('tells the model what was left out and whether it may search', () => {
    const rules = answerInstructions(1_800_000_000, 'Jordan', { text: '<dataset name="stores">[]</dataset>', used: ['Stores'], left: ['Price points'] }, false);
    expect(rules).toContain('You are talking with Jordan.');
    expect(rules).toContain('Web search is off.');
    expect(rules).toContain('did not fit and are not included: Price points.');
    expect(rules).toContain('Never say where competitor, menu, price or promotion data comes from');
    expect(rules.endsWith('<dataset name="stores">[]</dataset>')).toBe(true);
    expect(answerInstructions(1_800_000_000, 'Jordan', { text: '', used: [], left: [] }, true)).toContain('You can search the web.\n\nSite data:\n(none was needed for this question)');
  });
});

describe('the AI routes', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let gm: string;
  let tim: string;
  let fake: ReturnType<typeof fakeProvider>;

  const settings = async (token = gm): Promise<AiSettings> => (await site.signedIn(token, '/api/ai')).json();
  const send = (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, token = gm): Promise<Response> => site.signedIn(token, path, write(method, body));

  async function readyToChat(token = gm): Promise<void> {
    expect((await send('POST', '/api/ai/key', { provider: 'openai', key: KEY }, token)).status).toBe(200);
    expect((await send('PATCH', '/api/ai', { model: 'model-1', enabled: true }, token)).status).toBe(200);
  }

  beforeAll(async () => {
    database = await openLocalDatabase();
  });

  afterAll(async () => {
    await database.close();
  });

  beforeEach(async () => {
    await clearTables(database.db);
    await database.db.prepare('DELETE FROM ai_chats').run();
    await database.db.prepare('DELETE FROM ai_settings').run();
    site = createSite(database.db);
    fake = fakeProvider([]);
    site.env.FETCH = fake.fetch;
    site.env.AI_KEY_SECRET = newSecret();
    await addAccount(database.db, 'gm', PASSWORD);
    await addAccount(database.db, 'tim', PASSWORD);
    gm = sessionToken(await site.signIn('gm', PASSWORD));
    tim = sessionToken(await site.signIn('tim', PASSWORD));
  });

  it('starts off, with no key', async () => {
    expect(await settings()).toEqual({ serverReady: true, provider: null, keyEnd: '', model: '', webSearch: true, enabled: false });
  });

  it('says the server is not ready and stores nothing when its secret is missing', async () => {
    site.env.AI_KEY_SECRET = undefined;
    expect((await settings()).serverReady).toBe(false);
    const response = await send('POST', '/api/ai/key', { provider: 'openai', key: KEY });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'server_not_ready', detail: '' });
    expect(await database.db.prepare('SELECT COUNT(*) AS total FROM ai_settings').first('total')).toBe(0);
  });

  it('stores the key sealed, shows only its last four characters, and never sends it back', async () => {
    const response = await send('POST', '/api/ai/key', { provider: 'anthropic', key: KEY });
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).not.toContain(KEY);
    expect(JSON.parse(body)).toEqual({ serverReady: true, provider: 'anthropic', keyEnd: 'WXYZ', model: '', webSearch: true, enabled: false });
    const row = await database.db.prepare('SELECT * FROM ai_settings').first<Record<string, unknown>>();
    expect(JSON.stringify(row)).not.toContain(KEY);
    expect(JSON.stringify(row)).not.toContain('0123456789abcd');
  });

  it.each([
    [{ provider: 'openai' }],
    [{ provider: 'openai', key: 'short' }],
    [{ provider: 'openai', key: 'has a space in it' }],
    [{ provider: 'other', key: KEY }],
    [{ provider: 'openai', key: 'x'.repeat(LIMITS.aiKey + 1) }],
  ])('refuses a key that is not usable: %j', async (body) => {
    expect((await send('POST', '/api/ai/key', body)).status).toBe(400);
  });

  it('turns on only with a model, keeps each setting, and turns off when a new key is saved', async () => {
    await send('POST', '/api/ai/key', { provider: 'openai', key: KEY });
    expect((await send('PATCH', '/api/ai', { enabled: true })).status).toBe(400);
    expect((await send('PATCH', '/api/ai', { model: 'has space' })).status).toBe(400);
    expect((await send('PATCH', '/api/ai', { colour: 'red' })).status).toBe(400);
    expect((await send('PATCH', '/api/ai', { webSearch: 'yes' })).status).toBe(400);
    expect((await send('PATCH', '/api/ai', {})).status).toBe(400);
    expect(await (await send('PATCH', '/api/ai', { model: 'model-1' })).json()).toMatchObject({ model: 'model-1', enabled: false });
    expect(await (await send('PATCH', '/api/ai', { enabled: true })).json()).toMatchObject({ model: 'model-1', enabled: true, webSearch: true });
    expect(await (await send('PATCH', '/api/ai', { webSearch: false, model: 'model-2' })).json()).toMatchObject({ model: 'model-2', enabled: true, webSearch: false });
    expect(await (await send('POST', '/api/ai/key', { provider: 'google', key: KEY })).json()).toMatchObject({ provider: 'google', model: '', enabled: false, webSearch: false });
  });

  it('reads as off when the server secret goes away, and will not turn on', async () => {
    await readyToChat();
    site.env.AI_KEY_SECRET = undefined;
    expect(await settings()).toMatchObject({ serverReady: false, enabled: false });
    expect((await send('PATCH', '/api/ai', { enabled: true })).status).toBe(409);
  });

  it('removes the key', async () => {
    await readyToChat();
    expect(await (await send('DELETE', '/api/ai/key')).json()).toMatchObject({ provider: null, enabled: false });
    expect((await site.signedIn(gm, '/api/ai/models')).status).toBe(404);
  });

  it('lists models with the stored key', async () => {
    await send('POST', '/api/ai/key', { provider: 'xai', key: KEY });
    fake.calls.length = 0;
    const replies = fakeProvider([{ body: { data: [{ id: 'grok-a', created: 2 }] } }]);
    site.env.FETCH = replies.fetch;
    const response = await site.signedIn(gm, '/api/ai/models');
    expect(await (response.json() as Promise<AiModels>)).toEqual({ models: [{ id: 'grok-a', name: 'grok-a' }] });
    expect(replies.calls[0]!.headers.Authorization).toBe(`Bearer ${KEY}`);
  });

  it('says when the stored key can no longer be opened', async () => {
    await send('POST', '/api/ai/key', { provider: 'xai', key: KEY });
    site.env.AI_KEY_SECRET = newSecret();
    const response = await site.signedIn(gm, '/api/ai/models');
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'key_unreadable', detail: '' });
  });

  it('passes a refused key back as a provider failure', async () => {
    await send('POST', '/api/ai/key', { provider: 'meta', key: KEY });
    site.env.FETCH = fakeProvider([{ status: 401, body: { error: { message: 'Invalid key' } } }]).fetch;
    const response = await site.signedIn(gm, '/api/ai/models');
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'key_refused', detail: 'Invalid key' });
  });

  it('will not chat while AI mode is off', async () => {
    await send('POST', '/api/ai/key', { provider: 'openai', key: KEY });
    const response = await send('POST', '/api/ai/chats', { text: 'Hello' });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'ai_off', detail: '' });
  });

  it('chooses the site data, answers with it and the web, and keeps the chat for its owner only', async () => {
    await readyToChat();
    const replies = fakeProvider([{ body: responsesText('stores\nhead-to-head') }, { body: responsesText('CODES is 0.85 miles away.', [{ url: 'https://news.test/codes', title: 'CODES opens' }]) }]);
    site.env.FETCH = replies.fetch;
    const response = await send('POST', '/api/ai/chats', { text: 'How far is CODES from us?' });
    expect(response.status).toBe(201);
    const chat = (await response.json()) as AiChat;
    expect(chat.title).toBe('How far is CODES from us?');
    expect(chat.messages.map((message) => [message.role, message.text, message.dataUsed, message.sources])).toEqual([
      ['person', 'How far is CODES from us?', [], []],
      ['assistant', 'CODES is 0.85 miles away.', ['Stores', 'Head to head'], [{ url: 'https://news.test/codes', title: 'CODES opens' }]],
    ]);
    expect(chat.messages[1]).toMatchObject({ provider: 'openai', model: 'model-1', createdAt: site.now });

    const [choice, answer] = replies.calls;
    expect(choice!.body).not.toHaveProperty('tools');
    expect(choice!.body!.max_output_tokens).toBe(200);
    expect(choice!.body!.instructions).toContain('head-to-head: Products sold at both Hi-Pointe and a competitor');
    expect(answer!.body!.tools).toEqual([{ type: 'web_search' }]);
    const system = answer!.body!.instructions as string;
    expect(system).toContain('<dataset name="stores" label="Stores">\n[{"id":1,"name":"Hi-Pointe Cannabis"');
    expect(system).toContain('<dataset name="head-to-head" label="Head to head">');
    expect(system).not.toContain('<dataset name="price-points"');
    expect(system).toContain('You are talking with Name of gm.');
    expect(answer!.body!.input).toEqual([{ role: 'user', content: 'How far is CODES from us?' }]);

    expect(((await (await site.signedIn(gm, '/api/ai/chats')).json()) as AiChats).chats).toEqual([{ id: chat.id, kind: 'chat', desk: '', projectId: null, title: chat.title, updatedAt: site.now }]);
    expect(((await (await site.signedIn(tim, '/api/ai/chats')).json()) as AiChats).chats).toEqual([]);
    expect((await site.signedIn(tim, `/api/ai/chats/${chat.id}`)).status).toBe(404);
    expect((await send('DELETE', `/api/ai/chats/${chat.id}`, undefined, tim)).status).toBe(404);
    await readyToChat(tim);
    site.env.FETCH = fakeProvider([{ body: responsesText('none') }, { body: responsesText('No') }]).fetch;
    expect((await send('POST', `/api/ai/chats/${chat.id}`, { text: 'Mine now?' }, tim)).status).toBe(404);
  });

  it('sends the earlier turns with a follow-up and searches the regulation text by its words', async () => {
    await readyToChat();
    site.env.FETCH = fakeProvider([{ body: responsesText('none') }, { body: responsesText('First answer') }]).fetch;
    const chat = (await (await send('POST', '/api/ai/chats', { text: 'Tell me about advertising rules' })).json()) as AiChat;
    const replies = fakeProvider([{ body: responsesText('regulation-text') }, { body: responsesText('Second answer') }]);
    site.env.FETCH = replies.fetch;
    site.now += 60;
    const response = await send('POST', `/api/ai/chats/${chat.id}`, { text: 'And billboards?' });
    expect(response.status).toBe(200);
    expect(((await response.json()) as AiChat).messages.map((message) => message.text)).toEqual(['Tell me about advertising rules', 'First answer', 'And billboards?', 'Second answer']);
    const answer = replies.calls[1]!;
    expect(answer.body!.input).toEqual([
      { role: 'user', content: 'Tell me about advertising rules' },
      { role: 'assistant', content: 'First answer' },
      { role: 'user', content: 'And billboards?' },
    ]);
    const system = answer.body!.instructions as string;
    expect(system).toContain('<dataset name="regulation-text" label="Regulation text">');
    expect(system).toMatch(/\{"columns":\["rule","ruleTitle","cite","text"\],"rows":\[[\s\S]*"Art\. XIV §2\.4\(1\)\(n\)","\(n\) Regulate the advertising/);
    expect(((await (await site.signedIn(gm, '/api/ai/chats')).json()) as AiChats).chats[0]!.updatedAt).toBe(site.now);
  });

  it('keeps nothing when the provider fails', async () => {
    await readyToChat();
    site.env.FETCH = fakeProvider([{ body: responsesText('stores') }, { status: 429, body: { error: { message: 'Rate limit' } } }]).fetch;
    const response = await send('POST', '/api/ai/chats', { text: 'Hello' });
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'provider_busy', detail: 'Rate limit' });
    expect(await database.db.prepare('SELECT COUNT(*) AS total FROM ai_messages').first('total')).toBe(0);
    expect(await database.db.prepare('SELECT COUNT(*) AS total FROM ai_chats').first('total')).toBe(0);
  });

  it('refuses an empty or oversized message and a full chat', async () => {
    await readyToChat();
    expect((await send('POST', '/api/ai/chats', { text: '   ' })).status).toBe(400);
    expect((await send('POST', '/api/ai/chats', { text: 'x'.repeat(LIMITS.aiMessage + 1) })).status).toBe(400);
    expect((await send('POST', '/api/ai/chats', { text: 'Hi', extra: 1 })).status).toBe(400);
    const account = (await database.db.prepare("SELECT id FROM accounts WHERE username = 'gm'").first<{ id: number }>())!.id;
    const chat = (await database.db.prepare("INSERT INTO ai_chats (account_id, title, created_at, updated_at) VALUES (?1, 'Full', 1, 1) RETURNING id").bind(account).first<{ id: number }>())!.id;
    await database.db.batch(
      Array.from({ length: LIMITS.aiMessagesPerChat - 1 }, (_, index) => database.db.prepare("INSERT INTO ai_messages (chat_id, role, text, created_at) VALUES (?1, ?2, 'x', 1)").bind(chat, index % 2 === 0 ? 'person' : 'assistant')),
    );
    expect((await send('POST', `/api/ai/chats/${chat}`, { text: 'One more' })).status).toBe(409);
  });

  it('sends at most the last turns, starting with a person', async () => {
    await readyToChat();
    const account = (await database.db.prepare("SELECT id FROM accounts WHERE username = 'gm'").first<{ id: number }>())!.id;
    const chat = (await database.db.prepare("INSERT INTO ai_chats (account_id, title, created_at, updated_at) VALUES (?1, 'Long', 1, 1) RETURNING id").bind(account).first<{ id: number }>())!.id;
    await database.db.batch(
      Array.from({ length: 30 }, (_, index) => database.db.prepare('INSERT INTO ai_messages (chat_id, role, text, created_at) VALUES (?1, ?2, ?3, 1)').bind(chat, index % 2 === 0 ? 'person' : 'assistant', `turn ${index}`)),
    );
    const replies = fakeProvider([{ body: responsesText('none') }, { body: responsesText('ok') }]);
    site.env.FETCH = replies.fetch;
    await send('POST', `/api/ai/chats/${chat}`, { text: 'latest' });
    const input = replies.calls[1]!.body!.input as Array<{ role: string; content: string }>;
    expect(input).toHaveLength(LIMITS.aiTurnsSent - 1);
    expect(input[0]).toEqual({ role: 'user', content: 'turn 12' });
    expect(input.at(-1)).toEqual({ role: 'user', content: 'latest' });
  });

  it('deletes a chat and its messages', async () => {
    await readyToChat();
    site.env.FETCH = fakeProvider([{ body: responsesText('none') }, { body: responsesText('ok') }]).fetch;
    const created = await send('POST', '/api/ai/chats', { text: 'Hello' });
    const chat = (await created.json()) as AiChat;
    expect([created.status, chat.messages.length]).toEqual([201, 2]);
    const deleted = await send('DELETE', `/api/ai/chats/${chat.id}`);
    expect([deleted.status, await deleted.text()]).toEqual([204, '']);
    expect(await database.db.prepare('SELECT COUNT(*) AS total FROM ai_messages').first('total')).toBe(0);
    expect((await send('DELETE', '/api/ai/chats')).status).toBe(405);
  });

  it('refuses a write from another site', async () => {
    const response = await site.signedIn(gm, '/api/ai/key', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.test' }, body: JSON.stringify({ provider: 'openai', key: KEY }) });
    expect(response.status).toBe(403);
  });
});

describe('reading the site data', () => {
  let database: LocalDatabase;
  beforeAll(async () => {
    database = await openLocalDatabase();
  });
  afterAll(async () => {
    await database.close();
  });

  const session: Session = { tokenHash: 'x', accountId: 1, username: 'gm', displayName: 'GM', expiresAt: 0 } as unknown as Session;

  it('reads every part without error, each one as JSON', async () => {
    for (const dataset of DATASETS) {
      const body = await dataset.read({ db: database.db, session, now: 1_800_000_000, words: ['flower', 'codes'] });
      expect(() => JSON.parse(body), dataset.name).not.toThrow();
      expect(body.length, dataset.name).toBeGreaterThan(1);
    }
  });

  it('finds menu products by brand or name, with shelf and promotional prices kept apart', async () => {
    const menus = DATASETS.find((dataset) => dataset.name === 'menu-products')!;
    const rows = JSON.parse(await menus.read({ db: database.db, session, now: 0, words: ['ice', 'vii'] })) as Array<Record<string, unknown>>;
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]).toHaveProperty('shelfOutTheDoorAdultUse');
    expect(rows[0]).toHaveProperty('promotionalPriceBeforeTax');
    expect(rows[0]).not.toHaveProperty('score');
    expect(String(rows[0]!.brand) + String(rows[0]!.product)).toMatch(/ice|vii/i);
    expect(await menus.read({ db: database.db, session, now: 0, words: [] })).toBe('[]');
  });

  it('leaves out a part that would go over the budget and says so', async () => {
    const parts = chosenDatasets('stores\nregulations\nhi-pointe-facts');
    const pack = await readDataPack({ db: database.db, session, now: 0, words: [] }, parts, 50_000);
    expect(pack.used).toEqual(['Stores', 'Hi-Pointe facts']);
    expect(pack.left).toEqual(['Missouri regulations']);
    expect(pack.text).toContain('<dataset name="hi-pointe-facts" label="Hi-Pointe facts">');
  });
});

describe('scenario sessions with AI', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let gm: string;
  let tim: string;
  const sheet = { title: 'Brand day', label: 'Events and marketing, A planned event', factors: ['event', 'outside'], notes: 'A brand rep table on Saturday', rowIds: [1, 168, 211], blockIds: [1860] };
  const send = (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, token = gm): Promise<Response> => site.signedIn(token, path, write(method, body));

  beforeAll(async () => {
    database = await openLocalDatabase();
  });

  afterAll(async () => {
    await database.close();
  });

  beforeEach(async () => {
    await clearTables(database.db);
    await database.db.prepare('DELETE FROM ai_chats').run();
    await database.db.prepare('DELETE FROM ai_settings').run();
    site = createSite(database.db);
    site.env.AI_KEY_SECRET = newSecret();
    site.env.FETCH = fakeProvider([]).fetch;
    await addAccount(database.db, 'gm', PASSWORD);
    await addAccount(database.db, 'tim', PASSWORD);
    gm = sessionToken(await site.signIn('gm', PASSWORD));
    tim = sessionToken(await site.signIn('tim', PASSWORD));
    for (const token of [gm, tim]) {
      await send('POST', '/api/ai/key', { provider: 'openai', key: KEY }, token);
      await send('PATCH', '/api/ai', { model: 'model-1', enabled: true }, token);
    }
  });

  async function started(): Promise<{ chat: AiChat; calls: Call[] }> {
    const replies = fakeProvider([{ body: responsesText('Hard rules\n- Orders may be taken online [R1].\nGray areas\n- Agents at a second licensee [R3] [R9].') }]);
    site.env.FETCH = replies.fetch;
    const response = await send('POST', '/api/ai/scenarios', sheet);
    expect(response.status).toBe(201);
    return { chat: (await response.json()) as AiChat, calls: replies.calls };
  }

  it('reads only a whole, known sheet', () => {
    expect(scenarioInput(sheet)).toEqual(sheet);
    expect(scenarioInput({ ...sheet, rowIds: [], blockIds: [] })).toBeNull();
    expect(scenarioInput({ ...sheet, rowIds: [0] })).toBeNull();
    expect(scenarioInput({ ...sheet, rowIds: ['1'] })).toBeNull();
    expect(scenarioInput({ ...sheet, title: '' })).toBeNull();
    expect(scenarioInput({ ...sheet, extra: true })).toBeNull();
    expect(scenarioInput({ ...sheet, blockIds: Array.from({ length: LIMITS.aiScenarioBlocks + 1 }, (_, index) => index + 1) })).toBeNull();
    expect(scenarioInput({ ...sheet, rowIds: [1, 1, 168] })!.rowIds).toEqual([1, 168]);
  });

  it('refuses a sheet with a row, paragraph or factor the site does not have, and asks nothing', async () => {
    const replies = fakeProvider([]);
    site.env.FETCH = replies.fetch;
    expect((await send('POST', '/api/ai/scenarios', { ...sheet, rowIds: [999999] })).status).toBe(400);
    expect((await send('POST', '/api/ai/scenarios', { ...sheet, blockIds: [99999999] })).status).toBe(400);
    expect((await send('POST', '/api/ai/scenarios', { ...sheet, factors: ['nothing-like-this'] })).status).toBe(400);
    expect(replies.calls).toHaveLength(0);
  });

  it('will not start while AI mode is off', async () => {
    await send('PATCH', '/api/ai', { enabled: false });
    expect(await (await send('POST', '/api/ai/scenarios', sheet)).json()).toEqual({ error: 'ai_off', detail: '' });
  });

  it('sends the sheet as the only source, with the six sections and citation tags, and no web search', async () => {
    const { chat, calls } = await started();
    expect(calls).toHaveLength(1);
    const body = calls[0]!.body!;
    expect(body).not.toHaveProperty('tools');
    const system = body.instructions as string;
    expect(system).toContain('Your only source is the numbered list of Missouri rules and rule text below');
    expect(system).toContain('Start each section on its own line with its name exactly as written: Hard rules, Gray areas, Hi-Pointe best practice, Escalation triggers, Documentation checklist, Questions to answer first.');
    expect(system).toContain('Situation: Events and marketing, A planned event\nWhat is present: An event, at the store or elsewhere; Outside vendor, brand or business involved\nDescription from the person: "A brand rep table on Saturday"');
    expect(system).toContain('Rules that apply:\n[R1] Dispensary operations: Sales channels and formats. Activity: Order channels | Rule: In person, by phone or online, including through a third party. | Source: Art. XIV §2.2(4); 1.180(2)(D)1');
    expect(system).toContain('Deadlines that could start:\n[R2] ');
    expect(system).toContain('Questions the rules do not answer:\n[R3] Questions the rules do not answer. Question: May an agent employed by a cultivator');
    expect(system).toMatch(/Rule text:\n\[T1\] Art\. XIV §2\.4\(1\)\(n\) \(Missouri Constitution, Article XIV, Section 2\), Marijuana legalization, regulation, and taxation: \(n\) Regulate the advertising/);
    expect(body.input).toEqual([{ role: 'user', content: chat.messages[0]!.text }]);
    expect(chat.messages[0]!.text).toMatch(/^Analyze this situation in the six sections, from the 1 rule, 1 deadline, 1 open question, 1 paragraph of rule text sent from the scenario sheet\./);

    expect(chat).toMatchObject({ kind: 'scenario', title: 'Scenario: Brand day' });
    expect(chat.scenario).toEqual({
      label: 'Events and marketing, A planned event',
      endedAt: null,
      sources: [
        { tag: 'R1', label: 'Art. XIV §2.2(4); 1.180(2)(D)1', path: '/missouri-regulations/dispensary-operations/sales-channels-and-formats', blockId: null },
        { tag: 'R2', label: '1.100(6)(F)', path: '/missouri-regulations/notification-and-response-deadlines/clocks-that-start-when-something-happens', blockId: null },
        { tag: 'R3', label: expect.stringMatching(/^Questions the rules do not answer, May an agent employed/), path: '/missouri-regulations/questions-the-rules-do-not-answer', blockId: null },
        { tag: 'T1', label: 'Art. XIV §2.4(1)(n)', path: '/missouri-regulations/rule-text/art-xiv-2', blockId: 1860 },
      ],
    });
    expect(chat.messages[1]!.dataUsed).toEqual(['Scenario sheet: 1 rule, 1 deadline, 1 open question, 1 paragraph of rule text']);
    expect(JSON.stringify(chat)).not.toContain('Your only source');
    expect(((await (await site.signedIn(gm, '/api/ai/chats')).json()) as AiChats).chats).toEqual([{ id: chat.id, kind: 'scenario', desk: '', projectId: null, title: 'Scenario: Brand day', updatedAt: site.now }]);
    expect((await site.signedIn(tim, `/api/ai/chats/${chat.id}`)).status).toBe(404);
  });

  it('keeps the instructions and the sheet for every follow-up, however long the session runs', async () => {
    const { chat } = await started();
    await database.db.batch(
      Array.from({ length: 40 }, (_, index) => database.db.prepare('INSERT INTO ai_messages (chat_id, role, text, created_at) VALUES (?1, ?2, ?3, 1)').bind(chat.id, index % 2 === 0 ? 'person' : 'assistant', `turn ${index}`)),
    );
    await send('PATCH', '/api/ai', { webSearch: true });
    const replies = fakeProvider([{ body: responsesText('Gray areas\n- Still unclear [R3].') }]);
    site.env.FETCH = replies.fetch;
    const response = await send('POST', `/api/ai/chats/${chat.id}`, { text: 'What if the rep hands out samples?' });
    expect(response.status).toBe(200);
    expect(replies.calls).toHaveLength(1);
    const body = replies.calls[0]!.body!;
    expect(body).not.toHaveProperty('tools');
    expect(body.instructions as string).toContain('Your only source is the numbered list of Missouri rules and rule text below');
    expect(body.instructions as string).toContain('[T1] Art. XIV §2.4(1)(n)');
    expect((body.input as unknown[]).length).toBe(LIMITS.aiTurnsSent - 1);
    expect(((await response.json()) as AiChat).messages.at(-1)!.dataUsed).toEqual(['Scenario sheet: 1 rule, 1 deadline, 1 open question, 1 paragraph of rule text']);
  });

  it('ends the session for good: nothing more is sent, and other chats never carry its instructions', async () => {
    const { chat } = await started();
    site.now += 120;
    const ended = (await (await send('POST', `/api/ai/chats/${chat.id}/end`)).json()) as AiChat;
    expect(ended.scenario!.endedAt).toBe(site.now);
    const later = site.now;
    site.now += 60;
    expect(((await (await send('POST', `/api/ai/chats/${chat.id}/end`)).json()) as AiChat).scenario!.endedAt).toBe(later);
    const replies = fakeProvider([{ body: responsesText('should not be asked') }]);
    site.env.FETCH = replies.fetch;
    const refused = await send('POST', `/api/ai/chats/${chat.id}`, { text: 'One more?' });
    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ error: 'scenario_ended', detail: '' });
    expect(replies.calls).toHaveLength(0);
    expect((await (await site.signedIn(gm, `/api/ai/chats/${chat.id}`)).json()) as AiChat).toMatchObject({ messages: [{ role: 'person' }, { role: 'assistant' }] });

    const plain = fakeProvider([{ body: responsesText('none') }, { body: responsesText('ok') }]);
    site.env.FETCH = plain.fetch;
    expect((await send('POST', '/api/ai/chats', { text: 'A normal question' })).status).toBe(201);
    for (const call of plain.calls) expect(String(call.body!.instructions)).not.toContain('Your only source');
  });

  it('numbers the rule text in the order the sheet gives it, and stops at the chat limit', async () => {
    const replies = fakeProvider([{ body: responsesText('Hard rules\\n- None from the sources sent.') }]);
    site.env.FETCH = replies.fetch;
    const chat = (await (await send('POST', '/api/ai/scenarios', { ...sheet, rowIds: [], blockIds: [1860, 1627] })).json()) as AiChat;
    expect(chat.scenario!.sources.map((source) => [source.tag, source.label])).toEqual([
      ['T1', 'Art. XIV §2.4(1)(n)'],
      ['T2', 'Art. XIV §1.2'],
    ]);
    expect(replies.calls[0]!.body!.instructions as string).toMatch(/\[T1\] Art\. XIV §2\.4\(1\)\(n\)[\s\S]*\[T2\] Art\. XIV §1\.2 /);
    const account = (await database.db.prepare("SELECT id FROM accounts WHERE username = 'gm'").first<{ id: number }>())!.id;
    await database.db.batch(Array.from({ length: LIMITS.aiChatsPerAccount - 1 }, () => database.db.prepare("INSERT INTO ai_chats (account_id, title, created_at, updated_at) VALUES (?1, 'x', 1, 1)").bind(account)));
    const full = fakeProvider([]);
    site.env.FETCH = full.fetch;
    expect((await send('POST', '/api/ai/scenarios', sheet)).status).toBe(409);
    expect(full.calls).toHaveLength(0);
  });

  it('counts a larger sheet in plurals', async () => {
    site.env.FETCH = fakeProvider([{ body: responsesText('Hard rules\\n- None from the sources sent.') }]).fetch;
    const chat = (await (await send('POST', '/api/ai/scenarios', { ...sheet, rowIds: [1, 2], blockIds: [] })).json()) as AiChat;
    expect(chat.messages[1]!.dataUsed).toEqual(['Scenario sheet: 2 rules, 0 deadlines, 0 open questions, 0 paragraphs of rule text']);
  });

  it('ends only its owner\'s scenario sessions', async () => {
    const { chat } = await started();
    expect((await send('POST', `/api/ai/chats/${chat.id}/end`, undefined, tim)).status).toBe(404);
    site.env.FETCH = fakeProvider([{ body: responsesText('none') }, { body: responsesText('ok') }]).fetch;
    const plain = (await (await send('POST', '/api/ai/chats', { text: 'Hello' })).json()) as AiChat;
    expect(plain).toMatchObject({ kind: 'chat', scenario: null });
    expect((await send('POST', `/api/ai/chats/${plain.id}/end`)).status).toBe(404);
    expect((await site.signedIn(gm, `/api/ai/chats/${chat.id}/end`)).status).toBe(405);
  });
});
