import { AI_PROVIDERS, LIMITS, type AiChat, type AiDesk, type AiScenarioInfo, type AiChats, type AiFailure, type AiMessage, type AiModels, type AiProvider, type AiSettings, type AiSource } from '../shared/api';
import { answerInstructions, choiceInstructions, chosenDatasets, DATA_BUDGET, DATASETS, readDataPack, searchWords } from './ai-context';
import { openKey, sealKey, secretKey } from './ai-keys';
import { readScenario, scenarioDataUsed, scenarioInput, scenarioInstructions, scenarioOpening, type StoredScenario } from './ai-scenario';
import { OPEN_RULES, rulesOf } from '../shared/crossword';
import { WORDS } from './crossword';
import { boardInstructions, boardsFrom } from './crossword-ai';
import { ask, listModels, type Fetcher, type Turn } from './ai-providers';
import { addSuggestion, keepSuggestions, projectNames, readKept, shownSuggestion, splitAnswer, suggestedLines, suggestionInstructions, type KeptSuggestions } from './ai-suggestions';
import { readFocus } from './ai-workspace';
import { readView } from './desk';
import type { Env } from './env';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, removed, text } from './input';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 8192;
const SCENARIO_BODY_CHARACTERS = 16384;
const CHAT_PATH = /^\/api\/ai\/chats(?:\/([1-9][0-9]{0,9})(\/end)?)?$/;
const SUGGESTION_PATH = /^\/api\/ai\/messages\/([1-9][0-9]{0,9})\/suggestions$/;
const CHOICE_OUTPUT = 200;
const ANSWER_OUTPUT = 16_000;
const BOARD_OUTPUT = 8_000;
const KEY_END = 4;

interface SettingsRow {
  provider: AiProvider;
  model: string;
  keyCipher: string;
  keyIv: string;
  keyEnd: string;
  webSearch: number;
  enabled: number;
}

const methodNotAllowed = (allow: string): Response => json({ error: 'method_not_allowed' }, 405, { Allow: allow });
const PROVIDER_FAILURES: AiFailure[] = ['key_refused', 'model_missing', 'provider_busy', 'provider_failed', 'provider_unreachable'];
const failed = (failure: AiFailure, detail = ''): Response => json({ error: failure, detail }, PROVIDER_FAILURES.includes(failure) ? 502 : 409);
const isProvider = (value: unknown): value is AiProvider => AI_PROVIDERS.some((provider) => provider.id === value);

async function readRow(db: D1Database, accountId: number): Promise<SettingsRow | null> {
  return db
    .prepare('SELECT provider, model, key_cipher AS keyCipher, key_iv AS keyIv, key_end AS keyEnd, web_search AS webSearch, enabled FROM ai_settings WHERE account_id = ?1')
    .bind(accountId)
    .first<SettingsRow>();
}

function settingsOf(row: SettingsRow | null, serverReady: boolean): AiSettings {
  if (row === null) return { serverReady, provider: null, keyEnd: '', model: '', webSearch: true, enabled: false };
  return { serverReady, provider: row.provider, keyEnd: row.keyEnd, model: row.model, webSearch: row.webSearch === 1, enabled: row.enabled === 1 && serverReady };
}

async function settingsResponse(env: Env, accountId: number): Promise<Response> {
  const ready = (await secretKey(env.AI_KEY_SECRET)) !== null;
  return json(settingsOf(await readRow(env.DB, accountId), ready));
}

async function saveKey(env: Env, session: Session, body: Record<string, unknown>, now: number): Promise<Response> {
  const secret = await secretKey(env.AI_KEY_SECRET);
  if (secret === null) return failed('server_not_ready');
  const key = text(body.key, LIMITS.aiKey, 8);
  if (!isProvider(body.provider) || key === null || /\s/.test(key)) return badRequest();
  const sealed = await sealKey(secret, session.accountId, key);
  await env.DB.prepare(
    `INSERT INTO ai_settings (account_id, provider, model, key_cipher, key_iv, key_end, web_search, enabled, updated_at)
     VALUES (?1, ?2, '', ?3, ?4, ?5, 1, 0, ?6)
     ON CONFLICT (account_id) DO UPDATE SET provider = ?2, model = '', key_cipher = ?3, key_iv = ?4, key_end = ?5, enabled = 0, updated_at = ?6`,
  )
    .bind(session.accountId, body.provider, sealed.cipher, sealed.iv, key.slice(-KEY_END), now)
    .run();
  return settingsResponse(env, session.accountId);
}

