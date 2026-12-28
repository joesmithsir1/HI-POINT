import { LIMITS, PICTURE_REF, type Picture } from '../shared/api';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import { forgetThing } from './project-space';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = Math.ceil((LIMITS.pictureBytes * 4) / 3) + 4096;
const PATH = /^\/api\/pictures(?:\/([1-9][0-9]{0,9})(\/image)?)?$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

function decode(value: unknown): Uint8Array | null {
  if (typeof value !== 'string' || value.length === 0 || value.length % 4 !== 0 || !BASE64.test(value)) return null;
  const binary = atob(value);
  if (binary.length > LIMITS.pictureBytes) return null;
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? bytes : null;
}

function side(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= LIMITS.pictureSide ? value : null;
}

async function readPictures(db: D1Database, session: Session, status = 200): Promise<Response> {
  const { results } = await db
    .prepare('SELECT id, title, note, width, height, size, created_at AS createdAt FROM pictures WHERE owner_id = ?1 ORDER BY created_at DESC, id DESC')
    .bind(session.accountId)
    .all<Picture>();
  return json(results, status);
}

async function readImage(db: D1Database, session: Session, id: number): Promise<Response> {
  const row = await db
    .prepare(
      `SELECT data FROM pictures WHERE id = ?1 AND (owner_id = ?2 OR EXISTS (
         SELECT 1 FROM project_panels JOIN project_members ON project_members.project_id = project_panels.project_id
         WHERE project_panels.kind = 'picture' AND project_panels.ref_key = ?3 AND project_members.account_id = ?2)
       OR EXISTS (
         SELECT 1 FROM project_things JOIN project_members ON project_members.project_id = project_things.project_id
         WHERE project_things.kind = 'picture' AND project_things.ref_key = ?3 AND project_members.account_id = ?2)
       OR EXISTS (SELECT 1 FROM idea_cards WHERE idea_cards.picture_id = pictures.id))`,
    )
    .bind(id, session.accountId, PICTURE_REF(id))
    .first<{ data: ArrayBuffer | number[] }>();
  if (row === null) return notFound();
  const bytes = row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : Uint8Array.from(row.data);
  return new Response(bytes, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
}

export async function picturesRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const method = request.method;
  const id = match[1] === undefined ? null : Number(match[1]);
  const reading = method === 'GET' || method === 'HEAD';

  if (match[2] !== undefined) return reading ? readImage(db, session, id!) : json({ error: 'method_not_allowed' }, 405, { Allow: 'GET' });
  if (id === null) {
    if (reading) return readPictures(db, session);
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    if (body === null) return badRequest();
    const title = text(body.title, LIMITS.title);
    const note = text(body.note ?? '', LIMITS.note, 0);
    const width = side(body.width);
    const height = side(body.height);
    const bytes = decode(body.data);
    if (title === null || note === null || width === null || height === null || bytes === null) return badRequest();
    const owned = await db.prepare('SELECT COUNT(*) AS total FROM pictures WHERE owner_id = ?1').bind(session.accountId).first<{ total: number }>();
    if ((owned?.total ?? 0) >= LIMITS.picturesPerAccount) return limitReached();
    await db
      .prepare('INSERT INTO pictures (owner_id, title, note, width, height, size, data, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)')
      .bind(session.accountId, title, note, width, height, bytes.length, bytes, now)
      .run();
    return readPictures(db, session, 201);
  }

  const owned = await db.prepare('SELECT id FROM pictures WHERE id = ?1 AND owner_id = ?2').bind(id, session.accountId).first();
  if (owned === null || reading) return notFound();
  if (method === 'DELETE') {
    await db.batch([
      db.prepare(`DELETE FROM project_panels WHERE kind = 'picture' AND ref_key = ?1`).bind(PICTURE_REF(id)),
      forgetThing(db, 'picture', PICTURE_REF(id), null),
      db.prepare('DELETE FROM pictures WHERE id = ?1').bind(id),
    ]);
    return readPictures(db, session);
  }
  if (method !== 'PATCH') return json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH, DELETE' });
  const body = await readJsonObject(request, 16384);
  if (body === null) return badRequest();
  const title = body.title === undefined ? undefined : text(body.title, LIMITS.title);
  const note = body.note === undefined ? undefined : text(body.note, LIMITS.note, 0);
  if (title === null || note === null || (title === undefined && note === undefined)) return badRequest();
  await db.prepare('UPDATE pictures SET title = COALESCE(?2, title), note = COALESCE(?3, note) WHERE id = ?1').bind(id, title ?? null, note ?? null).run();
  return readPictures(db, session);
}
