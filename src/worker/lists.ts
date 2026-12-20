import { LIMITS, type ListKind, type WorkList, type WorkListItem } from '../shared/api';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import type { Session } from './sessions';
import { copyList, findRecipient } from './sharing';

const MAX_BODY_CHARACTERS = 8192;
const PATH = /^\/api\/lists(?:\/([1-9][0-9]{0,9})(?:\/(items|send)(?:\/([1-9][0-9]{0,9}))?)?)?$/;
const KINDS: ListKind[] = ['collaborators', 'events'];
const FIELDS = ['about', 'contact', 'place', 'held', 'attendance', 'audience'] as const;

type Body = Record<string, unknown>;

interface ListRow extends Omit<WorkList, 'items'> {}

interface ItemRow extends WorkListItem {
  listId: number;
}

async function readLists(db: D1Database, session: Session, status = 200): Promise<Response> {
  const [lists, items] = await db.batch([
    db.prepare('SELECT id, kind, title, copied_from AS copiedFrom, created_at AS createdAt, updated_at AS updatedAt FROM lists WHERE owner_id = ?1 ORDER BY kind, created_at, id').bind(session.accountId),
    db
      .prepare(
        `SELECT list_items.id AS id, list_id AS listId, name, about, contact, place, held, attendance, audience, link, note, done_at AS doneAt
         FROM list_items JOIN lists ON lists.id = list_items.list_id WHERE lists.owner_id = ?1 ORDER BY list_items.created_at, list_items.id`,
      )
      .bind(session.accountId),
  ]);
  const all = (lists!.results as unknown as ListRow[]).map(
    (list): WorkList => ({ ...list, items: (items!.results as unknown as ItemRow[]).filter((item) => item.listId === list.id).map(({ listId: _, ...item }) => item) }),
  );
  return json(all, status);
}

function link(value: unknown): string | null {
  const target = text(value, LIMITS.listText, 0);
  return target === null || target === '' || /^https:\/\/[^\s]+$/.test(target) ? target : null;
}

async function addItem(db: D1Database, listId: number, body: Body, now: number): Promise<Response | null> {
  const name = text(body.name, LIMITS.listText);
  const fields = FIELDS.map((field) => text(body[field] ?? '', LIMITS.listText, 0));
  const target = link(body.link ?? '');
  const note = text(body.note ?? '', LIMITS.listNote, 0);
  if (name === null || fields.includes(null) || target === null || note === null) return badRequest();
  const count = await db.prepare('SELECT COUNT(*) AS total FROM list_items WHERE list_id = ?1').bind(listId).first<{ total: number }>();
  if ((count?.total ?? 0) >= LIMITS.itemsPerList) return limitReached();
  await db
    .prepare(
      `INSERT INTO list_items (list_id, name, about, contact, place, held, attendance, audience, link, note, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`,
    )
    .bind(listId, name, ...fields, target, note, now)
    .run();
  return null;
}

async function updateItem(db: D1Database, listId: number, itemId: number, body: Body, now: number): Promise<Response | null> {
  const item = await db
    .prepare('SELECT name, about, contact, place, held, attendance, audience, link, note, done_at AS doneAt FROM list_items WHERE id = ?1 AND list_id = ?2')
    .bind(itemId, listId)
    .first<Omit<WorkListItem, 'id'>>();
  if (item === null) return notFound();
  const name = body.name === undefined ? item.name : text(body.name, LIMITS.listText);
  const fields = FIELDS.map((field) => (body[field] === undefined ? item[field] : text(body[field], LIMITS.listText, 0)));
  const target = body.link === undefined ? item.link : link(body.link);
  const note = body.note === undefined ? item.note : text(body.note, LIMITS.listNote, 0);
  if (name === null || fields.includes(null) || target === null || note === null) return badRequest();
  if (body.done !== undefined && typeof body.done !== 'boolean') return badRequest();
  const doneAt = body.done === undefined ? item.doneAt : body.done ? (item.doneAt ?? now) : null;
  await db
    .prepare(
      `UPDATE list_items SET name = ?3, about = ?4, contact = ?5, place = ?6, held = ?7, attendance = ?8, audience = ?9, link = ?10, note = ?11, done_at = ?12
       WHERE id = ?1 AND list_id = ?2`,
    )
    .bind(itemId, listId, name, ...fields, target, note, doneAt)
    .run();
  return null;
}

export async function listsRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const method = request.method;
  const listId = match[1] === undefined ? null : Number(match[1]);
  const part = match[2] as 'items' | 'send' | undefined;
  const itemId = match[3] === undefined ? null : Number(match[3]);
  const reading = method === 'GET' || method === 'HEAD';

  if (listId === null) {
    if (reading) return readLists(db, session);
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    const kind = KINDS.find((candidate) => candidate === body?.kind);
    const title = text(body?.title, LIMITS.listTitle);
    if (body === null || kind === undefined || title === null) return badRequest();
    const owned = await db.prepare('SELECT COUNT(*) AS total FROM lists WHERE owner_id = ?1').bind(session.accountId).first<{ total: number }>();
    if ((owned?.total ?? 0) >= LIMITS.listsPerAccount) return limitReached();
    await db.prepare('INSERT INTO lists (owner_id, kind, title, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)').bind(session.accountId, kind, title, now).run();
    return readLists(db, session, 201);
  }

  const owned = await db.prepare('SELECT id FROM lists WHERE id = ?1 AND owner_id = ?2').bind(listId, session.accountId).first<{ id: number }>();
  if (owned === null || reading) return notFound();
  if (part === 'send' && itemId !== null) return notFound();
  const allowed = part === undefined ? ['PATCH', 'DELETE'] : itemId === null ? ['POST'] : ['PATCH', 'DELETE'];
  if (!allowed.includes(method)) return json({ error: 'method_not_allowed' }, 405, { Allow: allowed.join(', ') });
  const body = method === 'DELETE' ? null : await readJsonObject(request, MAX_BODY_CHARACTERS);
  if (method !== 'DELETE' && body === null) return badRequest();

  if (part === 'send') {
    const recipient = await findRecipient(db, session.accountId, body!.accountId);
    if (recipient === null) return badRequest();
    return (await copyList(db, listId, recipient, session.displayName, now)) ? json({ to: recipient.name }, 201) : limitReached();
  }
  if (part === undefined && method === 'DELETE') {
    await db.prepare('DELETE FROM lists WHERE id = ?1').bind(listId).run();
    return readLists(db, session);
  }
  let refused: Response | null = null;
  if (part === undefined) {
    const title = text(body!.title, LIMITS.listTitle);
    if (title === null) return badRequest();
    await db.prepare('UPDATE lists SET title = ?2 WHERE id = ?1').bind(listId, title).run();
  } else if (method === 'POST') {
    refused = await addItem(db, listId, body!, now);
  } else if (method === 'PATCH') {
    refused = await updateItem(db, listId, itemId!, body!, now);
  } else {
    const result = await db.prepare('DELETE FROM list_items WHERE id = ?1 AND list_id = ?2').bind(itemId, listId).run();
    refused = result.meta.changes === 1 ? null : notFound();
  }
  if (refused !== null) return refused;
  await db.prepare('UPDATE lists SET updated_at = ?2 WHERE id = ?1').bind(listId, now).run();
  return readLists(db, session, method === 'POST' ? 201 : 200);
}