async function changeSettings(env: Env, session: Session, body: Record<string, unknown>, now: number): Promise<Response> {
  const row = await readRow(env.DB, session.accountId);
  if (row === null) return notFound();
  const keys = Object.keys(body);
  if (keys.length === 0 || keys.some((key) => !['model', 'webSearch', 'enabled'].includes(key))) return badRequest();
  const model = body.model === undefined ? row.model : text(body.model, LIMITS.aiModel);
  if (model === null || /\s/.test(model)) return badRequest();
  if (body.webSearch !== undefined && typeof body.webSearch !== 'boolean') return badRequest();
  if (body.enabled !== undefined && typeof body.enabled !== 'boolean') return badRequest();
  const webSearch = body.webSearch === undefined ? row.webSearch : body.webSearch ? 1 : 0;
  const enabled = body.enabled === undefined ? row.enabled : body.enabled ? 1 : 0;
  if (enabled === 1 && model === '') return badRequest();
  if (enabled === 1 && (await secretKey(env.AI_KEY_SECRET)) === null) return failed('server_not_ready');
  await env.DB.prepare('UPDATE ai_settings SET model = ?2, web_search = ?3, enabled = ?4, updated_at = ?5 WHERE account_id = ?1').bind(session.accountId, model, webSearch, enabled, now).run();
  return settingsResponse(env, session.accountId);
}

async function unlockedKey(env: Env, accountId: number, row: SettingsRow): Promise<string | null> {
  const secret = await secretKey(env.AI_KEY_SECRET);
  return secret === null ? null : openKey(secret, accountId, row.keyCipher, row.keyIv);
}

const fetcherOf = (env: Env): Fetcher => env.FETCH ?? ((url, init) => fetch(url, init));

async function readModels(env: Env, session: Session): Promise<Response> {
  const row = await readRow(env.DB, session.accountId);
  if (row === null) return notFound();
  if ((await secretKey(env.AI_KEY_SECRET)) === null) return failed('server_not_ready');
  const key = await unlockedKey(env, session.accountId, row);
  if (key === null) return failed('key_unreadable');
  const result = await listModels(fetcherOf(env), row.provider, key);
  if (!result.ok) return failed(result.failure === 'model_missing' ? 'provider_failed' : result.failure, result.detail);
  const body: AiModels = { models: result.value };
  return json(body);
}

interface MessageRow {
  id: number;
  role: 'person' | 'assistant';
  text: string;
  sources: string;
  dataUsed: string;
  suggestions: string;
  provider: string;
  model: string;
  createdAt: number;
}

