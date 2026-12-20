import { LIMITS, type CalendarItem, type JournalEntry, type Pin, type Todo, type Workspace } from '../shared/api';
import { CALENDAR_COLUMNS } from './calendar';
import { json } from './http';
import { badRequest, countRows, limitReached, notFound, text } from './input';
import { JOURNAL_COLUMNS } from './journal';

const PIN_COLUMNS = 'id, item_key AS itemKey, title, detail, path, note, created_at AS createdAt, done_at AS doneAt, copied_from AS copiedFrom';
const TODO_COLUMNS = 'id, text, created_at AS createdAt, done_at AS doneAt, copied_from AS copiedFrom';

export function linkTarget(value: unknown): string | null {
  const path = text(value, LIMITS.path);
  if (path === null) return null;
  if (path.startsWith('/') && !path.startsWith('//')) return path;
  return /^https:\/\/[^\s]+$/.test(path) ? path : null;
}

export async function readWorkspace(db: D1Database, accountId: number): Promise<Response> {
  const [pins, todos, calendar, journal] = await db.batch([
    db.prepare(`SELECT ${PIN_COLUMNS} FROM pins WHERE account_id = ?1 ORDER BY created_at DESC, id DESC`).bind(accountId),
    db.prepare(`SELECT ${TODO_COLUMNS} FROM todos WHERE account_id = ?1 ORDER BY created_at, id`).bind(accountId),
    db.prepare(`SELECT ${CALENDAR_COLUMNS} FROM calendar_items WHERE account_id = ?1 ORDER BY on_date, at_time IS NOT NULL, at_time, id`).bind(accountId),
    db
      .prepare(`SELECT ${JOURNAL_COLUMNS} FROM journal_entries WHERE account_id = ?1 ORDER BY entry_date DESC, id DESC LIMIT ?2`)
      .bind(accountId, LIMITS.journalEntriesShown),
  ]);
  const workspace: Workspace = {
    pins: (pins?.results ?? []) as Pin[],
    todos: (todos?.results ?? []) as Todo[],
    calendar: (calendar?.results ?? []) as CalendarItem[],
    journal: (journal?.results ?? []) as JournalEntry[],
  };
  return json(workspace);
}

export async function savePin(db: D1Database, accountId: number, body: Record<string, unknown>, now: number): Promise<Response> {
  const itemKey = text(body.itemKey, LIMITS.itemKey);
  const title = text(body.title, LIMITS.title);
  const detail = text(body.detail, LIMITS.detail, 0);
  const path = linkTarget(body.path);
  if (itemKey === null || title === null || detail === null || path === null) return badRequest();
  const existing = await db.prepare('SELECT id FROM pins WHERE account_id = ?1 AND item_key = ?2').bind(accountId, itemKey).first();
  if (existing === null && (await countRows(db, 'pins', accountId)) >= LIMITS.pinsPerAccount) return limitReached();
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
  if ((await countRows(db, 'todos', accountId)) >= LIMITS.todosPerAccount) return limitReached();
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
