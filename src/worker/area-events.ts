import { LIMITS, type AreaEvent, type AreaEventInput } from '../shared/api';
import { isIsoDate } from '../shared/dates';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 8192;
const PATH = /^\/api\/events(?:\/([1-9][0-9]{0,9}))?$/;
const TEXT_FIELDS = ['held', 'place', 'attendance', 'audience', 'about', 'organizer', 'cost', 'source'] as const;
const COLUMNS = `id, name, held, starts_on AS startsOn, ends_on AS endsOn, place, attendance, audience, about, organizer, cost, link, source, cannabis, as_of AS asOf,
  updated_at AS updatedAt, updated_by AS updatedBy`;

interface EventRow extends Omit<AreaEvent, 'cannabis'> {
  cannabis: number;
}

const event = (row: EventRow): AreaEvent => ({ ...row, cannabis: row.cannabis === 1 });

export async function readAreaEvents(db: D1Database, status = 200): Promise<Response> {
  const events = await db.prepare(`SELECT ${COLUMNS} FROM area_events WHERE removed_at IS NULL ORDER BY position, id`).all<EventRow>();
  return json(events.results.map(event), status);
}

function day(value: unknown): string | null {
  return value === '' || (typeof value === 'string' && isIsoDate(value)) ? value : null;
}

function readInput(body: Record<string, unknown>): AreaEventInput | null {
  const name = text(body.name, LIMITS.listText);
  const fields = TEXT_FIELDS.map((field) => text(body[field], LIMITS.listText, 0));
  const link = text(body.link, LIMITS.listText, 0);
  const startsOn = day(body.startsOn);
  const endsOn = day(body.endsOn);
  if (name === null || fields.includes(null) || link === null || startsOn === null || endsOn === null || typeof body.cannabis !== 'boolean') return null;
  if (link !== '' && !/^https:\/\/[^\s]+$/.test(link)) return null;
  if (endsOn !== '' && (startsOn === '' || endsOn < startsOn)) return null;
  const [held, place, attendance, audience, about, organizer, cost, source] = fields as string[];
  return { name, held: held!, startsOn, endsOn, place: place!, attendance: attendance!, audience: audience!, about: about!, organizer: organizer!, cost: cost!, link, source: source!, cannabis: body.cannabis };
}

function recordChange(db: D1Database, session: Session, now: number, eventId: number, action: 'add' | 'edit' | 'remove', before: unknown): D1PreparedStatement {
  return db
    .prepare('INSERT INTO area_event_changes (changed_at, changed_by, account_id, event_id, action, before) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(now, session.displayName, session.accountId, eventId, action, JSON.stringify(before));
}

export async function areaEventsRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const method = request.method;
  const id = match[1] === undefined ? null : Number(match[1]);

  if (id === null) {
    if (method === 'GET' || method === 'HEAD') return readAreaEvents(db);
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    const input = body === null ? null : readInput(body);
    if (input === null) return badRequest();
    const live = await db.prepare('SELECT COUNT(*) AS total FROM area_events WHERE removed_at IS NULL').first<{ total: number }>();
    if ((live?.total ?? 0) >= LIMITS.areaEvents) return limitReached();
    const added = await db
      .prepare(
        `INSERT INTO area_events (position, name, held, starts_on, ends_on, place, attendance, audience, about, organizer, cost, link, source, cannabis, as_of, updated_at, updated_by)
         VALUES ((SELECT COALESCE(MAX(position), 0) + 1 FROM area_events), ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, '', ?14, ?15) RETURNING id`,
      )
      .bind(input.name, input.held, input.startsOn, input.endsOn, input.place, input.attendance, input.audience, input.about, input.organizer, input.cost, input.link, input.source, input.cannabis ? 1 : 0, now, session.displayName)
      .first<{ id: number }>();
    await recordChange(db, session, now, added!.id, 'add', {}).run();
    return readAreaEvents(db, 201);
  }

  if (method !== 'PATCH' && method !== 'DELETE') return json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH, DELETE' });
  const existing = await db.prepare(`SELECT ${COLUMNS} FROM area_events WHERE id = ?1 AND removed_at IS NULL`).bind(id).first<EventRow>();
  if (existing === null) return notFound();

  if (method === 'DELETE') {
    await db.batch([
      recordChange(db, session, now, id, 'remove', event(existing)),
      db.prepare('UPDATE area_events SET removed_at = ?2, updated_at = ?2, updated_by = ?3 WHERE id = ?1').bind(id, now, session.displayName),
    ]);
    return readAreaEvents(db);
  }

  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  const input = body === null ? null : readInput(body);
  if (input === null) return badRequest();
  await db.batch([
    recordChange(db, session, now, id, 'edit', event(existing)),
    db
      .prepare(
        `UPDATE area_events SET name = ?2, held = ?3, starts_on = ?4, ends_on = ?5, place = ?6, attendance = ?7, audience = ?8, about = ?9, organizer = ?10, cost = ?11,
           link = ?12, source = ?13, cannabis = ?14, updated_at = ?15, updated_by = ?16 WHERE id = ?1`,
      )
      .bind(id, input.name, input.held, input.startsOn, input.endsOn, input.place, input.attendance, input.audience, input.about, input.organizer, input.cost, input.link, input.source, input.cannabis ? 1 : 0, now, session.displayName),
  ]);
  return readAreaEvents(db);
}
