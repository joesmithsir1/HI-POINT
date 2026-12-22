import { LIMITS, type AiScenarioInfo, type AiScenarioSource } from '../shared/api';
import { DEADLINE_TOPICS, QUESTION_TOPICS, SCENARIO_SECTIONS } from '../shared/scenario';
import { centralNow } from './ai-context';
import { text } from './input';

export interface StoredScenario extends AiScenarioInfo {
  facts: string;
  sourceText: string;
  counts: { rules: number; deadlines: number; questions: number; paragraphs: number };
}

export interface ScenarioInput {
  title: string;
  label: string;
  factors: string[];
  notes: string;
  rowIds: number[];
  blockIds: number[];
}

const ids = (value: unknown, most: number): number[] | null => {
  if (!Array.isArray(value) || value.length > most) return null;
  if (!value.every((entry) => typeof entry === 'number' && Number.isInteger(entry) && entry > 0)) return null;
  return [...new Set(value as number[])];
};

export function scenarioInput(body: Record<string, unknown>): ScenarioInput | null {
  const keys = ['title', 'label', 'factors', 'notes', 'rowIds', 'blockIds'];
  if (Object.keys(body).some((key) => !keys.includes(key))) return null;
  const title = text(body.title, LIMITS.title);
  const label = text(body.label ?? '', LIMITS.title, 0);
  const notes = text(body.notes ?? '', LIMITS.note, 0);
  const factors = Array.isArray(body.factors) && body.factors.length <= 40 && body.factors.every((entry) => typeof entry === 'string' && entry.length <= LIMITS.scenarioSlug) ? [...new Set(body.factors as string[])] : null;
  const rowIds = ids(body.rowIds, LIMITS.aiScenarioRows);
  const blockIds = ids(body.blockIds, LIMITS.aiScenarioBlocks);
  if (title === null || label === null || notes === null || factors === null || rowIds === null || blockIds === null) return null;
  if (rowIds.length + blockIds.length === 0) return null;
  return { title, label, factors, notes, rowIds, blockIds };
}

interface RowRecord {
  id: number;
  cells: string;
  columns: string;
  topicSlug: string;
  topicTitle: string;
  areaSlug: string;
  areaTitle: string;
  areaTopics: number;
}

interface BlockRecord {
  id: number;
  rule: string;
  ruleTitle: string;
  cite: string;
  text: string;
}

const inList = (count: number, from = 1): string => Array.from({ length: count }, (_, index) => `?${index + from}`).join(', ');