function parsedList<T>(value: string): T[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

interface ChatRow {
  id: number;
  kind: 'chat' | 'scenario';
  desk: AiDesk;
  projectId: number | null;
  title: string;
  scenario: string;
  endedAt: number | null;
}

function storedScenario(value: string): StoredScenario | null {
  if (value === '') return null;
  try {
    return JSON.parse(value) as StoredScenario;
  } catch {
    return null;
  }
}

async function readChatRow(db: D1Database, accountId: number, id: number): Promise<ChatRow | null> {
  return db.prepare('SELECT id, kind, desk, project_id AS projectId, title, scenario, ended_at AS endedAt FROM ai_chats WHERE id = ?1 AND account_id = ?2').bind(id, accountId).first<ChatRow>();
}

async function readChat(db: D1Database, accountId: number, id: number): Promise<AiChat | null> {
  const chat = await readChatRow(db, accountId, id);
  if (chat === null) return null;
  const { results } = await db
    .prepare('SELECT id, role, text, sources, data_used AS dataUsed, suggestions, provider, model, created_at AS createdAt FROM ai_messages WHERE chat_id = ?1 ORDER BY id')
    .bind(id)
    .all<MessageRow>();
  const messages = results.map((row): AiMessage => {
    const kept = readKept(row.suggestions);
    return { ...row, sources: parsedList<AiSource>(row.sources), dataUsed: parsedList<string>(row.dataUsed), suggestions: kept.items.map(shownSuggestion), suggestionsUnread: kept.unread };
  });
  const stored = storedScenario(chat.scenario);
  const scenario: AiScenarioInfo | null = stored === null ? null : { label: stored.label, endedAt: chat.endedAt, sources: stored.sources };
  return { id: chat.id, kind: chat.kind, desk: chat.desk, projectId: chat.projectId, title: chat.title, scenario, messages };
}

async function listChats(db: D1Database, accountId: number): Promise<Response> {
  const { results } = await db.prepare('SELECT id, kind, desk, project_id AS projectId, title, updated_at AS updatedAt FROM ai_chats WHERE account_id = ?1 ORDER BY updated_at DESC, id DESC').bind(accountId).all<AiChats['chats'][number]>();
  const body: AiChats = { chats: results };
  return json(body);
}

function titleOf(question: string): string {
  const flat = question.replace(/\s+/g, ' ').trim();
  return flat.length <= LIMITS.aiChatTitle ? flat : `${flat.slice(0, LIMITS.aiChatTitle - 1).trimEnd()}…`;
}

interface Ready {
  row: SettingsRow;
  key: string;
}

async function readyToAsk(env: Env, accountId: number): Promise<Ready | Response> {
  const row = await readRow(env.DB, accountId);
  if (row === null || row.enabled !== 1 || row.model === '') return failed('ai_off');
  if ((await secretKey(env.AI_KEY_SECRET)) === null) return failed('server_not_ready');
  const key = await unlockedKey(env, accountId, row);
  if (key === null) return failed('key_unreadable');
  return { row, key };
}

async function chatCountReached(db: D1Database, accountId: number): Promise<boolean> {
  const count = await db.prepare('SELECT COUNT(*) AS total FROM ai_chats WHERE account_id = ?1').bind(accountId).first<{ total: number }>();
  return (count?.total ?? 0) >= LIMITS.aiChatsPerAccount;
}

function sentTurns(history: Turn[], question: string): Turn[] {
  const turns: Turn[] = [...history, { role: 'person' as const, text: question }].slice(-LIMITS.aiTurnsSent);
  while (turns.length > 1 && turns[0]!.role !== 'person') turns.shift();
  return turns;
}

async function keep(db: D1Database, id: number, question: string, answer: { text: string; sources: AiSource[] }, dataUsed: string[], row: SettingsRow, now: number, kept: KeptSuggestions | null = null): Promise<void> {
  await db.batch([
    db.prepare("INSERT INTO ai_messages (chat_id, role, text, created_at) VALUES (?1, 'person', ?2, ?3)").bind(id, question, now),
    db
      .prepare("INSERT INTO ai_messages (chat_id, role, text, sources, data_used, provider, model, created_at, suggestions) VALUES (?1, 'assistant', ?2, ?3, ?4, ?5, ?6, ?7, ?8)")
      .bind(id, answer.text, JSON.stringify(answer.sources), JSON.stringify(dataUsed), row.provider, row.model, now, kept === null || (kept.items.length === 0 && kept.unread === 0) ? '' : JSON.stringify(kept)),
    db.prepare('UPDATE ai_chats SET updated_at = ?2 WHERE id = ?1').bind(id, now),
  ]);
}

async function turnsOf(db: D1Database, chatId: number): Promise<Turn[]> {
  const { results } = await db.prepare('SELECT role, text, suggestions FROM ai_messages WHERE chat_id = ?1 ORDER BY id').bind(chatId).all<Pick<MessageRow, 'role' | 'text' | 'suggestions'>>();
  return results.map((row) => ({ role: row.role, text: `${row.text}${suggestedLines(readKept(row.suggestions))}` }));
}

function readPlace(body: Record<string, unknown>): { desk: AiDesk; projectId: number | null } | null {
  if (body.desk === undefined && body.projectId === undefined) return { desk: '', projectId: null };
  if (body.desk === 'mine' && body.projectId === undefined) return { desk: 'mine', projectId: null };
  const id = body.projectId;
  return body.desk === 'project' && typeof id === 'number' && Number.isInteger(id) && id > 0 ? { desk: 'project', projectId: id } : null;
}

async function send(env: Env, session: Session, chatId: number | null, body: Record<string, unknown>, now: number): Promise<Response> {
  const question = text(body.text, LIMITS.aiMessage);
  const allowed = chatId === null ? ['text', 'desk', 'projectId'] : ['text'];
  let place = chatId === null ? readPlace(body) : { desk: '' as AiDesk, projectId: null };
  if (question === null || place === null || Object.keys(body).some((key) => !allowed.includes(key))) return badRequest();
  const db = env.DB;
  const ready = await readyToAsk(env, session.accountId);
  if (ready instanceof Response) return ready;
  const { row, key } = ready;

  let history: Turn[] = [];
  let scenario: StoredScenario | null = null;
  if (chatId !== null) {
    const chatRow = await readChatRow(db, session.accountId, chatId);
    if (chatRow === null) return notFound();
    if (chatRow.kind === 'scenario') {
      if (chatRow.endedAt !== null) return failed('scenario_ended');
      scenario = storedScenario(chatRow.scenario);
      if (scenario === null) return failed('scenario_ended');
    }
    place = { desk: chatRow.desk, projectId: chatRow.projectId };
    history = await turnsOf(db, chatId);
    if (history.length + 2 > LIMITS.aiMessagesPerChat) return limitReached();
  } else if (await chatCountReached(db, session.accountId)) return limitReached();

  const turns = sentTurns(history, question);
  const fetcher = fetcherOf(env);
  if (scenario !== null) {
    const answer = await ask(fetcher, row.provider, key, row.model, { system: scenarioInstructions(scenario, now, session.displayName), turns, webSearch: false, maxOutput: ANSWER_OUTPUT });
    if (!answer.ok) return failed(answer.failure, answer.detail);
    await keep(db, chatId!, question, answer.value, scenarioDataUsed(scenario), row, now);
    return json(await readChat(db, session.accountId, chatId!));
  }
  const focus = await readFocus(db, session.accountId, place.desk, place.projectId);
  if (focus === null && place.desk === 'project') return failed('project_gone');
  const choice = await ask(fetcher, row.provider, key, row.model, { system: choiceInstructions(now, focus?.line), turns, webSearch: false, maxOutput: CHOICE_OUTPUT });
  if (!choice.ok) return failed(choice.failure, choice.detail);
  const lastPerson = history.filter((turn) => turn.role === 'person').at(-1)?.text ?? '';
  const wanted = [...new Set([...DATASETS.filter((dataset) => focus?.datasets.includes(dataset.name)), ...chosenDatasets(choice.value.text)])];
  const pack = await readDataPack({ db, session, now, words: searchWords(question, lastPerson), version: env.VERSION?.id }, wanted, DATA_BUDGET, focus);
  const projects = await projectNames(db, session.accountId);
  const workspace = [...(focus === null ? [] : [focus.line]), ...suggestionInstructions(projects)];
  const answer = await ask(fetcher, row.provider, key, row.model, {
    system: answerInstructions(now, session.displayName, pack, row.webSearch === 1, workspace),
    turns,
    webSearch: row.webSearch === 1,
    maxOutput: ANSWER_OUTPUT,
  });
  if (!answer.ok) return failed(answer.failure, answer.detail);
  const split = splitAnswer(answer.value.text);
  const kept = split.found ? await keepSuggestions(db, session.accountId, split.raw, projects) : null;
  const words = split.text === '' ? 'Here is what I suggest.' : split.text;

  let id = chatId;
  if (id === null) {
    const created = await db
      .prepare('INSERT INTO ai_chats (account_id, title, desk, project_id, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5) RETURNING id')
      .bind(session.accountId, titleOf(question), place.desk, place.projectId, now)
      .first<{ id: number }>();
    id = created!.id;
  }
  await keep(db, id, question, { text: words, sources: answer.value.sources }, pack.used, row, now, kept);
  return json(await readChat(db, session.accountId, id), chatId === null ? 201 : 200);
}

async function decide(db: D1Database, session: Session, messageId: number, body: Record<string, unknown>, now: number): Promise<Response> {
  const { index, add } = body;
  const view = readView(body.view);
  if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || typeof add !== 'boolean' || view === null) return badRequest();
  const row = await db
    .prepare('SELECT ai_messages.chat_id AS chatId, ai_messages.suggestions AS suggestions FROM ai_messages JOIN ai_chats ON ai_chats.id = ai_messages.chat_id WHERE ai_messages.id = ?1 AND ai_chats.account_id = ?2')
    .bind(messageId, session.accountId)
    .first<{ chatId: number; suggestions: string }>();
  const item = row === null ? undefined : readKept(row.suggestions).items[index];
  if (row === null || item === undefined) return notFound();
  if (item.state === 'added') return failed('already_added');
  const mark = async (state: 'open' | 'added' | 'declined', path = ''): Promise<boolean> => {
    const result = await db
      .prepare("UPDATE ai_messages SET suggestions = json_set(suggestions, ?2, ?3, ?4, ?5) WHERE id = ?1 AND (json_extract(suggestions, ?2) <> 'added' OR ?3 = 'open' OR ?5 <> '')")
      .bind(messageId, `$.items[${index}].state`, state, `$.items[${index}].path`, path)
      .run();
    return result.meta.changes === 1;
  };
  if (!add) {
    await mark('declined');
    return json(await readChat(db, session.accountId, row.chatId));
  }
  if (!(await mark('added'))) return failed('already_added');
  let result = { ok: false, path: '' };
  try {
    result = await addSuggestion(db, session, item, view, now);
  } finally {
    if (!result.ok) await mark('open');
  }
  if (!result.ok) return failed('not_added');
  if (result.path !== '') await mark('added', result.path);
  return json(await readChat(db, session.accountId, row.chatId));
}

