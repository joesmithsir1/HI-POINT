import { DESK, DESK_KINDS, LIMITS, type Desk, type DeskKind, type DeskPiece, type DeskPlace } from '../shared/api';
import { DEFAULT_VIEW, freeSpot, type DeskView } from '../shared/board';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 32768;
const PATH = /^\/api\/desk(?:\/(arrange|[1-9][0-9]{0,9}))?$/;

export const PIECE_SIZES: Record<DeskKind, [number, number]> = {
  note: [300, 220],
  pin: [320, 200],
  contact: [300, 200],
  idea: [320, 240],
  picture: [320, 260],
  list: [320, 280],
  scenario: [320, 220],
  promotion: [300, 200],
  project: [340, 240],
  todos: [320, 320],
  schedule: [340, 300],
};

const OWNED: Partial<Record<DeskKind, string>> = {
  pin: 'SELECT id FROM pins WHERE id = ?1 AND account_id = ?2',
  contact: 'SELECT id FROM contacts WHERE id = ?1 AND owner_id = ?2',
  idea: 'SELECT id FROM idea_cards WHERE id = ?1 AND ?2 > 0',
  picture: 'SELECT id FROM pictures WHERE id = ?1 AND owner_id = ?2',
  list: 'SELECT id FROM lists WHERE id = ?1 AND owner_id = ?2',
  scenario: 'SELECT id FROM scenarios WHERE id = ?1 AND owner_id = ?2',
  promotion: 'SELECT id FROM house_promotions WHERE id = ?1 AND removed_at IS NULL AND ?2 > 0',
  project: 'SELECT project_id AS id FROM project_members WHERE project_id = ?1 AND account_id = ?2',
};

export function wholeIn(value: unknown, low: number, high: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high ? value : null;
}

export function readPlace(body: Record<string, unknown>): DeskPlace | null {
  const w = wholeIn(body.w, DESK.minWidth, DESK.maxWidth);
  const h = wholeIn(body.h, DESK.minHeight, DESK.maxHeight);
  const x = wholeIn(body.x, 0, DESK.width);
  const y = wholeIn(body.y, 0, DESK.height);
  const z = wholeIn(body.z, 0, 1_000_000);
  if (w === null || h === null || x === null || y === null || z === null || x + w > DESK.width || y + h > DESK.height) return null;
  return { x, y, w, h, z };
}

export function readView(value: unknown): DeskView | null | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null) return null;
  const view = value as Record<string, unknown>;
  const x = wholeIn(view.x, 0, DESK.width);
  const y = wholeIn(view.y, 0, DESK.height);
  const w = wholeIn(view.w, 1, DESK.width);
  return x === null || y === null || w === null ? null : { x, y, w };
}

export async function readDesk(db: D1Database, accountId: number): Promise<Desk> {
  const { results } = await db
    .prepare('SELECT id, kind, ref_key AS refKey, title, body, x, y, w, h, z FROM desk_pieces WHERE owner_id = ?1 ORDER BY z, id')
    .bind(accountId)
    .all<DeskPiece>();
  return { pieces: results };
}

