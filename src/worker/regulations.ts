import { RULE_PARTS, type RegulationArea, type RegulationRow, type Regulations, type RegulationTerm, type RegulationTopic, type RuleSource, type RuleSummary, type ScenarioFactor } from '../shared/api';
import { json, jsonText, readJsonObject } from './http';
import { badRequest, notFound } from './input';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 1024;
const ROW_PATH = /^\/api\/regulations\/rows\/([1-9][0-9]{0,9})$/;

interface OverviewRow {
  overview: string;
  citing: string;
  asOf: string;
}

interface AreaRow extends Omit<RegulationArea, 'topics'> {
  id: number;
}

interface TopicRow extends Omit<RegulationTopic, 'notes' | 'columns' | 'checkable' | 'rows'> {
  id: number;
  areaId: number;
  notes: string;
  columns: string;
  checkable: number;
}

interface RuleRow extends Omit<RegulationRow, 'cells' | 'factors'> {
  topicId: number;
  cells: string;
}

async function readAll(db: D1Database): Promise<Regulations | null> {
  const [overview, areas, topics, rows, terms, rules, source, factors, filings] = await db.batch([
    db.prepare('SELECT overview, citing, as_of AS asOf FROM regulation_overview WHERE id = 1'),
    db.prepare('SELECT id, slug, title, point, basis FROM regulation_areas ORDER BY position'),
    db.prepare('SELECT id, area_id AS areaId, slug, title, point, basis, notes, columns, checkable FROM regulation_topics ORDER BY area_id, position'),
    db.prepare('SELECT id, topic_id AS topicId, cells, done_at AS doneAt, done_by AS doneBy, filed_by AS filedBy, filed_at AS filedAt FROM regulation_rows ORDER BY topic_id, position'),
    db.prepare('SELECT term, meaning, cited_as AS citedAs FROM regulation_terms ORDER BY position'),
    db.prepare('SELECT number, title FROM regulation_rules ORDER BY position'),
    db.prepare('SELECT name, published_on AS publishedOn, effective_on AS effectiveOn, url FROM regulation_rule_source WHERE id = 1'),
    db.prepare('SELECT slug, label FROM scenario_factors ORDER BY position'),
    db.prepare('SELECT row_id AS rowId, factor FROM regulation_row_factors JOIN scenario_factors ON scenario_factors.slug = factor ORDER BY row_id, scenario_factors.position'),
  ]);
  const filed = new Map<number, string[]>();
  for (const { rowId, factor } of filings!.results as unknown as Array<{ rowId: number; factor: string }>) filed.set(rowId, [...(filed.get(rowId) ?? []), factor]);
  const head = (overview!.results as unknown as OverviewRow[])[0];
  if (head === undefined) return null;
  const rowsOf = (topicId: number): RegulationRow[] =>
    (rows!.results as unknown as RuleRow[]).filter((row) => row.topicId === topicId).map(({ topicId: _, cells, ...row }) => ({ ...row, cells: JSON.parse(cells) as string[], factors: filed.get(row.id) ?? [] }));
  const topicsOf = (areaId: number): RegulationTopic[] =>
    (topics!.results as unknown as TopicRow[])
      .filter((topic) => topic.areaId === areaId)
      .map(({ id, areaId: _, notes, columns, checkable, ...topic }) => ({
        ...topic,
        notes: JSON.parse(notes) as string[],
        columns: JSON.parse(columns) as string[],
        checkable: checkable === 1,
        rows: rowsOf(id),
      }));
  return {
    ...head,
    areas: (areas!.results as unknown as AreaRow[]).map(({ id, ...area }) => ({ ...area, topics: topicsOf(id) })),
    terms: terms!.results as unknown as RegulationTerm[],
    rules: rules!.results as unknown as RuleSummary[],
    ruleSource: (source!.results as unknown as RuleSource[])[0] ?? null,
    factors: factors!.results as unknown as ScenarioFactor[],
  };
}

export async function readRegulations(db: D1Database): Promise<Response> {
  return json((await readAll(db)) ?? { asOf: '', overview: '', citing: '', areas: [], terms: [], rules: [], ruleSource: null, factors: [] });
}

export async function readRuleText(db: D1Database, part: number): Promise<Response> {
  const range = RULE_PARTS[part - 1];
  if (range === undefined) return notFound();
  const rules = await db
    .prepare(
      `SELECT json_object('number', number, 'title', title, 'purpose', purpose, 'authority', authority, 'page', page, 'sourceUrl', source_url, 'sourceNote', source_note, 'blocks', json(
         (SELECT json_group_array(json_object('id', id, 'level', level, 'cite', cite, 'kind', kind, 'text', text, 'page', page) ORDER BY position) FROM regulation_rule_blocks WHERE rule = regulation_rules.number))) AS rule
       FROM regulation_rules WHERE position BETWEEN ?1 AND ?2 ORDER BY position`,
    )
    .bind(...range)
    .all<{ rule: string }>();
  return jsonText(`{"rules":[${rules.results.map((row) => row.rule).join(',')}]}`);
}

export async function markRegulationRow(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = ROW_PATH.exec(path);
  if (match === null) return notFound();
  if (request.method !== 'PATCH') return json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH' });
  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  if (body === null) return badRequest();
  if (body.factors !== undefined) return fileRow(db, session, now, Number(match[1]), body.factors, body.done);
  if (typeof body.done !== 'boolean') return badRequest();
  const result = await db
    .prepare(
      `UPDATE regulation_rows SET done_at = ?2, done_by = ?3
       WHERE id = ?1 AND topic_id IN (SELECT id FROM regulation_topics WHERE checkable = 1)`,
    )
    .bind(Number(match[1]), body.done ? now : null, body.done ? session.displayName : '')
    .run();
  return result.meta.changes === 1 ? readRegulations(db) : notFound();
}

async function fileRow(db: D1Database, session: Session, now: number, id: number, factors: unknown, done: unknown): Promise<Response> {
  if (done !== undefined || !Array.isArray(factors) || factors.some((factor) => typeof factor !== 'string')) return badRequest();
  const chosen = [...new Set(factors as string[])];
  const { results } = await db.prepare('SELECT slug FROM scenario_factors').all<{ slug: string }>();
  const known = new Set(results.map((row) => row.slug));
  if (chosen.length !== factors.length || chosen.some((factor) => !known.has(factor))) return badRequest();
  const row = await db.prepare('SELECT id FROM regulation_rows WHERE id = ?1').bind(id).first();
  if (row === null) return notFound();
  await db.batch([
    db.prepare('DELETE FROM regulation_row_factors WHERE row_id = ?1').bind(id),
    ...chosen.map((factor) => db.prepare('INSERT INTO regulation_row_factors (row_id, factor) VALUES (?1, ?2)').bind(id, factor)),
    db.prepare('UPDATE regulation_rows SET filed_by = ?2, filed_at = ?3 WHERE id = ?1').bind(id, session.displayName, now),
  ]);
  return readRegulations(db);
}
