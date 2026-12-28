import { LIMITS, PICTURE_REF, pictureIdOf, type ProjectShape, type SpotKind, type ThingKind } from '../shared/api';
import { MIDDLE, spotForPart, startingSpots } from '../shared/project-space';
import { json } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import type { Session } from './sessions';

type Body = Record<string, unknown>;

const THING_KINDS: ThingKind[] = ['material', 'picture', 'words'];

export const SPOTS = 'SELECT spot, kind, name FROM project_spots WHERE project_id = ?1 ORDER BY position, spot';
export const THINGS = `SELECT id, spot, kind, ref_key AS refKey, title, detail FROM project_things AS thing WHERE project_id = ?1
   AND (kind <> 'material' OR EXISTS (SELECT 1 FROM project_materials WHERE project_id = ?1 AND item_key = thing.ref_key)) ORDER BY id`;

export const laySpots = (db: D1Database, projectId: number, shape?: ProjectShape): D1PreparedStatement =>
  db
    .prepare(
      `INSERT INTO project_spots (project_id, spot, kind, name, position)
       SELECT ?1, part.key + 1, part.value ->> 'kind', part.value ->> 'name', part.key + 1 FROM json_each(?2) AS part`,
    )
    .bind(projectId, JSON.stringify(startingSpots(shape)));

export function followParts(db: D1Database, projectId: number, added: string[], gone: string[]): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `INSERT INTO project_spots (project_id, spot, kind, name, position)
         SELECT ?1, held.spot + part.key + 1, part.value ->> 'kind', part.value ->> 'name', held.position + part.key + 1
         FROM json_each(?2) AS part, (SELECT COALESCE(MAX(spot), 0) AS spot, COALESCE(MAX(position), 0) AS position FROM project_spots WHERE project_id = ?1) AS held
         WHERE NOT EXISTS (SELECT 1 FROM project_spots WHERE project_id = ?1 AND (name = part.value ->> 'name' OR (kind <> 'other' AND kind = part.value ->> 'kind')))`,
      )
      .bind(projectId, JSON.stringify([...new Set(added.map(spotForPart))])),
    db
      .prepare(
        `DELETE FROM project_spots WHERE project_id = ?1 AND kind = 'other' AND name IN (SELECT value FROM json_each(?2))
         AND NOT EXISTS (SELECT 1 FROM project_things WHERE project_id = ?1 AND project_things.spot = project_spots.spot)`,
      )
      .bind(projectId, JSON.stringify(gone)),
  ];
}

export const forgetThing = (db: D1Database, kind: ThingKind, refKey: string, projectId: number | null): D1PreparedStatement =>
  db.prepare('DELETE FROM project_things WHERE kind = ?1 AND ref_key = ?2 AND (?3 IS NULL OR project_id = ?3)').bind(kind, refKey, projectId);

async function count(db: D1Database, sql: string, projectId: number): Promise<number> {
  return (await db.prepare(sql).bind(projectId).first<{ total: number }>())?.total ?? 0;
}

async function changeSpots(db: D1Database, projectId: number, method: string, spot: number | null, body: Body): Promise<Response | null> {
  if (spot === null) {
    const name = text(body.name, LIMITS.shapeLabel);
    if (name === null) return badRequest();
    if ((await count(db, 'SELECT COUNT(*) AS total FROM project_spots WHERE project_id = ?1', projectId)) >= LIMITS.spotsPerProject) return limitReached();
    const { kind } = startingSpots().find((base) => base.name === name) ?? { kind: 'other' as SpotKind };
    await db
      .prepare(
        `INSERT INTO project_spots (project_id, spot, kind, name, position)
         SELECT ?1, COALESCE(MAX(spot), 0) + 1, CASE WHEN EXISTS (SELECT 1 FROM project_spots WHERE project_id = ?1 AND kind = ?3) THEN 'other' ELSE ?3 END, ?2, COALESCE(MAX(position), 0) + 1
         FROM (SELECT spot, position FROM project_spots WHERE project_id = ?1 UNION ALL SELECT spot, 0 FROM project_things WHERE project_id = ?1)`,
      )
      .bind(projectId, name, kind)
      .run();
    return null;
  }
  if ((await db.prepare('SELECT spot FROM project_spots WHERE project_id = ?1 AND spot = ?2').bind(projectId, spot).first()) === null) return notFound();
  if (method === 'DELETE') {
    await db.batch([
      db.prepare('UPDATE project_things SET spot = NULL WHERE project_id = ?1 AND spot = ?2').bind(projectId, spot),
      db.prepare('DELETE FROM project_spots WHERE project_id = ?1 AND spot = ?2').bind(projectId, spot),
    ]);
    return null;
  }
  const name = text(body.name, LIMITS.shapeLabel);
  if (name === null) return badRequest();
  await db.prepare('UPDATE project_spots SET name = ?3 WHERE project_id = ?1 AND spot = ?2').bind(projectId, spot, name).run();
  return null;
}

