import { CANNABIS_TIES, LIMITS, ORGANIZATION_KINDS, type Organization, type OrganizationInput, type OrganizationKind } from '../shared/api';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 8192;
const PATH = /^\/api\/organizations(?:\/([1-9][0-9]{0,9}))?$/;
const TEXT_FIELDS = ['about', 'place', 'phone', 'email', 'source', 'tieText', 'wayIn'] as const;
const COLUMNS = 'id, kind, name, about, place, phone, email, link, source, tie, tie_text AS tieText, way_in AS wayIn, as_of AS asOf, updated_at AS updatedAt, updated_by AS updatedBy';

export async function readOrganizations(db: D1Database, status = 200): Promise<Response> {
  const organizations = await db.prepare(`SELECT ${COLUMNS} FROM organizations WHERE removed_at IS NULL ORDER BY position, id`).all<Organization>();
  return json(organizations.results, status);
}

function readInput(body: Record<string, unknown>): OrganizationInput | null {
  const kind = ORGANIZATION_KINDS.find((candidate) => candidate === body.kind) as OrganizationKind | undefined;
  const tie = body.tie === '' ? '' : CANNABIS_TIES.find((candidate) => candidate === body.tie);
  const name = text(body.name, LIMITS.listText);
  const fields = TEXT_FIELDS.map((field) => text(body[field], LIMITS.listText, 0));
  const link = text(body.link, LIMITS.listText, 0);
  if (kind === undefined || tie === undefined || name === null || fields.includes(null) || link === null) return null;
  if (link !== '' && !/^https:\/\/[^\s]+$/.test(link)) return null;
  const [about, place, phone, email, source, tieText, wayIn] = fields as string[];
  return { kind, name, about: about!, place: place!, phone: phone!, email: email!, link, source: source!, tie, tieText: tieText!, wayIn: wayIn! };
}

function recordChange(db: D1Database, session: Session, now: number, organizationId: number, action: 'add' | 'edit' | 'remove', before: unknown): D1PreparedStatement {
  return db
    .prepare('INSERT INTO organization_changes (changed_at, changed_by, account_id, organization_id, action, before) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(now, session.displayName, session.accountId, organizationId, action, JSON.stringify(before));
}

export async function organizationsRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const method = request.method;
  const id = match[1] === undefined ? null : Number(match[1]);

  if (id === null) {
    if (method === 'GET' || method === 'HEAD') return readOrganizations(db);
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    const input = body === null ? null : readInput(body);
    if (input === null) return badRequest();
    const live = await db.prepare('SELECT COUNT(*) AS total FROM organizations WHERE removed_at IS NULL').first<{ total: number }>();
    if ((live?.total ?? 0) >= LIMITS.organizations) return limitReached();
    const added = await db
      .prepare(
        `INSERT INTO organizations (position, kind, name, about, place, phone, email, link, source, tie, tie_text, way_in, as_of, updated_at, updated_by)
         VALUES ((SELECT COALESCE(MAX(position), 0) + 1 FROM organizations), ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, '', ?12, ?13) RETURNING id`,
      )
      .bind(input.kind, input.name, input.about, input.place, input.phone, input.email, input.link, input.source, input.tie, input.tieText, input.wayIn, now, session.displayName)
      .first<{ id: number }>();
    await recordChange(db, session, now, added!.id, 'add', {}).run();
    return readOrganizations(db, 201);
  }

  if (method !== 'PATCH' && method !== 'DELETE') return json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH, DELETE' });
  const existing = await db.prepare(`SELECT ${COLUMNS} FROM organizations WHERE id = ?1 AND removed_at IS NULL`).bind(id).first<Organization>();
  if (existing === null) return notFound();

  if (method === 'DELETE') {
    await db.batch([
      recordChange(db, session, now, id, 'remove', existing),
      db.prepare('UPDATE organizations SET removed_at = ?2, updated_at = ?2, updated_by = ?3 WHERE id = ?1').bind(id, now, session.displayName),
    ]);
    return readOrganizations(db);
  }

  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  const input = body === null ? null : readInput(body);
  if (input === null) return badRequest();
  await db.batch([
    recordChange(db, session, now, id, 'edit', existing),
    db
      .prepare('UPDATE organizations SET kind = ?2, name = ?3, about = ?4, place = ?5, phone = ?6, email = ?7, link = ?8, source = ?9, tie = ?10, tie_text = ?11, way_in = ?12, updated_at = ?13, updated_by = ?14 WHERE id = ?1')
      .bind(id, input.kind, input.name, input.about, input.place, input.phone, input.email, input.link, input.source, input.tie, input.tieText, input.wayIn, now, session.displayName),
  ]);
  return readOrganizations(db);
}