async function startScenario(env: Env, session: Session, body: Record<string, unknown>, now: number): Promise<Response> {
  const input = scenarioInput(body);
  if (input === null) return badRequest();
  const db = env.DB;
  const ready = await readyToAsk(env, session.accountId);
  if (ready instanceof Response) return ready;
  const { row, key } = ready;
  if (await chatCountReached(db, session.accountId)) return limitReached();
  const scenario = await readScenario(db, input);
  if (scenario === null) return badRequest();
  const question = scenarioOpening(scenario);
  const answer = await ask(fetcherOf(env), row.provider, key, row.model, { system: scenarioInstructions(scenario, now, session.displayName), turns: [{ role: 'person', text: question }], webSearch: false, maxOutput: ANSWER_OUTPUT });
  if (!answer.ok) return failed(answer.failure, answer.detail);
  const created = await db
    .prepare("INSERT INTO ai_chats (account_id, kind, title, scenario, created_at, updated_at) VALUES (?1, 'scenario', ?2, ?3, ?4, ?4) RETURNING id")
    .bind(session.accountId, titleOf(`Scenario: ${input.title}`), JSON.stringify(scenario), now)
    .first<{ id: number }>();
  await keep(db, created!.id, question, answer.value, scenarioDataUsed(scenario), row, now);
  return json(await readChat(db, session.accountId, created!.id), 201);
}