async function readSpot(db: D1Database, projectId: number, kind: ThingKind, value: unknown): Promise<number | null | false> {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) return false;
  if (value === MIDDLE) return kind === 'picture' ? MIDDLE : false;
  return (await db.prepare('SELECT spot FROM project_spots WHERE project_id = ?1 AND spot = ?2').bind(projectId, value).first()) === null ? false : value;
}

const clearMiddle = (db: D1Database, projectId: number, spot: number | null): D1PreparedStatement[] =>
  spot === MIDDLE ? [db.prepare('UPDATE project_things SET spot = NULL WHERE project_id = ?1 AND spot = ?2').bind(projectId, MIDDLE)] : [];

async function changeThings(db: D1Database, session: Session, projectId: number, method: string, id: number | null, body: Body, now: number): Promise<Response | null> {
  if (id !== null) {
    const thing = await db.prepare('SELECT kind FROM project_things WHERE id = ?1 AND project_id = ?2').bind(id, projectId).first<{ kind: ThingKind }>();
    if (thing === null) return notFound();
    if (method === 'DELETE') {
      await db.prepare('DELETE FROM project_things WHERE id = ?1').bind(id).run();
      return null;
    }
    const spot = body.spot === undefined ? false : await readSpot(db, projectId, thing.kind, body.spot);
    if (spot === false) return badRequest();
    await db.batch([...clearMiddle(db, projectId, spot), db.prepare('UPDATE project_things SET spot = ?2 WHERE id = ?1').bind(id, spot)]);
    return null;
  }
  const kind = THING_KINDS.find((known) => known === body.kind);
  const refKey = text(body.refKey ?? '', LIMITS.itemKey, 0);
  const title = text(body.title, LIMITS.title);
  const detail = text(body.detail ?? '', LIMITS.detail, 0);
  if (kind === undefined || refKey === null || title === null || detail === null || (kind === 'words') !== (refKey === '')) return badRequest();
  const spot = await readSpot(db, projectId, kind, body.spot);
  if (spot === false) return badRequest();
  if (kind !== 'words') {
    const pictureId = pictureIdOf(refKey);
    if (kind === 'picture' && pictureId === null) return badRequest();
    const held =
      kind === 'material'
        ? await db.prepare('SELECT id FROM project_materials WHERE project_id = ?1 AND item_key = ?2').bind(projectId, refKey).first()
        : await db
            .prepare(`SELECT id FROM pictures WHERE id = ?1 AND (owner_id = ?2 OR EXISTS (SELECT 1 FROM project_things WHERE project_id = ?3 AND kind = 'picture' AND ref_key = ?4))`)
            .bind(pictureId, session.accountId, projectId, PICTURE_REF(pictureId!))
            .first();
    if (held === null) return notFound();
  }
  if ((await count(db, 'SELECT COUNT(*) AS total FROM project_things WHERE project_id = ?1', projectId)) >= LIMITS.thingsPerProject) return limitReached();
  await db.batch([
    ...clearMiddle(db, projectId, spot),
    db
      .prepare(
        `INSERT INTO project_things (project_id, spot, kind, ref_key, title, detail, added_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT (project_id, kind, ref_key) WHERE ref_key <> '' DO UPDATE SET spot = COALESCE(excluded.spot, spot), title = excluded.title, detail = excluded.detail`,
      )
      .bind(projectId, spot, kind, refKey, title, detail, session.displayName, now),
  ]);
  return null;
}

export async function changeSpace(db: D1Database, session: Session, projectId: number, part: 'spots' | 'things', method: string, id: number | null, body: Body, now: number): Promise<Response | null> {
  if (id !== null && method === 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH, DELETE' });
  return part === 'spots' ? changeSpots(db, projectId, method, id, body) : changeThings(db, session, projectId, method, id, body, now);
}

