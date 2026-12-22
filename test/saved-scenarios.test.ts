import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { LIMITS, type Regulations, type SavedScenario, type ScenarioItem, type SearchResult } from '../src/shared/api';
import { wordDocument } from '../web/app/export/word';
import {
  BLANK_SCENARIO,
  itemsIn,
  LIST_TITLES,
  listProgress,
  SAVED_PATH,
  sameScenario,
  savedInput,
  scenarioOf,
  scenarioOutline,
  scenarioSheet,
} from '../web/app/regulations/scenario';
import { unzip } from './support/unzip';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const NOON = 1_797_876_000;
const item = (id: number, list: ScenarioItem['list'], text: string, done = false): ScenarioItem => ({ id, list, text, doneAt: done ? NOON : null, createdAt: id });
const saved = (change: Partial<SavedScenario> = {}): SavedScenario => ({ id: 4, title: 'Brand day', category: 'events', situation: 'planned-event', factors: ['event', 'alcohol'], notes: 'Raffle near the facility.\n\nSecond paragraph.', createdAt: 1, updatedAt: 2, items: [], ...change });

describe('saving a scenario', () => {
  it('names a scenario for its kind when it has no name, and tells when nothing has changed', () => {
    const scenario = { ...BLANK_SCENARIO, category: 'events', situation: 'planned-event', factors: ['event'], notes: '  note  ' };
    expect(savedInput(scenario, '  ')).toEqual({ title: 'Events and marketing, A planned event', category: 'events', situation: 'planned-event', factors: ['event'], notes: 'note' });
    expect(savedInput(BLANK_SCENARIO, '').title).toBe('Scenario');
    expect(savedInput(scenario, ' Brand day ').title).toBe('Brand day');
    expect(savedInput(scenario, 'x'.repeat(300)).title).toHaveLength(LIMITS.title);
    const kept = saved();
    expect(scenarioOf(kept)).toEqual({ category: 'events', situation: 'planned-event', factors: ['event', 'alcohol'], notes: 'Raffle near the facility.\n\nSecond paragraph.' });
    expect(sameScenario(kept, scenarioOf(kept), 'Brand day')).toBe(true);
    expect(sameScenario(kept, scenarioOf(kept), 'Brand night')).toBe(false);
    expect(sameScenario(kept, { ...scenarioOf(kept), factors: ['alcohol', 'event'] }, 'Brand day')).toBe(false);
    expect(sameScenario(kept, { ...scenarioOf(kept), situation: '' }, 'Brand day')).toBe(false);
    expect(SAVED_PATH(4)).toBe('/missouri-regulations/scenario/4');
  });

  it('keeps three lists apart and counts what is done in each', () => {
    const items = [item(1, 'practice', 'No alcohol'), item(2, 'documents', 'Metrc log', true), item(3, 'practice', 'Two agents', true)];
    expect(itemsIn(items, 'practice').map((entry) => entry.id)).toEqual([1, 3]);
    expect(listProgress(itemsIn(items, 'practice'))).toBe('1 of 2 done');
    expect(listProgress([])).toBe('0 of 0 done');
    expect(Object.values(LIST_TITLES).map((entry) => entry.title)).toEqual(['Best practice', 'What to document', 'Questions to answer first']);
  });
});

