import { LIMITS, SCENARIO_LISTS, type SavedScenario, type ScenarioItem, type ScenarioList } from '../shared/api';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 16384;
const PATH = /^\/api\/scenarios(?:\/([1-9][0-9]{0,9})(?:\/items(?:\/([1-9][0-9]{0,9}))?)?)?$/;
const SLUG = /^[a-z0-9-]*$/;

type Body = Record<string, unknown>;

interface ScenarioRow extends Omit<SavedScenario, 'factors' | 'items'> {
  factors: string;
}

interface ItemRow extends ScenarioItem {
  scenarioId: number;
}

async function readScenarios(db: D1Database, session: Session, status = 200): Promise<Response> {
  const [scenarios, items] = await db.batch([
    db
      .prepare(
        `SELECT id, title, category, situation, factors, notes, created_at AS createdAt, updated_at AS updatedAt
         FROM scenarios WHERE owner_id = ?1 ORDER BY updated_at DESC, id DESC`,
      )
      .bind(session.accountId),
    db
      .prepare(
        `SELECT scenario_items.scenario_id AS scenarioId, scenario_items.id AS id, list, text, done_at AS doneAt, scenario_items.created_at AS createdAt
         FROM scenario_items JOIN scenarios ON scenarios.id = scenario_items.scenario_id
         WHERE scenarios.owner_id = ?1 ORDER BY scenario_items.created_at, scenario_items.id`,
      )
      .bind(session.accountId),
  ]);
  const all = (scenarios!.results as unknown as ScenarioRow[]).map(
    (scenario): SavedScenario => ({
      ...scenario,
      factors: scenario.factors === '' ? [] : scenario.factors.split(','),
      items: (items!.results as unknown as ItemRow[]).filter((item) => item.scenarioId === scenario.id).map(({ scenarioId: _, ...item }) => item),
    }),
  );
  return json(all, status);
}

function slug(value: unknown): string | null {
  return typeof value === 'string' && value.length <= LIMITS.scenarioSlug && SLUG.test(value) ? value : null;
}

async function factorsOf(db: D1Database, value: unknown): Promise<string | null> {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) return null;
  const chosen = [...new Set(value as string[])];
  if (chosen.length !== value.length) return null;
  const { results } = await db.prepare('SELECT slug FROM scenario_factors').all<{ slug: string }>();
  const known = new Set(results.map((row) => row.slug));
  return chosen.every((factor) => known.has(factor)) ? chosen.join(',') : null;
}

interface Fields {
  title?: string;
  category?: string;
  situation?: string;
  factors?: string;
  notes?: string;
}

async function readFields(db: D1Database, body: Body, whole: boolean): Promise<Fields | null> {
  const fields: Fields = {};
  const take = <T>(key: string, read: (value: unknown) => T | null): T | null | undefined => (body[key] === undefined && !whole ? undefined : read(body[key] ?? (key === 'title' ? undefined : '')));
  const title = take('title', (value) => text(value, LIMITS.title));
  const category = take('category', slug);
  const situation = take('situation', slug);
  const notes = take('notes', (value) => text(value, LIMITS.note, 0));
  const factors = body.factors === undefined && !whole ? undefined : await factorsOf(db, body.factors ?? []);
  if ([title, category, situation, notes, factors].includes(null)) return null;
  if (title !== undefined) fields.title = title!;
  if (category !== undefined) fields.category = category!;
  if (situation !== undefined) fields.situation = situation!;
  if (notes !== undefined) fields.notes = notes!;
  if (factors !== undefined) fields.factors = factors!;
  return fields;
}

function listOf(value: unknown): ScenarioList | null {
  return typeof value === 'string' && (SCENARIO_LISTS as readonly string[]).includes(value) ? (value as ScenarioList) : null;
}

export async function scenariosRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const id = match[1] === undefined ? null : Number(match[1]);
  const items = path.includes('/items');
  const itemId = match[2] === undefined ? null : Number(match[2]);
  const method = request.method;

  if (id === null) {
    if (method === 'GET' || method === 'HEAD') return readScenarios(db, session);
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    if (body === null) return badRequest();
    const fields = await readFields(db, body, true);
    if (fields === null) return badRequest();
    const owned = await db.prepare('SELECT COUNT(*) AS total FROM scenarios WHERE owner_id = ?1').bind(session.accountId).first<{ total: number }>();
    if ((owned?.total ?? 0) >= LIMITS.scenariosPerAccount) return limitReached();
    await db
      .prepare('INSERT INTO scenarios (owner_id, title, category, situation, factors, notes, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)')
      .bind(session.accountId, fields.title, fields.category, fields.situation, fields.factors, fields.notes, now)
      .run();
    return readScenarios(db, session, 201);
  }

  const owned = await db.prepare('SELECT id FROM scenarios WHERE id = ?1 AND owner_id = ?2').bind(id, session.accountId).first();
  if (owned === null) return notFound();
  const allowed = !items ? ['PATCH', 'DELETE'] : itemId === null ? ['POST'] : ['PATCH', 'DELETE'];
  if (!allowed.includes(method)) return json({ error: 'method_not_allowed' }, 405, { Allow: allowed.join(', ') });

  if (method === 'DELETE' && !items) {
    await db.prepare('DELETE FROM scenarios WHERE id = ?1').bind(id).run();
    return readScenarios(db, session);
  }
  if (method === 'DELETE') {
    const result = await db.prepare('DELETE FROM scenario_items WHERE id = ?1 AND scenario_id = ?2').bind(itemId, id).run();
    if (result.meta.changes !== 1) return notFound();
  } else {
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    if (body === null) return badRequest();
    if (!items) {
      const fields = await readFields(db, body, false);
      const entries = Object.entries(fields ?? {});
      if (fields === null || entries.length === 0) return badRequest();
      await db
        .prepare(`UPDATE scenarios SET ${entries.map(([column], index) => `${column} = ?${index + 2}`).join(', ')} WHERE id = ?1`)
        .bind(id, ...entries.map(([, value]) => value))
        .run();
    } else if (itemId === null) {
      const list = listOf(body.list);
      const entry = text(body.text, LIMITS.scenarioText);
      if (list === null || entry === null) return badRequest();
      const count = await db.prepare('SELECT COUNT(*) AS total FROM scenario_items WHERE scenario_id = ?1').bind(id).first<{ total: number }>();
      if ((count?.total ?? 0) >= LIMITS.scenarioItems) return limitReached();
      await db.prepare('INSERT INTO scenario_items (scenario_id, list, text, created_at) VALUES (?1, ?2, ?3, ?4)').bind(id, list, entry, now).run();
    } else {
      const entry = body.text === undefined ? undefined : text(body.text, LIMITS.scenarioText);
      const done = body.done;
      if (entry === null || (done !== undefined && typeof done !== 'boolean') || (entry === undefined && done === undefined)) return badRequest();
      const result = await db
        .prepare('UPDATE scenario_items SET text = COALESCE(?3, text), done_at = CASE WHEN ?4 IS NULL THEN done_at WHEN ?4 = 1 THEN ?5 ELSE NULL END WHERE id = ?1 AND scenario_id = ?2')
        .bind(itemId, id, entry ?? null, done === undefined ? null : done ? 1 : 0, now)
        .run();
      if (result.meta.changes !== 1) return notFound();
    }
  }
  await db.prepare('UPDATE scenarios SET updated_at = ?2 WHERE id = ?1').bind(id, now).run();
  return readScenarios(db, session);
}