async function endScenario(db: D1Database, session: Session, id: number, now: number): Promise<Response> {
  const chat = await readChatRow(db, session.accountId, id);
  if (chat === null || chat.kind !== 'scenario') return notFound();
  await db.prepare('UPDATE ai_chats SET ended_at = ?2, updated_at = ?2 WHERE id = ?1 AND ended_at IS NULL').bind(id, now).run();
  return json(await readChat(db, session.accountId, id));
}

async function chatsRoute(request: Request, env: Env, session: Session, now: number, path: string): Promise<Response> {
  const match = CHAT_PATH.exec(path);
  if (match === null) return notFound();
  const id = match[1] === undefined ? null : Number(match[1]);
  const method = request.method;
  if (match[2] !== undefined) return method === 'POST' ? endScenario(env.DB, session, id!, now) : methodNotAllowed('POST');
  if (method === 'GET' || method === 'HEAD') {
    if (id === null) return listChats(env.DB, session.accountId);
    const chat = await readChat(env.DB, session.accountId, id);
    return chat === null ? notFound() : json(chat);
  }
  if (method === 'DELETE' && id !== null) {
    const owned = await env.DB.prepare('SELECT id FROM ai_chats WHERE id = ?1 AND account_id = ?2').bind(id, session.accountId).first();
    if (owned === null) return notFound();
    await env.DB.prepare('DELETE FROM ai_chats WHERE id = ?1 AND account_id = ?2').bind(id, session.accountId).run();
    return removed();
  }
  if (method !== 'POST') return methodNotAllowed(id === null ? 'GET, POST' : 'GET, POST, DELETE');
  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  return body === null ? badRequest() : send(env, session, id, body, now);
}

