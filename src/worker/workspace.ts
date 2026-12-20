import { LIMITS, type Pin, type Todo, type Workspace } from '../shared/api';
import { json } from './http';

const PIN_COLUMNS = 'id, item_key AS itemKey, title, detail, path, note, created_at AS createdAt, done_at AS doneAt';
const TODO_COLUMNS = 'id, text, created_at AS createdAt, done_at AS doneAt';

const badRequest = (): Response => json({ error: 'bad_request' }, 400);
const notFound = (): Response => json({ error: 'not_found' }, 404);
const limitReached = (): Response => json({ error: 'limit_reached' }, 409);

function text(value: unknown, max: number, min = 1): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length >= min && trimmed.length <= max ? trimmed : null;
}

function sitePath(value: unknown): string | null {
  const path = text(value, LIMITS.path);
  return path !== null && path.startsWith('/') && !path.startsWith('//') ? path : null;
}

async function count(db: D1Database, table: 'pins' | 'todos', accountId: number): Promise<number> {
  const row = await db.prepare(`SELECT COUNT(*) AS total FROM ${table} WHERE account_id = ?1`).bind(accountId).first<{ total: number }>();
  return row?.total ?? 0;
}

export async function readWorkspace(db: D1Database, accountId: number): Promise<Response> {
  const [pins, todos] = await db.batch([
    db.prepare(`SELECT ${PIN_COLUMNS} FROM pins WHERE account_id = ?1 ORDER BY created_at DESC, id DESC`).bind(accountId),
    db.prepare(`SELECT ${TODO_COLUMNS} FROM todos WHERE account_id = ?1 ORDER BY created_at, id`).bind(accountId),
  ]);
  const workspace: Workspace = { pins: (pins?.results ?? []) as Pin[], todos: (todos?.results ?? []) as Todo[] };
  return json(workspace);
}

export async function savePin(db: D1Database, accountId: number, body: Record<string, unknown>, now: number): Promise<Response> {
  const itemKey = text(body.itemKey, LIMITS.itemKey);
  const title = text(body.title, LIMITS.title);
  const detail = text(body.detail, LIMITS.detail, 0);
  const path = sitePath(body.path);
  if (itemKey === null || title === null || detail === null || path === null) return badRequest();
  const existing = await db.prepare('SELECT id FROM pins WHERE account_id = ?1 AND item_key = ?2').bind(accountId, itemKey).first();
  if (existing === null && (await count(db, 'pins', accountId)) >= LIMITS.pinsPerAccount) return limitReached();
  const pin = await db
    .prepare(
      `INSERT INTO pins (account_id, item_key, title, detail, path, note, created_at) VALUES (?1, ?2, ?3, ?4, ?5, '', ?6)
       ON CONFLICT (account_id, item_key) DO UPDATE SET title = excluded.title, detail = excluded.detail, path = excluded.path
       RETURNING ${PIN_COLUMNS}`,
    )
    .bind(accountId, itemKey, title, detail, path, now)
    .first<Pin>();
  return json(pin, existing === null ? 201 : 200);
}

export async function updatePin(db: D1Database, accountId: number, id: number, body: Record<string, unknown>, now: number): Promise<Response> {
  const note = body.note === undefined ? undefined : text(body.note, LIMITS.note, 0);
  const done = body.done;
  if (note === null || (done !== undefined && typeof done !== 'boolean') || (note === undefined && done === undefined)) return badRequest();
  const pin = await db
    .prepare(
      `UPDATE pins SET
         note = CASE WHEN ?3 = 1 THEN ?4 ELSE note END,
         done_at = CASE WHEN ?5 = 1 THEN ?6 ELSE done_at END
       WHERE id = ?1 AND account_id = ?2
       RETURNING ${PIN_COLUMNS}`,
    )
    .bind(id, accountId, note === undefined ? 0 : 1, note ?? '', done === undefined ? 0 : 1, done === true ? now : null)
    .first<Pin>();
  return pin === null ? notFound() : json(pin);
}

export async function addTodo(db: D1Database, accountId: number, body: Record<string, unknown>, now: number): Promise<Response> {
  const todoText = text(body.text, LIMITS.todoText);
  if (todoText === null) return badRequest();
  if ((await count(db, 'todos', accountId)) >= LIMITS.todosPerAccount) return limitReached();
  const todo = await db
    .prepare(`INSERT INTO todos (account_id, text, created_at) VALUES (?1, ?2, ?3) RETURNING ${TODO_COLUMNS}`)
    .bind(accountId, todoText, now)
    .first<Todo>();
  return json(todo, 201);
}

export async function updateTodo(db: D1Database, accountId: number, id: number, body: Record<string, unknown>, now: number): Promise<Response> {
  const todoText = body.text === undefined ? undefined : text(body.text, LIMITS.todoText);
  const done = body.done;
  if (todoText === null || (done !== undefined && typeof done !== 'boolean') || (todoText === undefined && done === undefined)) return badRequest();
  const todo = await db
    .prepare(
      `UPDATE todos SET
         text = CASE WHEN ?3 = 1 THEN ?4 ELSE text END,
         done_at = CASE WHEN ?5 = 1 THEN ?6 ELSE done_at END
       WHERE id = ?1 AND account_id = ?2
       RETURNING ${TODO_COLUMNS}`,
    )
    .bind(id, accountId, todoText === undefined ? 0 : 1, todoText ?? '', done === undefined ? 0 : 1, done === true ? now : null)
    .first<Todo>();
  return todo === null ? notFound() : json(todo);
}

export async function remove(db: D1Database, table: 'pins' | 'todos', accountId: number, id: number): Promise<Response> {
  const result = await db.prepare(`DELETE FROM ${table} WHERE id = ?1 AND account_id = ?2`).bind(id, accountId).run();
  return result.meta.changes === 1 ? new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } }) : notFound();
}
