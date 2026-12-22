import type { RegulationArea, RegulationRow, Regulations, RegulationTopic, Rule, RuleBlock, SavedScenario, ScenarioFactor, ScenarioItem, ScenarioList } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { paragraphsOf, type Outline, type OutlineTable } from '../export/outline';
import type { Grid } from '../export/table';
import { REGULATIONS_PATH } from '../sections';
import { topicTitle } from './search';
import { DEADLINE_TOPICS, QUESTION_TOPICS } from '../../../src/shared/scenario';

export const SCENARIO = 'scenario';
export const SCENARIO_PATH = `${REGULATIONS_PATH}/${SCENARIO}`;

export interface Choice {
  slug: string;
  label: string;
  factors: string[];
}

export const CATEGORIES: Choice[] = [
  { slug: 'operations', label: 'Store operations', factors: ['product', 'staff', 'metrc'] },
  { slug: 'events', label: 'Events and marketing', factors: ['event', 'ads', 'deals'] },
  { slug: 'inspection', label: 'A DCR inspection, notice or request', factors: ['dcr', 'metrc'] },
  { slug: 'product', label: 'Product and inventory', factors: ['product', 'metrc', 'packaging'] },
  { slug: 'staff', label: 'Staff and hiring', factors: ['staff'] },
  { slug: 'licensing', label: 'Licensing and ownership', factors: ['ownership'] },
  { slug: 'growing', label: 'Growing and manufacturing', factors: ['growing', 'product'] },
  { slug: 'customer', label: 'A customer or patient situation', factors: ['patients', 'data', 'deals'] },
  { slug: 'vendor', label: 'A vendor or partner', factors: ['outside', 'licensee'] },
  { slug: 'media', label: 'Media and public relations', factors: ['media', 'ads'] },
  { slug: 'incident', label: 'Security or an incident', factors: ['incident', 'dcr'] },
  { slug: 'other', label: 'Other', factors: [] },
];

export const SITUATIONS: Array<Omit<Choice, 'factors'>> = [
  { slug: 'planned-event', label: 'A planned event' },
  { slug: 'incident', label: 'Something that already happened' },
  { slug: 'policy', label: 'A question about a policy' },
  { slug: 'first-time', label: 'Something new, done for the first time' },
  { slug: 'request', label: 'A request from a vendor or partner' },
  { slug: 'rule-change', label: 'A change in the rules' },
  { slug: 'gray-area', label: 'A known gray area' },
  { slug: 'vetting', label: 'Checking something before going ahead' },
];

export { DEADLINE_TOPICS, QUESTION_TOPICS } from '../../../src/shared/scenario';

const STOP = new Set(
  'about after again also among because been before being between both could does doing during each from have having here into just like more most much must only other over same should some such than that their them then there these they this those through under until very want were what when where which while will with would your yours ours going thing things'.split(' '),
);
export const WORDS_USED = 12;
export const BLOCKS_SHOWN = 15;

export interface Scenario {
  category: string;
  situation: string;
  factors: string[];
  notes: string;
}

export const BLANK_SCENARIO: Scenario = { category: '', situation: '', factors: [], notes: '' };

export interface SheetRow {
  area: RegulationArea;
  topic: RegulationTopic;
  row: RegulationRow;
  matched: string[];
}

export interface SheetTopic {
  area: RegulationArea;
  topic: RegulationTopic;
  rows: SheetRow[];
}

export interface SheetBlock {
  rule: Rule;
  block: RuleBlock;
  words: string[];
  weight: number;
}

export interface Sheet {
  rules: SheetTopic[];
  deadlines: SheetRow[];
  questions: SheetRow[];
  words: string[];
  text: SheetBlock[];
  textMore: number;
}

export interface AreaCount {
  area: RegulationArea;
  count: number;
}

export function withCategory(scenario: Scenario, slug: string): Scenario {
  const previous = CATEGORIES.find((choice) => choice.slug === scenario.category)?.factors ?? [];
  const next = CATEGORIES.find((choice) => choice.slug === slug)?.factors ?? [];
  const kept = scenario.factors.filter((factor) => !previous.includes(factor));
  return { ...scenario, category: slug, factors: [...new Set([...kept, ...next])] };
}

export function toggled(scenario: Scenario, factor: string): Scenario {
  return { ...scenario, factors: scenario.factors.includes(factor) ? scenario.factors.filter((entry) => entry !== factor) : [...scenario.factors, factor] };
}