async function writeBoards(env: Env, session: Session, body: Record<string, unknown>): Promise<Response> {
  const theme = text(body.theme ?? '', LIMITS.crosswordTheme, 0);
  const rules = body.rules === undefined ? OPEN_RULES : rulesOf(body.rules);
  if (theme === null || rules === null || Object.keys(body).some((key) => !['theme', 'rules'].includes(key))) return badRequest();
  const ready = await readyToAsk(env, session.accountId);
  if (ready instanceof Response) return ready;
  const answer = await ask(fetcherOf(env), ready.row.provider, ready.key, ready.row.model, { system: boardInstructions(theme, rules), turns: [{ role: 'person', text: 'Write the boards.' }], webSearch: false, maxOutput: BOARD_OUTPUT });
  if (!answer.ok) return failed(answer.failure, answer.detail);
  return json({ boards: boardsFrom(answer.value.text, rules, WORDS) });
}

export async function aiRoute(request: Request, env: Env, session: Session, now: number, path: string): Promise<Response> {
  const method = request.method;
  if (path.startsWith('/api/ai/chats')) return chatsRoute(request, env, session, now, path);
  const suggestion = SUGGESTION_PATH.exec(path);
  if (suggestion !== null) {
    if (method !== 'POST') return methodNotAllowed('POST');
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    return body === null ? badRequest() : decide(env.DB, session, Number(suggestion[1]), body, now);
  }
  if (path === '/api/ai/crossword') {
    if (method !== 'POST') return methodNotAllowed('POST');
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    return body === null ? badRequest() : writeBoards(env, session, body);
  }
  if (path === '/api/ai/scenarios') {
    if (method !== 'POST') return methodNotAllowed('POST');
    const body = await readJsonObject(request, SCENARIO_BODY_CHARACTERS);
    return body === null ? badRequest() : startScenario(env, session, body, now);
  }
  if (path === '/api/ai') {
    if (method === 'GET' || method === 'HEAD') return settingsResponse(env, session.accountId);
    if (method !== 'PATCH') return methodNotAllowed('GET, PATCH');
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    return body === null ? badRequest() : changeSettings(env, session, body, now);
  }
  if (path === '/api/ai/key') {
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM ai_settings WHERE account_id = ?1').bind(session.accountId).run();
      return settingsResponse(env, session.accountId);
    }
    if (method !== 'POST') return methodNotAllowed('POST, DELETE');
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    return body === null ? badRequest() : saveKey(env, session, body, now);
  }
  if (path === '/api/ai/models') {
    if (method !== 'GET' && method !== 'HEAD') return methodNotAllowed('GET');
    return readModels(env, session);
  }
  return notFound();
}