const parsed = (value: string): string[] => {
  try {
    const list: unknown = JSON.parse(value);
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
};

export const ruleNameOf = (rule: string): string => (rule.startsWith('art-xiv-') ? `Missouri Constitution, Article XIV, Section ${rule.slice('art-xiv-'.length)}` : `19 CSR 100-${rule}`);

export async function readScenario(db: D1Database, input: ScenarioInput): Promise<StoredScenario | null> {
  const rows: RowRecord[] = [];
  for (let start = 0; start < input.rowIds.length; start += 90) {
    const part = input.rowIds.slice(start, start + 90);
    const { results } = await db
      .prepare(
        `SELECT rows.id AS id, rows.cells AS cells, topics.columns AS columns, topics.slug AS topicSlug, topics.title AS topicTitle, areas.slug AS areaSlug, areas.title AS areaTitle,
                (SELECT COUNT(*) FROM regulation_topics AS others WHERE others.area_id = areas.id) AS areaTopics
         FROM regulation_rows AS rows JOIN regulation_topics AS topics ON topics.id = rows.topic_id JOIN regulation_areas AS areas ON areas.id = topics.area_id
         WHERE rows.id IN (${inList(part.length)}) ORDER BY areas.position, topics.position, rows.position`,
      )
      .bind(...part)
      .all<RowRecord>();
    rows.push(...results);
  }
  const blocks: BlockRecord[] = [];
  if (input.blockIds.length > 0) {
    const { results } = await db
      .prepare(
        `SELECT blocks.id AS id, blocks.rule AS rule, rules.title AS ruleTitle, blocks.cite AS cite, blocks.text AS text
         FROM regulation_rule_blocks AS blocks JOIN regulation_rules AS rules ON rules.number = blocks.rule
         WHERE blocks.id IN (${inList(input.blockIds.length)}) AND blocks.kind <> 'table'`,
      )
      .bind(...input.blockIds)
      .all<BlockRecord>();
    const order = new Map(input.blockIds.map((id, index) => [id, index]));
    blocks.push(...results.sort((a, b) => order.get(a.id)! - order.get(b.id)!));
  }
  if (rows.length !== input.rowIds.length || blocks.length !== input.blockIds.length) return null;

  const { results: factorRows } = await db.prepare('SELECT slug, label FROM scenario_factors ORDER BY position').all<{ slug: string; label: string }>();
  const factorLabels = factorRows.filter((factor) => input.factors.includes(factor.slug)).map((factor) => factor.label);
  if (factorLabels.length !== input.factors.length) return null;

  const sources: AiScenarioSource[] = [];
  const lines: string[] = [];
  const groups: Array<[string, (row: RowRecord) => boolean]> = [
    ['Rules that apply', (row) => !DEADLINE_TOPICS.includes(row.topicSlug) && !QUESTION_TOPICS.includes(row.topicSlug)],
    ['Deadlines that could start', (row) => DEADLINE_TOPICS.includes(row.topicSlug)],
    ['Questions the rules do not answer', (row) => QUESTION_TOPICS.includes(row.topicSlug)],
  ];
  const counts = { rules: 0, deadlines: 0, questions: 0, paragraphs: blocks.length };
  groups.forEach(([heading, belongs], index) => {
    const members = rows.filter(belongs);
    counts[(['rules', 'deadlines', 'questions'] as const)[index]!] = members.length;
    if (members.length === 0) return;
    lines.push(`${heading}:`);
    for (const row of members) {
      const tag = `R${sources.length + 1}`;
      const cells = parsed(row.cells);
      const columns = parsed(row.columns);
      const where = row.areaTopics === 1 ? row.areaTitle : `${row.areaTitle}: ${row.topicTitle}`;
      const sourceAt = columns.indexOf('Source');
      const cited = sourceAt >= 0 ? (cells[sourceAt] ?? '').trim() : '';
      sources.push({ tag, label: cited === '' ? `${where}, ${cells[0] ?? ''}` : cited, path: `/missouri-regulations/${row.areaSlug}${row.areaTopics === 1 ? '' : `/${row.topicSlug}`}`, blockId: null });
      const detail = cells.map((cell, at) => `${columns[at] ?? `Column ${at + 1}`}: ${cell.replace(/\s+/g, ' ').trim()}`).join(' | ');
      lines.push(`[${tag}] ${where}. ${detail}`);
    }
  });
  if (blocks.length > 0) {
    lines.push('Rule text:');
    for (const block of blocks) {
      const tag = `T${blocks.indexOf(block) + 1}`;
      const name = ruleNameOf(block.rule);
      sources.push({ tag, label: block.cite === '' ? name : block.cite, path: `/missouri-regulations/rule-text/${block.rule.replace('.', '-')}`, blockId: block.id });
      lines.push(`[${tag}] ${block.cite === '' ? name : `${block.cite} (${name})`}, ${block.ruleTitle}: ${block.text.replace(/\s+/g, ' ').trim()}`);
    }
  }
  const facts = [
    `Situation: ${input.label === '' ? input.title : input.label}`,
    `What is present: ${factorLabels.length === 0 ? 'nothing ticked' : factorLabels.join('; ')}`,
    `Description from the person: ${input.notes === '' ? 'none given' : `"${input.notes.replace(/\s+/g, ' ')}"`}`,
  ].join('\n');
  return { label: input.label === '' ? input.title : input.label, endedAt: null, sources, facts, sourceText: lines.join('\n'), counts };
}

export function scenarioInstructions(scenario: StoredScenario, now: number, displayName: string): string {
  return [
    'You analyze a situation for Hi-Pointe Cannabis, a dispensary at 1015 McCausland Ave, St. Louis, Missouri. The readers are cannabis industry executives. Do not explain the industry.',
    'Your only source is the numbered list of Missouri rules and rule text below, taken from this site. Do not use anything else you know about the law, and do not search the web. Where the sources do not settle something, say so under Gray areas or Questions to answer first. Never guess.',
    'End every statement of what a rule allows or requires with the tag of the source it comes from, in square brackets, exactly as written in the list, for example [R3] or [T2]. Use only tags from the list. A statement with no source in the list belongs under Gray areas or Questions to answer first.',
    `Answer in these six sections, in this order. Start each section on its own line with its name exactly as written: ${SCENARIO_SECTIONS.join(', ')}.`,
    'Hard rules: requirements with no room for interpretation. Gray areas: where the sources are unclear, conflict or say nothing. Hi-Pointe best practice: the most careful approach, even where the rules allow more; say that it is a choice, not a rule. Escalation triggers: conditions that should stop the work until compliance or legal is consulted. Documentation checklist: what to write down or keep, by whom and by when. Questions to answer first: what to find out before going ahead.',
    'Under each section, write each point on its own line starting with "- ". If a section has nothing, write "- None from the sources sent."',
    'Answer follow-up questions about this situation from the same sources, with the same rule for tags. Use the six sections again when a follow-up asks for a new analysis.',
    'Write dates as Month Day, Year and times in Central time. Call people who buy cannabis consumers or patients, never users. Be plain, literal and neutral. Do not use bold, tables or other markdown.',
    `Today is ${centralNow(now)}. You are talking with ${displayName}.`,
    '',
    scenario.facts,
    '',
    'Sources:',
    scenario.sourceText,
  ].join('\n');
}

const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

function countsText(scenario: StoredScenario): string {
  const { rules, deadlines, questions, paragraphs } = scenario.counts;
  return [counted(rules, 'rule', 'rules'), counted(deadlines, 'deadline', 'deadlines'), counted(questions, 'open question', 'open questions'), counted(paragraphs, 'paragraph of rule text', 'paragraphs of rule text')].join(', ');
}

export function scenarioOpening(scenario: StoredScenario): string {
  return `Analyze this situation in the six sections, from the ${countsText(scenario)} sent from the scenario sheet.\n\n${scenario.facts}`;
}

export function scenarioDataUsed(scenario: StoredScenario): string[] {
  return [`Scenario sheet: ${countsText(scenario)}`];
}