export function scenarioWords(notes: string): string[] {
  const words = notes
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/[\s-]+/)
    .map((word) => word.replace(/^'+|'+$/g, '').replace(/'s$/, ''))
    .filter((word) => word.length >= 4 && !STOP.has(word));
  return [...new Set(words)].slice(0, WORDS_USED);
}

function wordsIn(text: string, words: string[]): string[] {
  const lower = text.toLowerCase();
  return words.filter((word) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(lower));
}

export function scenarioSheet(regulations: Regulations, rules: Rule[] | null, scenario: Scenario): Sheet {
  const chosen = new Set(scenario.factors);
  const rulesFound: SheetTopic[] = [];
  const deadlines: SheetRow[] = [];
  const questions: SheetRow[] = [];
  for (const area of regulations.areas) {
    for (const topic of area.topics) {
      const rows = topic.rows
        .map((row) => ({ area, topic, row, matched: row.factors.filter((factor) => chosen.has(factor)) }))
        .filter((entry) => entry.matched.length > 0);
      if (rows.length === 0) continue;
      if (DEADLINE_TOPICS.includes(topic.slug)) deadlines.push(...rows);
      else if (QUESTION_TOPICS.includes(topic.slug)) questions.push(...rows);
      else rulesFound.push({ area, topic, rows });
    }
  }
  const words = scenarioWords(scenario.notes);
  const found: SheetBlock[] = [];
  if (rules !== null) {
    for (const rule of rules) {
      for (const block of rule.blocks) {
        if (block.kind === 'table') continue;
        const hit = wordsIn(block.text, words);
        if (hit.length > 0) found.push({ rule, block, words: hit, weight: 0 });
      }
    }
  }
  const blocks = rules?.reduce((sum, rule) => sum + rule.blocks.filter((block) => block.kind !== 'table').length, 0) ?? 0;
  const rarity = new Map(words.map((word) => [word, Math.log((blocks + 1) / (found.filter((entry) => entry.words.includes(word)).length + 1))]));
  for (const entry of found) entry.weight = entry.words.reduce((sum, word) => sum + (rarity.get(word) ?? 0), 0);
  found.sort((a, b) => b.weight - a.weight || b.words.length - a.words.length);
  return { rules: rulesFound, deadlines, questions, words, text: found.slice(0, BLOCKS_SHOWN), textMore: Math.max(0, found.length - BLOCKS_SHOWN) };
}

export function sheetIds(sheet: Sheet): { rowIds: number[]; blockIds: number[] } {
  return {
    rowIds: [...sheet.rules.flatMap((group) => group.rows), ...sheet.deadlines, ...sheet.questions].map((entry) => entry.row.id),
    blockIds: sheet.text.map((entry) => entry.block.id),
  };
}

export function ruleCount(sheet: Sheet): number {
  return sheet.rules.reduce((sum, group) => sum + group.rows.length, 0);
}

export function areaCounts(sheet: Sheet): AreaCount[] {
  const counts = new Map<RegulationArea, number>();
  for (const group of sheet.rules) counts.set(group.area, (counts.get(group.area) ?? 0) + group.rows.length);
  return [...counts.entries()].map(([area, count]) => ({ area, count })).sort((a, b) => b.count - a.count);
}

export function factorLabels(factors: ScenarioFactor[], slugs: string[]): string[] {
  return factors.filter((factor) => slugs.includes(factor.slug)).map((factor) => factor.label);
}

export function scenarioTitle(scenario: Scenario): string {
  const category = CATEGORIES.find((choice) => choice.slug === scenario.category)?.label ?? '';
  const situation = SITUATIONS.find((choice) => choice.slug === scenario.situation)?.label ?? '';
  return [category, situation].filter((part) => part !== '').join(', ');
}

export function filedCount(regulations: Regulations, factor: string): number {
  return regulations.areas.reduce((sum, area) => sum + area.topics.reduce((inner, topic) => inner + topic.rows.filter((row) => row.factors.includes(factor)).length, 0), 0);
}

export function sheetGrid(sheet: Sheet, factors: ScenarioFactor[]): Grid {
  const rows = (kind: string, entries: SheetRow[]): string[][] =>
    entries.map(({ area, topic, row, matched }) => [
      kind,
      topicTitle(area, topic),
      row.cells[0]!.replace(/\n+/g, ' '),
      row.cells
        .slice(1)
        .map((cell, index) => `${topic.columns[index + 1]}: ${cell.replace(/\n+/g, ' ')}`)
        .join(' | '),
      factorLabels(factors, matched).join('; '),
    ]);
  return {
    headers: ['Part of the sheet', 'Area', 'Entry', 'Detail', 'Filed under'],
    rows: [...rows('Rule', sheet.rules.flatMap((group) => group.rows)), ...rows('Deadline', sheet.deadlines), ...rows('Open question', sheet.questions)],
  };
}

export const SAVED_PATH = (id: number): string => `${SCENARIO_PATH}/${id}`;

export const LIST_TITLES: Record<ScenarioList, { title: string; hint: string; add: string }> = {
  practice: { title: 'Best practice', hint: 'What Hi-Pointe chooses to do, even where the rules allow more.', add: 'New best practice' },
  documents: { title: 'What to document', hint: 'What to write down or keep, by whom and by when.', add: 'New thing to document' },
  questions: { title: 'Questions to answer first', hint: 'What to find out before going ahead.', add: 'New question' },
};

export function scenarioOf(saved: SavedScenario): Scenario {
  return { category: saved.category, situation: saved.situation, factors: saved.factors, notes: saved.notes };
}

export function savedInput(scenario: Scenario, title: string): { title: string; category: string; situation: string; factors: string[]; notes: string } {
  return { title: (title.trim() === '' ? scenarioTitle(scenario) || 'Scenario' : title.trim()).slice(0, 200), ...scenario, notes: scenario.notes.trim() };
}

export function sameScenario(saved: SavedScenario, scenario: Scenario, title: string): boolean {
  const current = savedInput(scenario, title);
  return saved.title === current.title && saved.category === current.category && saved.situation === current.situation && saved.notes === current.notes && saved.factors.join(',') === current.factors.join(',');
}

export function itemsIn(items: ScenarioItem[], list: ScenarioList): ScenarioItem[] {
  return items.filter((item) => item.list === list);
}

export function listProgress(items: ScenarioItem[]): string {
  return `${items.filter((item) => item.doneAt !== null).length} of ${items.length} done`;
}

const listTable = (list: ScenarioList, items: ScenarioItem[]): OutlineTable => ({
  heading: LIST_TITLES[list].title,
  summary: items.length === 0 ? 'Nothing added yet.' : listProgress(items),
  header: ['Item', 'Status'],
  shares: [0.76, 0.24],
  rows: items.map((item) => [item.text, item.doneAt === null ? 'Open' : `Done ${centralDate(item.doneAt)}`]),
  muted: items.map((item) => item.doneAt !== null),
});

export function scenarioOutline(saved: SavedScenario, sheet: Sheet, factors: ScenarioFactor[], preparedBy: string, now: number): Outline {
  const grid = sheetGrid(sheet, factors);
  const part = (kind: string, heading: string, summary: string): OutlineTable => {
    const rows = grid.rows.filter((row) => row[0] === kind);
    return { heading, summary, header: ['Area', 'Entry', 'Detail', 'Filed under'], shares: [0.2, 0.22, 0.4, 0.18], rows: rows.map((row) => row.slice(1)), muted: rows.map(() => false) };
  };
  const situation = scenarioTitle(scenarioOf(saved));
  return {
    title: saved.title,
    kindLine: situation === '' ? 'Scenario' : `Scenario: ${situation}`,
    goal: paragraphsOf(saved.notes),
    preparedBy,
    preparedOn: centralDate(now),
    sections: [{ heading: 'What is present', paragraphs: [factorLabels(factors, saved.factors).join('; ') || 'Nothing ticked.'] }],
    facts: [],
    tasks: [],
    taskSummary: '',
    tables: [
      ...(['practice', 'documents', 'questions'] as const).map((list) => listTable(list, itemsIn(saved.items, list))),
      part('Rule', 'Rules that apply', `${ruleCount(sheet)} rules from ${areaCounts(sheet).length} areas of the business.`),
      part('Deadline', 'Deadlines', `${sheet.deadlines.length} deadlines could start.`),
      part('Open question', 'Questions the rules do not answer', `${sheet.questions.length} questions.`),
      ...(sheet.text.length === 0
        ? []
        : [
            {
              heading: 'Rule text that uses the words of the description',
              summary: `Words looked for: ${sheet.words.join(', ')}.`,
              header: ['Citation', 'Text'],
              shares: [0.24, 0.76],
              rows: sheet.text.map((entry) => [entry.block.cite, entry.block.text]),
              muted: sheet.text.map(() => false),
            },
          ]),
    ],
    pictures: [],
    people: [],
  };
}
