import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { RegulationArea, RegulationRow, Regulations, RegulationTopic, Rule, RuleBlock } from '../src/shared/api';
import {
  areaCounts,
  BLANK_SCENARIO,
  BLOCKS_SHOWN,
  CATEGORIES,
  DEADLINE_TOPICS,
  factorLabels,
  filedCount,
  QUESTION_TOPICS,
  ruleCount,
  scenarioSheet,
  scenarioTitle,
  scenarioWords,
  SCENARIO_PATH,
  sheetGrid,
  SITUATIONS,
  toggled,
  withCategory,
  WORDS_USED,
} from '../web/app/regulations/scenario';
import { openLocalDatabase, clearTables, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const row = (id: number, cells: string[], factors: string[]): RegulationRow => ({ id, cells, doneAt: null, doneBy: '', factors, filedBy: '', filedAt: null });
const topic = (slug: string, columns: string[], rows: RegulationRow[]): RegulationTopic => ({ slug, title: slug, point: '', basis: '', notes: [], columns, checkable: false, rows });
const area = (slug: string, title: string, topics: RegulationTopic[]): RegulationArea => ({ slug, title, point: '', basis: '', topics });
const block = (id: number, text: string, kind: RuleBlock['kind'] = 'text'): RuleBlock => ({ id, level: 1, cite: `19 CSR 100-1.100(${id})`, kind, text, page: 1 });

const regulations: Regulations = {
  asOf: '2026-12-18',
  overview: '',
  citing: '',
  terms: [],
  rules: [],
  ruleSource: null,
  factors: [
    { slug: 'ads', label: 'Advertising' },
    { slug: 'event', label: 'An event' },
    { slug: 'alcohol', label: 'Alcohol involved' },
  ],
  areas: [
    area('ads', 'Advertising and marketing', [topic('content', ['Rule', 'Source'], [row(1, ['No cartoons', '1.100(5)'], ['ads']), row(2, ['Signs', '1.100(5)(C)'], ['ads', 'event']), row(3, ['Untouched', 'x'], [])])]),
    area('events', 'Events and consumption', [topic('any', ['Requirement', 'Source'], [row(4, ['No consumption', '1.100(4)(M)'], ['event', 'alcohol'])]), topic('formats', ['Format', 'Allowed'], [row(8, ['At a bar', 'Yes'], ['event'])])]),
    area('deadlines', 'Notification and response deadlines', [topic(DEADLINE_TOPICS[0]!, ['When this happens', 'What has to happen', 'Time limit', 'Source'], [row(5, ['An injury', 'Notify DCR', '24 hours', '1.100(6)(E)'], ['event'])])]),
    area('questions', 'Questions the rules do not answer', [topic(QUESTION_TOPICS[0]!, ['Question', 'Why it is open'], [row(6, ['Paid tickets?', 'Not defined'], ['event', 'alcohol']), row(7, ['Other', 'x'], ['ads'])])]),
  ],
};

const rules: Rule[] = [
  { number: '1.100', title: 'Facilities', purpose: '', authority: '', page: 1, sourceUrl: '', sourceNote: '', blocks: [block(1, 'A raffle held at the facility.'), block(2, 'Facility signs and facility doors.'), block(3, 'A raffle table', 'table'), block(4, 'Signs only.')] },
  { number: '1.180', title: 'Dispensaries', purpose: '', authority: '', page: 1, sourceUrl: '', sourceNote: '', blocks: [block(5, 'Each facility keeps a raffle log for the raffle.'), block(6, 'The facility must post signs.')] },
];

describe('the scenario form', () => {
  it('ticks the usual things for a kind of situation, and swaps them when the kind changes, keeping what was ticked by hand', () => {
    const events = withCategory(BLANK_SCENARIO, 'events');
    expect(events).toMatchObject({ category: 'events', factors: ['event', 'ads', 'deals'] });
    const handPicked = toggled(events, 'alcohol');
    expect(handPicked.factors).toEqual(['event', 'ads', 'deals', 'alcohol']);
    expect(withCategory(handPicked, 'staff').factors).toEqual(['alcohol', 'staff']);
    expect(withCategory(handPicked, 'other').factors).toEqual(['alcohol']);
    expect(toggled(handPicked, 'ads').factors).toEqual(['event', 'deals', 'alcohol']);
    expect(withCategory(toggled(BLANK_SCENARIO, 'event'), 'events').factors).toEqual(['event', 'ads', 'deals']);
  });

  it('names the scenario from its kind and where it stands, and offers twelve kinds and eight stages', () => {
    expect(CATEGORIES).toHaveLength(12);
    expect(SITUATIONS).toHaveLength(8);
    expect(scenarioTitle({ ...BLANK_SCENARIO, category: 'events', situation: 'planned-event' })).toBe('Events and marketing, A planned event');
    expect(scenarioTitle({ ...BLANK_SCENARIO, category: 'events' })).toBe('Events and marketing');
    expect(scenarioTitle(BLANK_SCENARIO)).toBe('');
    expect(SCENARIO_PATH).toBe('/missouri-regulations/scenario');
  });

  it('takes the words of a description that are long enough to mean something', () => {
    expect(scenarioWords("Brand day with a cultivator's FREE samples, free raffle, in the parking-lot. Food truck!")).toEqual(['brand', 'cultivator', 'free', 'samples', 'raffle', 'parking', 'food', 'truck']);
    expect(scenarioWords('the a an of with about')).toEqual([]);
    expect(scenarioWords(Array.from({ length: 20 }, (_, index) => `word${index}`).join(' '))).toHaveLength(WORDS_USED);
  });
});

describe('the scenario sheet', () => {
  it('lists every rule filed under what is present, and puts deadlines and open questions in their own parts', () => {
    const sheet = scenarioSheet(regulations, rules, { ...BLANK_SCENARIO, factors: ['event', 'alcohol'] });
    expect(sheet.rules.map((group) => [group.area.slug, group.rows.map((entry) => [entry.row.id, entry.matched])])).toEqual([
      ['ads', [[2, ['event']]]],
      ['events', [[4, ['event', 'alcohol']]]],
      ['events', [[8, ['event']]]],
    ]);
    expect(sheet.deadlines.map((entry) => entry.row.id)).toEqual([5]);
    expect(sheet.questions.map((entry) => [entry.row.id, entry.matched])).toEqual([[6, ['event', 'alcohol']]]);
    expect(ruleCount(sheet)).toBe(3);
    expect(areaCounts(scenarioSheet(regulations, rules, { ...BLANK_SCENARIO, factors: ['event'] })).map((entry) => [entry.area.slug, entry.count])).toEqual([['events', 2], ['ads', 1]]);
    expect(areaCounts(scenarioSheet(regulations, rules, { ...BLANK_SCENARIO, factors: ['ads', 'event'] })).map((entry) => [entry.area.slug, entry.count])).toEqual([['ads', 2], ['events', 2]]);
    expect(scenarioSheet(regulations, rules, BLANK_SCENARIO)).toMatchObject({ rules: [], deadlines: [], questions: [], words: [], text: [] });
  });

  it('finds the paragraphs of the rule text that use the words, rarest words first, and never a table', () => {
    const sheet = scenarioSheet(regulations, rules, { ...BLANK_SCENARIO, notes: 'Raffle near the facility signs' });
    expect(sheet.words).toEqual(['raffle', 'near', 'facility', 'signs']);
    expect(sheet.text.map((entry) => [entry.block.id, entry.words])).toEqual([
      [1, ['raffle', 'facility']],
      [5, ['raffle', 'facility']],
      [2, ['facility', 'signs']],
      [6, ['facility', 'signs']],
      [4, ['signs']],
    ]);
    expect(sheet.text[0]!.weight).toBeGreaterThan(sheet.text[2]!.weight);
    expect(sheet.textMore).toBe(0);
    expect(scenarioSheet(regulations, null, { ...BLANK_SCENARIO, notes: 'raffle' }).text).toEqual([]);
    expect(scenarioSheet(regulations, rules, { ...BLANK_SCENARIO, notes: 'acility' }).text).toEqual([]);
    const many: Rule[] = [{ ...rules[0]!, blocks: Array.from({ length: BLOCKS_SHOWN + 3 }, (_, index) => block(index + 10, 'raffle')) }];
    expect(scenarioSheet(regulations, many, { ...BLANK_SCENARIO, notes: 'raffle' })).toMatchObject({ textMore: 3 });
    expect(scenarioSheet(regulations, many, { ...BLANK_SCENARIO, notes: 'raffle' }).text).toHaveLength(BLOCKS_SHOWN);
  });

  it('exports the sheet with each detail named by its column, and names what each rule is filed under', () => {
    const sheet = scenarioSheet(regulations, rules, { ...BLANK_SCENARIO, factors: ['event', 'alcohol'] });
    expect(sheetGrid(sheet, regulations.factors)).toEqual({
      headers: ['Part of the sheet', 'Area', 'Entry', 'Detail', 'Filed under'],
      rows: [
        ['Rule', 'Advertising and marketing', 'Signs', 'Source: 1.100(5)(C)', 'An event'],
        ['Rule', 'Events and consumption: any', 'No consumption', 'Source: 1.100(4)(M)', 'An event; Alcohol involved'],
        ['Rule', 'Events and consumption: formats', 'At a bar', 'Allowed: Yes', 'An event'],
        ['Deadline', 'Notification and response deadlines', 'An injury', 'What has to happen: Notify DCR | Time limit: 24 hours | Source: 1.100(6)(E)', 'An event'],
        ['Open question', 'Questions the rules do not answer', 'Paid tickets?', 'Why it is open: Not defined', 'An event; Alcohol involved'],
      ],
    });
    expect(factorLabels(regulations.factors, ['alcohol', 'ads'])).toEqual(['Advertising', 'Alcohol involved']);
    expect([filedCount(regulations, 'ads'), filedCount(regulations, 'event'), filedCount(regulations, 'none')]).toEqual([3, 5, 0]);
  });
});

describe('filing the rules on the server', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let gm: string;
  const loaded = async (): Promise<Regulations> => (await site.signedIn(gm, '/api/regulations')).json();
  const rowOf = (data: Regulations, id: number): RegulationRow => data.areas.flatMap((entry) => entry.topics.flatMap((item) => item.rows)).find((entry) => entry.id === id)!;
  const file = (id: number, body: unknown): Promise<Response> => site.signedIn(gm, `/api/regulations/rows/${id}`, write('PATCH', body));

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
    await addAccount(database.db, 'gm', 'correct-horse-battery');
    gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  });

  afterAll(async () => {
    await database.close();
  });

  it('files every one of the 222 rules under at least one of 24 factors, and uses every factor', async () => {
    const data = await loaded();
    const rows = data.areas.flatMap((entry) => entry.topics.flatMap((item) => item.rows));
    expect(rows).toHaveLength(222);
    expect(data.factors).toHaveLength(24);
    expect(rows.filter((entry) => entry.factors.length === 0)).toEqual([]);
    expect(rows.reduce((sum, entry) => sum + entry.factors.length, 0)).toBe(478);
    for (const factor of data.factors) expect(filedCount(data, factor.slug), factor.slug).toBeGreaterThan(0);
    expect(rowOf(data, 115).factors).toEqual(['event', 'offsite', 'alcohol', 'consumption', 'outside']);
    expect(rowOf(data, 168)).toMatchObject({ factors: ['product', 'incident', 'dcr'], filedBy: '', filedAt: null });
  });

  it('changes what a rule is filed under, and records who changed it and when', async () => {
    site.now = 1_800_000_000;
    const response = await file(168, { factors: ['incident', 'staff'] });
    expect(response.status).toBe(200);
    expect(rowOf((await response.json()) as Regulations, 168)).toMatchObject({ factors: ['staff', 'incident'], filedBy: 'Name of gm', filedAt: 1_800_000_000 });
    expect(rowOf(await loaded(), 168).factors).toEqual(['staff', 'incident']);
    expect((await file(168, { factors: [] })).status).toBe(200);
    expect(rowOf(await loaded(), 168).factors).toEqual([]);
  });

  it('refuses a filing that is not a list of known factors, each once', async () => {
    for (const body of [{ factors: 'event' }, { factors: ['nothing'] }, { factors: ['event', 'event'] }, { factors: [5] }, { factors: ['event'], done: true }, {}]) {
      expect((await file(169, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await file(999_999, { factors: ['event'] })).status).toBe(404);
    expect(rowOf(await loaded(), 169).factors).toEqual(['staff', 'incident', 'dcr']);
  });

  it('still lets an open question be ticked done, and nothing else', async () => {
    expect((await file(212, { done: true })).status).toBe(200);
    expect((await file(168, { done: true })).status).toBe(404);
  });
});