describe('a saved scenario as a Word file', () => {
  const regulations: Regulations = {
    asOf: '', overview: '', citing: '', terms: [], rules: [], ruleSource: null,
    factors: [{ slug: 'event', label: 'An event' }, { slug: 'alcohol', label: 'Alcohol involved' }],
    areas: [
      { slug: 'events', title: 'Events', point: '', basis: '', topics: [{ slug: 'any', title: 'any', point: '', basis: '', notes: [], columns: ['Requirement', 'Source'], checkable: false, rows: [{ id: 1, cells: ['No consumption', '1.100(4)(M)'], doneAt: null, doneBy: '', factors: ['event'], filedBy: '', filedAt: null }] }] },
      { slug: 'clocks', title: 'Deadlines', point: '', basis: '', topics: [{ slug: 'clocks-that-start-when-something-happens', title: 'clocks', point: '', basis: '', notes: [], columns: ['When', 'What', 'Time', 'Source'], checkable: false, rows: [{ id: 2, cells: ['An injury', 'Notify DCR', '24 hours', '1.100(6)(E)'], doneAt: null, doneBy: '', factors: ['event'], filedBy: '', filedAt: null }] }] },
    ],
  };
  const rules = [{ number: '1.100', title: 'Facilities', purpose: '', authority: '', page: 1, sourceUrl: '', sourceNote: '', blocks: [{ id: 9, level: 1, cite: '19 CSR 100-1.100(9)', kind: 'text' as const, text: 'A raffle at the facility.', page: 1 }] }];
  const kept = saved({ items: [item(1, 'practice', 'No alcohol at all'), item(2, 'questions', 'Who runs the raffle?', true)] });
  const outline = scenarioOutline(kept, scenarioSheet(regulations, rules, scenarioOf(kept)), regulations.factors, 'Name of gm', NOON);

  it('carries the name, the situation, what is present, the three lists and the sheet', () => {
    expect(outline).toMatchObject({ title: 'Brand day', kindLine: 'Scenario: Events and marketing, A planned event', goal: ['Raffle near the facility.', 'Second paragraph.'], preparedBy: 'Name of gm', preparedOn: 'December 21, 2026', people: [], tasks: [] });
    expect(outline.sections).toEqual([{ heading: 'What is present', paragraphs: ['An event; Alcohol involved'] }]);
    expect(outline.tables.map((table) => [table.heading, table.summary, table.rows.length])).toEqual([
      ['Best practice', '0 of 1 done', 1],
      ['What to document', 'Nothing added yet.', 0],
      ['Questions to answer first', '1 of 1 done', 1],
      ['Rules that apply', '1 rules from 1 areas of the business.', 1],
      ['Deadlines', '1 deadlines could start.', 1],
      ['Questions the rules do not answer', '0 questions.', 0],
      ['Rule text that uses the words of the description', 'Words looked for: raffle, near, facility, second, paragraph.', 1],
    ]);
    expect(outline.tables[2]).toMatchObject({ rows: [['Who runs the raffle?', 'Done December 21, 2026']], muted: [true] });
    expect(outline.tables[3]!.rows).toEqual([['Events', 'No consumption', 'Source: 1.100(4)(M)', 'An event']]);
    for (const table of outline.tables) expect(table.shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 9);
    expect(scenarioOutline(saved({ notes: 'nothing matches here' }), scenarioSheet(regulations, rules, scenarioOf(saved({ notes: 'nothing matches here' }))), regulations.factors, '', NOON).tables.map((table) => table.heading)).not.toContain('Rule text that uses the words of the description');
    expect(scenarioOutline(saved({ factors: [], notes: '' }), scenarioSheet(regulations, rules, BLANK_SCENARIO), regulations.factors, '', NOON).sections[0]!.paragraphs).toEqual(['Nothing ticked.']);
  });

  it('writes a Word file with no People heading', () => {
    const doc = new TextDecoder().decode(unzip(wordDocument(outline, new Uint8Array([1]), '2026-12-21T18:00:00Z')).get('word/document.xml')!);
    for (const words of ['Best practice', 'Questions to answer first', 'Rules that apply', 'No alcohol at all', 'A raffle at the facility.']) expect(doc, words).toContain(`>${words}</w:t>`);
    expect(doc).not.toContain('>People</w:t>');
  });
});