async function addPiece(db: D1Database, session: Session, body: Record<string, unknown>, now: number): Promise<Response> {
  const kind = DESK_KINDS.find((entry) => entry === body.kind);
  const refKey = text(body.refKey ?? '', 20, 0);
  const title = text(body.title ?? '', LIMITS.panelTitle, 0);
  const content = text(body.body ?? '', LIMITS.panelBody, 0);
  if (kind === undefined || refKey === null || title === null || content === null) return badRequest();
  const query = OWNED[kind];
  if ((query !== undefined) !== /^[1-9][0-9]{0,9}$/.test(refKey) || (query === undefined && refKey !== '')) return badRequest();
  if (query !== undefined && (await db.prepare(query).bind(Number(refKey), session.accountId).first()) === null) return notFound();
  const view = readView(body.view);
  if (view === null) return badRequest();
  const { results: taken } = await db.prepare('SELECT x, y, w, h, z FROM desk_pieces WHERE owner_id = ?1').bind(session.accountId).all<DeskPlace>();
  if (taken.length >= LIMITS.deskPieces) return limitReached();
  if (kind !== 'note') {
    const placed = await db.prepare('SELECT id FROM desk_pieces WHERE owner_id = ?1 AND kind = ?2 AND ref_key = ?3').bind(session.accountId, kind, refKey).first();
    if (placed !== null) return json(await readDesk(db, session.accountId));
  }
  const [w, h] = PIECE_SIZES[kind];
  const spot = freeSpot(taken, w, h, view ?? DEFAULT_VIEW);
  const top = taken.reduce((edge, piece) => Math.max(edge, piece.z), 0);
  await db
    .prepare('INSERT INTO desk_pieces (owner_id, kind, ref_key, title, body, x, y, w, h, z, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)')
    .bind(session.accountId, kind, refKey, title, content, spot.x, spot.y, w, h, top + 1, now)
    .run();
  return json(await readDesk(db, session.accountId), 201);
}

export async function arrange(db: D1Database, table: 'desk_pieces' | 'project_panels', column: 'owner_id' | 'project_id', key: number, body: Record<string, unknown>): Promise<Response | null> {
  const entries = body.pieces;
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > LIMITS.deskPieces) return badRequest();
  const { results } = await db.prepare(`SELECT id FROM ${table} WHERE ${column} = ?1`).bind(key).all<{ id: number }>();
  const owned = new Set(results.map((row) => row.id));
  const seen = new Set<number>();
  const updates: D1PreparedStatement[] = [];
  for (const entry of entries) {
    if (typeof entry !== 'object' || entry === null) return badRequest();
    const id = wholeIn((entry as Record<string, unknown>).id, 1, Number.MAX_SAFE_INTEGER);
    const place = readPlace(entry as Record<string, unknown>);
    if (id === null || place === null || seen.has(id)) return badRequest();
    if (!owned.has(id)) return notFound();
    seen.add(id);
    updates.push(db.prepare(`UPDATE ${table} SET x = ?2, y = ?3, w = ?4, h = ?5, z = ?6 WHERE id = ?1`).bind(id, place.x, place.y, place.w, place.h, place.z));
  }
  await db.batch(updates);
  return null;
}

export async function deskRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const method = request.method;
  const target = match[1];
  if (target === undefined) {
    if (method === 'GET' || method === 'HEAD') return json(await readDesk(db, session.accountId));
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    return body === null ? badRequest() : addPiece(db, session, body, now);
  }
  if (target === 'arrange') {
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    if (body === null) return badRequest();
    return (await arrange(db, 'desk_pieces', 'owner_id', session.accountId, body)) ?? json(await readDesk(db, session.accountId));
  }
  const id = Number(target);
  const piece = await db.prepare('SELECT kind FROM desk_pieces WHERE id = ?1 AND owner_id = ?2').bind(id, session.accountId).first<{ kind: DeskKind }>();
  if (piece === null) return notFound();
  if (method === 'DELETE') {
    await db.prepare('DELETE FROM desk_pieces WHERE id = ?1').bind(id).run();
    return json(await readDesk(db, session.accountId));
  }
  if (method !== 'PATCH') return json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH, DELETE' });
  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  if (body === null || piece.kind !== 'note' || Object.keys(body).length === 0 || Object.keys(body).some((key) => key !== 'title' && key !== 'body')) return badRequest();
  const title = body.title === undefined ? undefined : text(body.title, LIMITS.panelTitle, 0);
  const content = body.body === undefined ? undefined : text(body.body, LIMITS.panelBody, 0);
  if (title === null || content === null) return badRequest();
  await db.prepare('UPDATE desk_pieces SET title = COALESCE(?2, title), body = COALESCE(?3, body) WHERE id = ?1').bind(id, title ?? null, content ?? null).run();
  return json(await readDesk(db, session.accountId));
}