describe('where scenario mode shows', () => {
  it('opens from the regulations page and is its own address there', () => {
    const page = read('web/app/pages/RegulationsPage.tsx');
    expect(page).toContain("const scenario = trail[0] === SCENARIO && (trail.length === 1 || (trail.length === 2 && /^[1-9][0-9]{0,9}$/.test(trail[1]!)));");
    expect(page).toContain("<ScenarioPanel key={trail[1] ?? 'new'} regulations={regulations} rules={ruleText?.rules ?? null} savedId={trail[1] === undefined ? null : Number(trail[1])} />");
    expect(page).toContain('const ruleText = useRuleText(searching || place.rule !== null || scenario);');
    expect(page).toContain('<Link class="button button-solid" href={SCENARIO_PATH}>');
    expect(read('web/shared/base.css')).toMatch(/a\.button-solid \{\s*color: var\(--on-solid\);/);
  });

  it('draws counts and bars before the lists, and keeps the filing editor at the end', () => {
    const part = read('web/app/parts/Scenario.tsx');
    expect(part.indexOf('class="fact-tiles scenario-tiles"')).toBeLessThan(part.indexOf('class="scenario-bars"'));
    expect(part.indexOf('class="scenario-bars"')).toBeLessThan(part.indexOf('Rules that apply</h3>'));
    expect(part).toMatch(/<SheetView regulations=\{regulations\} rules=\{rules\} scenario=\{scenario\} \/>\s*\)\}\s*<FilingEditor regulations=\{regulations\} \/>/);
    expect(part).toContain('onChange={(event) => void change(row.id, row.factors, event.currentTarget.checked)}');
    expect(part.match(/\busers?\b/gi)).toBeNull();
    expect(read('web/app/styles/index.css')).toContain("@import './scenario.css';");
  });
});
