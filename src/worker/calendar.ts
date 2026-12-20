import { LIMITS, type CalendarItem } from '../shared/api';
import { isClockTime, isIsoDate } from '../shared/dates';
import { json } from './http';
import { badRequest, countRows, limitReached, notFound, text } from './input';

export const CALENDAR_COLUMNS = 'id, kind, title, on_date AS onDate, at_time AS atTime, note, created_at AS createdAt, done_at AS doneAt, copied_from AS copiedFrom';

function kind(value: unknown): 'event' | 'reminder' | null {
  return value === 'event' || value === 'reminder' ? value : null;
}

function date(value: unknown): string | null {
  return typeof value === 'string' && isIsoDate(value) ? value : null;
}

function time(value: unknown): string | null | undefined {
  if (value === null || value === '') return null;
  return typeof value === 'string' && isClockTime(value) ? value : undefined;
}

export async function addCalendarItem(db: D1Database, accountId: number, body: Record<string, unknown>, now: number): Promise<Response> {
  const itemKind = kind(body.kind);
  const title = text(body.title, LIMITS.title);
  const onDate = date(body.onDate);
  const atTime = time(body.atTime ?? null);
  const note = text(body.note ?? '', LIMITS.calendarNote, 0);
  if (itemKind === null || title === null || onDate === null || atTime === undefined || note === null) return badRequest();
  if ((await countRows(db, 'calendar_items', accountId)) >= LIMITS.calendarItemsPerAccount) return limitReached();
  const item = await db
    .prepare(
      `INSERT INTO calendar_items (account_id, kind, title, on_date, at_time, note, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       RETURNING ${CALENDAR_COLUMNS}`,
    )
    .bind(accountId, itemKind, title, onDate, atTime, note, now)
    .first<CalendarItem>();
  return json(item, 201);
}

export async function updateCalendarItem(db: D1Database, accountId: number, id: number, body: Record<string, unknown>, now: number): Promise<Response> {
  const current = await db
    .prepare(`SELECT ${CALENDAR_COLUMNS} FROM calendar_items WHERE id = ?1 AND account_id = ?2`)
    .bind(id, accountId)
    .first<CalendarItem>();
  if (current === null) return notFound();

  const itemKind = body.kind === undefined ? current.kind : kind(body.kind);
  const title = body.title === undefined ? current.title : text(body.title, LIMITS.title);
  const onDate = body.onDate === undefined ? current.onDate : date(body.onDate);
  const atTime = body.atTime === undefined ? current.atTime : time(body.atTime);
  const note = body.note === undefined ? current.note : text(body.note, LIMITS.calendarNote, 0);
  const done = body.done;
  if (itemKind === null || title === null || onDate === null || atTime === undefined || note === null) return badRequest();
  if (done !== undefined && typeof done !== 'boolean') return badRequest();
  const doneAt = done === undefined ? current.doneAt : done ? (current.doneAt ?? now) : null;

  const item = await db
    .prepare(
      `UPDATE calendar_items SET kind = ?3, title = ?4, on_date = ?5, at_time = ?6, note = ?7, done_at = ?8
       WHERE id = ?1 AND account_id = ?2
       RETURNING ${CALENDAR_COLUMNS}`,
    )
    .bind(id, accountId, itemKind, title, onDate, atTime, note, doneAt)
    .first<CalendarItem>();
  return item === null ? notFound() : json(item);
}
