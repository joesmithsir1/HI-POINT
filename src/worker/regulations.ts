import type { RegulationArea, RegulationRow, Regulations, RegulationTerm, RegulationTopic, Rule, RuleBlock, RuleSource, RuleSummary, RuleText } from '../shared/api';
import { json, readJsonObject } from './http';
import { badRequest, notFound } from './input';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 256;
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

interface RuleRow extends Omit<RegulationRow, 'cells'> {
  topicId: number;
  cells: string;
}

async function readAll(db: D1Database): Promise<Regulations | null> {
  const [overview, areas, topics, rows, terms, rules, source] = await db.batch([
    db.prepare('SELECT overview, citing, as_of AS asOf FROM regulation_overview WHERE id = 1'),
    db.prepare('SELECT id, slug, title, point, basis FROM regulation_areas ORDER BY position'),
    db.prepare('SELECT id, area_id AS areaId, slug, title, point, basis, notes, columns, checkable FROM regulation_topics ORDER BY area_id, position'),
    db.prepare('SELECT id, topic_id AS topicId, cells, done_at AS doneAt, done_by AS doneBy FROM regulation_rows ORDER BY topic_id, position'),
    db.prepare('SELECT term, meaning, cited_as AS citedAs FROM regulation_terms ORDER BY position'),
    db.prepare('SELECT number, title FROM regulation_rules ORDER BY position'),
    db.prepare('SELECT name, published_on AS publishedOn, effective_on AS effectiveOn, url FROM regulation_rule_source WHERE id = 1'),
  ]);
  const head = (overview!.results as unknown as OverviewRow[])[0];
  if (head === undefined) return null;
  const rowsOf = (topicId: number): RegulationRow[] =>
    (rows!.results as unknown as RuleRow[]).filter((row) => row.topicId === topicId).map(({ topicId: _, cells, ...row }) => ({ ...row, cells: JSON.parse(cells) as string[] }));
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
  };
}

export async function readRegulations(db: D1Database): Promise<Response> {
  return json((await readAll(db)) ?? { asOf: '', overview: '', citing: '', areas: [], terms: [], rules: [], ruleSource: null });
}

export async function readRuleText(db: D1Database): Promise<Response> {
  const [rules, blocks] = await db.batch([
    db.prepare('SELECT number, title, purpose, authority, page FROM regulation_rules ORDER BY position'),
    db.prepare('SELECT id, rule, level, cite, kind, text, page FROM regulation_rule_blocks ORDER BY rule, position'),
  ]);
  const byRule = new Map<string, RuleBlock[]>();
  for (const { rule, ...block } of blocks!.results as unknown as Array<RuleBlock & { rule: string }>) {
    const list = byRule.get(rule) ?? [];
    list.push(block);
    byRule.set(rule, list);
  }
  const text: RuleText = { rules: (rules!.results as unknown as Array<Omit<Rule, 'blocks'>>).map((rule) => ({ ...rule, blocks: byRule.get(rule.number) ?? [] })) };
  return json(text);
}

export async function markRegulationRow(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = ROW_PATH.exec(path);
  if (match === null) return notFound();
  if (request.method !== 'PATCH') return json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH' });
  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  if (body === null || typeof body.done !== 'boolean') return badRequest();
  const result = await db
    .prepare(
      `UPDATE regulation_rows SET done_at = ?2, done_by = ?3
       WHERE id = ?1 AND topic_id IN (SELECT id FROM regulation_topics WHERE checkable = 1)`,
    )
    .bind(Number(match[1]), body.done ? now : null, body.done ? session.displayName : '')
    .run();
  return result.meta.changes === 1 ? readRegulations(db) : notFound();
}