describe('saved scenarios on the server', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let gm: string;
  let owner: string;
  const send = (token: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> => site.signedIn(token, `/api/scenarios${path}`, write(method, body));
  const list = async (token: string): Promise<SavedScenario[]> => (await site.signedIn(token, '/api/scenarios')).json();
  const input = { title: 'Brand day', category: 'events', situation: 'planned-event', factors: ['event', 'alcohol'], notes: 'Raffle' };

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
    for (const name of ['gm', 'owner']) await addAccount(database.db, name, 'correct-horse-battery');
    gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    owner = sessionToken(await site.signIn('owner', 'correct-horse-battery'));
  });

  afterAll(async () => {
    await database.close();
  });

  it('saves a scenario for its owner only', async () => {
    site.now = 1_800_000_000;
    const response = await send(gm, 'POST', '', input);
    expect(response.status).toBe(201);
    const [first] = (await response.json()) as SavedScenario[];
    expect(first).toEqual({ id: first!.id, ...input, createdAt: 1_800_000_000, updatedAt: 1_800_000_000, items: [] });
    expect(await list(owner)).toEqual([]);
    expect((await send(owner, 'PATCH', `/${first!.id}`, { title: 'Taken' })).status).toBe(404);
    expect((await send(owner, 'POST', `/${first!.id}/items`, { list: 'practice', text: 'x' })).status).toBe(404);
    expect((await send(owner, 'DELETE', `/${first!.id}`)).status).toBe(404);
    expect((await send(gm, 'POST', '', { title: 'Bare' })).status).toBe(201);
    expect((await list(gm))[0]).toMatchObject({ title: 'Bare', category: '', situation: '', factors: [], notes: '' });
  });

  it('refuses a scenario without a name, with unknown factors, or with odd kinds', async () => {
    const cases: unknown[] = [{}, { ...input, title: '' }, { ...input, factors: ['nothing'] }, { ...input, factors: ['event', 'event'] }, { ...input, factors: 'event' }, { ...input, category: 'Events!' }, { ...input, situation: 'x'.repeat(41) }, { ...input, notes: 5 }];
    for (const body of cases) expect((await send(gm, 'POST', '', body)).status, JSON.stringify(body)).toBe(400);
  });

  it('changes a scenario, keeps its three lists, and ticks items off', async () => {
    const id = (await list(gm)).find((entry) => entry.title === 'Brand day')!.id;
    site.now = 1_800_000_500;
    expect((await send(gm, 'PATCH', `/${id}`, { factors: ['alcohol'], notes: '' })).ok).toBe(true);
    expect((await list(gm)).find((entry) => entry.id === id)).toMatchObject({ title: 'Brand day', factors: ['alcohol'], notes: '', updatedAt: 1_800_000_500 });
    for (const body of [{}, { title: '' }, { factors: ['nothing'] }]) expect((await send(gm, 'PATCH', `/${id}`, body)).status, JSON.stringify(body)).toBe(400);
    for (const [listName, text] of [['practice', ' No alcohol '], ['documents', 'Metrc log'], ['questions', 'Who runs the raffle?']]) expect((await send(gm, 'POST', `/${id}/items`, { list: listName, text })).ok).toBe(true);
    for (const body of [{ list: 'other', text: 'x' }, { list: 'practice', text: '' }, { list: 'practice' }, { list: 'practice', text: 'x'.repeat(LIMITS.scenarioText + 1) }]) expect((await send(gm, 'POST', `/${id}/items`, body)).status, JSON.stringify(body)).toBe(400);
    const items = (await list(gm)).find((entry) => entry.id === id)!.items;
    expect(items.map((entry) => [entry.list, entry.text, entry.doneAt])).toEqual([['practice', 'No alcohol', null], ['documents', 'Metrc log', null], ['questions', 'Who runs the raffle?', null]]);
    site.now = 1_800_001_000;
    expect((await send(gm, 'PATCH', `/${id}/items/${items[1]!.id}`, { done: true })).ok).toBe(true);
    expect((await list(gm)).find((entry) => entry.id === id)!.items[1]).toMatchObject({ doneAt: 1_800_001_000, text: 'Metrc log' });
    expect((await send(gm, 'PATCH', `/${id}/items/${items[1]!.id}`, { text: 'Metrc log of samples' })).ok).toBe(true);
    expect((await list(gm)).find((entry) => entry.id === id)!.items[1]).toMatchObject({ doneAt: 1_800_001_000, text: 'Metrc log of samples' });
    expect((await send(gm, 'PATCH', `/${id}/items/${items[1]!.id}`, { done: false })).ok).toBe(true);
    expect((await list(gm)).find((entry) => entry.id === id)!.items[1]!.doneAt).toBeNull();
    for (const body of [{}, { done: 'yes' }, { text: '' }]) expect((await send(gm, 'PATCH', `/${id}/items/${items[1]!.id}`, body)).status, JSON.stringify(body)).toBe(400);
    const other = (await list(gm)).find((entry) => entry.title === 'Bare')!.id;
    expect((await send(gm, 'PATCH', `/${other}/items/${items[1]!.id}`, { done: true })).status).toBe(404);
    expect((await send(gm, 'DELETE', `/${other}/items/${items[0]!.id}`)).status).toBe(404);
    expect((await send(gm, 'DELETE', `/${id}/items/${items[0]!.id}`)).ok).toBe(true);
    expect((await send(gm, 'DELETE', `/${id}/items/${items[0]!.id}`)).status).toBe(404);
    expect((await list(gm)).find((entry) => entry.id === id)!.items).toHaveLength(2);
  });

  it('finds a scenario and its list items in the workspace search', async () => {
    const found: SearchResult = await (await site.signedIn(gm, '/api/search?q=raffle')).json();
    const id = (await list(gm)).find((entry) => entry.title === 'Brand day')!.id;
    expect(found.hits.filter((hit) => hit.kind === 'scenario').map((hit) => [hit.title, hit.where, hit.open])).toEqual([['Who runs the raffle?', 'Questions to answer first in Brand day', `/missouri-regulations/scenario/${id}`]]);
    expect(((await (await site.signedIn(owner, '/api/search?q=raffle')).json()) as SearchResult).hits).toEqual([]);
    expect(((await (await site.signedIn(owner, '/api/search?q=brand')).json()) as SearchResult).hits.filter((hit) => hit.kind === 'scenario')).toEqual([]);
    expect(((await (await site.signedIn(gm, '/api/search?q=brand')).json()) as SearchResult).hits.filter((hit) => hit.kind === 'scenario').map((hit) => [hit.title, hit.where])).toEqual([['Brand day', 'Scenario']]);
  });

  it('stops at the limits, and deletes a scenario with its lists', async () => {
    const id = (await list(gm)).find((entry) => entry.title === 'Brand day')!.id;
    const rows = Array.from({ length: LIMITS.scenarioItems - 2 }, (_, index) => `(${id}, 'practice', 'Filler ${index}', 1)`);
    await database.db.prepare(`INSERT INTO scenario_items (scenario_id, list, text, created_at) VALUES ${rows.join(', ')}`).run();
    expect((await send(gm, 'POST', `/${id}/items`, { list: 'practice', text: 'One too many' })).status).toBe(409);
    expect((await send(gm, 'DELETE', `/${id}`)).ok).toBe(true);
    expect((await database.db.prepare('SELECT COUNT(*) AS total FROM scenario_items WHERE scenario_id = ?1').bind(id).first<{ total: number }>())!.total).toBe(0);
    expect((await send(gm, 'DELETE', `/${id}`)).status).toBe(404);
    const accountId = (await database.db.prepare("SELECT id FROM accounts WHERE username = 'gm'").first<{ id: number }>())!.id;
    const fill = Array.from({ length: LIMITS.scenariosPerAccount - 1 }, (_, index) => `(${accountId}, 'Filler ${index}', '', '', '', '', 1, 1)`);
    await database.db.prepare(`INSERT INTO scenarios (owner_id, title, category, situation, factors, notes, created_at, updated_at) VALUES ${fill.join(', ')}`).run();
    expect((await send(gm, 'POST', '', input)).status).toBe(409);
  });
});

describe('where saved scenarios show', () => {
  it('saves from the scenario page, opens by its own address, and is listed in the workspace', () => {
    const part = read('web/app/parts/Scenario.tsx');
    expect(part).toContain("navigate(SAVED_PATH(list[0]!.id));");
    expect(part).toContain("const list = await changeScenarios('PATCH', `/${saved.id}`, input);");
    expect(part).toMatch(/\{SCENARIO_LISTS\.map\(\(list\) => \(\s*<ScenarioListPart key=\{list\} saved=\{saved\} list=\{list\} \/>/);
    expect(part).toContain('const name = await downloadScenario(scenarioOutline(saved, scenarioSheet(regulations, rules, scenarioOf(saved)), regulations.factors, me, Math.floor(Date.now() / 1000)));');
    expect(read('web/app/pages/DeskPage.tsx')).toMatch(/case 'scenarios':\s*return <SavedScenarios \/>;/);
    expect(read('web/app/parts/SavedScenarios.tsx')).toContain('<a class="item-title saved-scenario-link" href={SAVED_PATH(saved.id)} target={MAIN_WINDOW}>');
    expect(read('web/app/export/word.ts')).toContain('if (outline.people.length > 0) {');
  });
});
