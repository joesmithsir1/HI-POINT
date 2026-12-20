import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Regulations } from '../src/shared/api';
import {
  areaCountText,
  areaPath,
  doneCount,
  entriesText,
  entryCount,
  foundCount,
  located,
  pieces,
  pinDetail,
  searchRegulations,
  topicPath,
  topicTitle,
  wordsOf,
} from '../web/app/regulations/search';
import { matchRoute } from '../web/app/sections';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
let database: LocalDatabase;
let site: TestSite;
let gm: string;
let regulations: Regulations;

async function read(): Promise<Regulations> {
  const response = await site.signedIn(gm, '/api/regulations');
  expect(response.status).toBe(200);
  return response.json();
}

const area = (slug: string) => regulations.areas.find((candidate) => candidate.slug === slug)!;
const topic = (areaSlug: string, slug: string) => area(areaSlug).topics.find((candidate) => candidate.slug === slug)!;
const everyText = (): string =>
  JSON.stringify([regulations.overview, regulations.citing, regulations.terms, regulations.areas]);

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', PASSWORD);
  gm = sessionToken(await site.signIn('gm', PASSWORD));
  regulations = await read();
});

afterAll(async () => {
  await database.close();
});

describe('the regulations', () => {
  it('are not served without signing in', async () => {
    expect((await site.request('/api/regulations')).status).toBe(401);
  });

  it('are organized by area of the business, the operating areas first', () => {
    expect(regulations.areas.map((entry) => entry.title)).toEqual([
      'Dispensary operations',
      'Cultivation',
      'Manufacturing',
      'Packaging, labeling and product design',
      'Advertising and marketing',
      'Promotions, discounts and free product',
      'Events and consumption',
      'Community involvement',
      'Partnerships between companies',
      'Local government authority and taxes',
      'Notification and response deadlines',
      'Changes in 2026 and pending rules',
      'Questions the rules do not answer',
      'Differences from Illinois',
    ]);
    expect(regulations.asOf).toBe('2026-12-18');
    expect(regulations.overview.startsWith('Missouri regulates cannabis through its state constitution (Article XIV)')).toBe(true);
  });

  it('carry every subcategory and every entry of each area', () => {
    expect(regulations.areas.map((entry) => entry.topics.length)).toEqual([2, 1, 1, 1, 6, 4, 2, 2, 3, 1, 2, 2, 1, 1]);
    expect(regulations.areas.map(entryCount)).toEqual([19, 9, 7, 9, 26, 33, 14, 11, 31, 8, 33, 10, 9, 6]);
    expect(regulations.areas.reduce((total, entry) => total + entryCount(entry), 0)).toBe(225);
    expect(area('advertising-and-marketing').topics.map((entry) => entry.title)).toEqual([
      'What counts as advertising',
      'Prohibited content — 19 CSR 100-1.100(5)(B)',
      'Other advertising and signage requirements',
      'Not restricted by the state advertising rule',
      'Radio, television, print and digital media',
      "The alcohol comparison that limits Missouri's advertising rules",
    ]);
    expect(area('notification-and-response-deadlines').topics.map((entry) => [entry.title, entry.rows.length])).toEqual([
      ['Clocks that start when something happens', 28],
      ['Recurring cycles', 5],
    ]);
  });

  it('give every entry one cell for each column, a subject and a number of its own', () => {
    const ids = new Set<number>();
    for (const entry of regulations.areas) {
      expect(entry.point).not.toBe('');
      expect(new Set(entry.topics.map((candidate) => candidate.slug)).size).toBe(entry.topics.length);
      for (const candidate of entry.topics) {
        expect(candidate.columns.length).toBeGreaterThanOrEqual(2);
        expect(matchRoute(topicPath(entry, candidate))).toMatchObject({ kind: 'section', section: { id: 'missouri-regulations' } });
        for (const row of candidate.rows) {
          expect(row.cells).toHaveLength(candidate.columns.length);
          expect(row.cells[0]!.trim()).not.toBe('');
          expect(row.doneAt).toBeNull();
          ids.add(row.id);
        }
      }
    }
    expect(ids.size).toBe(225);
  });

  it('carry a rule as written, with its source', () => {
    const limits = topic('dispensary-operations', 'limits-and-requirements');
    expect(limits.columns).toEqual(['Subject', 'Rule', 'Source']);
    expect(limits.rows[0]!.cells).toEqual([
      'Purchase limit (adult use)',
      '3 ounces of flower per transaction. 1 ounce equals 8 grams of concentrate or 800 mg of THC in infused products, so 3 ounces equals 24 grams of concentrate or 2,400 mg of THC.',
      '1.040(4)(A); 1.010(26); 1.180(2)(C)',
    ]);
    const clocks = topic('notification-and-response-deadlines', 'clocks-that-start-when-something-happens');
    expect(clocks.columns).toEqual(['When this happens', 'What has to happen', 'Time limit', 'Source']);
    expect(clocks.rows[0]!.cells).toEqual(['Theft or attempted theft of product is discovered', 'Notify DCR', '24 hours', '1.100(6)(F)']);
    expect(topic('advertising-and-marketing', 'radio-television-print-and-digital-media').point).toContain('subject only to the four content prohibitions');
    expect(topic('advertising-and-marketing', 'radio-television-print-and-digital-media').notes[0]!.startsWith('Federal schedule status.')).toBe(true);
    expect(area('cultivation').basis.startsWith('Established from Art. XIV §2.2(3)')).toBe(true);
  });

  it('keep the paragraphs inside one cell apart', () => {
    const formats = topic('events-and-consumption', 'event-formats-and-what-the-rules-allow');
    expect(formats.rows[0]!.cells[1]!.split('\n')).toHaveLength(3);
    expect(formats.rows[0]!.cells[1]).toContain('under the conditions in Promotions, discounts and free product and the DCR requirements for any event.');
  });

  it('define the terms used in citations', () => {
    expect(regulations.terms).toHaveLength(14);
    expect(regulations.terms[0]).toEqual({
      term: 'Article XIV',
      meaning: 'Missouri Constitution, Article XIV. Section 1 covers medical use (adopted 2018). Section 2 covers adult use and took effect December 8, 2022.',
      citedAs: 'Art. XIV §2.4(1)(n) = Section 2, subsection 4, subdivision (1), paragraph (n)',
    });
    expect(regulations.citing.startsWith('Every provision here is cited to the constitution, statute, rule or written state guidance')).toBe(true);
  });

  it('read as a page of the site, not as a document, and name no data supplier', () => {
    const text = everyText();
    for (const phrase of ['this document', 'see those sections', 'target markets', 'Appendix', '☐', 'MenuIQ', 'Jushi', 'department named']) {
      expect(text).not.toContain(phrase);
    }
    const questions = area('questions-the-rules-do-not-answer');
    expect(questions.point).toBe('Nine questions are not answered by the constitution, rules or DCR guidance.');
    expect(questions.topics[0]!.columns).toEqual(['Question', 'Why it is open']);
    expect(questions.topics[0]!.rows).toHaveLength(9);
    expect(area('notification-and-response-deadlines').point).toContain('Fixed calendar dates are in Changes in 2026 and pending rules.');
  });
});

describe('marking an open question done', () => {
  const firstQuestion = () => area('questions-the-rules-do-not-answer').topics[0]!.rows[0]!;
  const mark = (id: number, body: unknown, method: 'PATCH' | 'POST' | 'DELETE' = 'PATCH') => site.signedIn(gm, `/api/regulations/rows/${id}`, write(method, body));

  it('is offered only on the open questions', () => {
    const checkable = regulations.areas.flatMap((entry) => entry.topics.filter((candidate) => candidate.checkable).map((candidate) => candidate.title));
    expect(checkable).toEqual(['Questions the rules do not answer']);
  });

  it('records who marked it and when, and can be undone', async () => {
    const id = firstQuestion().id;
    const done = await mark(id, { done: true });
    expect(done.status).toBe(200);
    regulations = await done.json();
    expect(firstQuestion()).toMatchObject({ doneAt: site.now, doneBy: 'Name of gm' });
    expect(doneCount(area('questions-the-rules-do-not-answer').topics[0]!)).toBe(1);
    expect((await read()).areas.at(-2)!.topics[0]!.rows[0]).toMatchObject({ doneAt: site.now, doneBy: 'Name of gm' });

    const undone = await mark(id, { done: false });
    expect(undone.status).toBe(200);
    regulations = await undone.json();
    expect(firstQuestion()).toMatchObject({ doneAt: null, doneBy: '' });
    expect(doneCount(area('questions-the-rules-do-not-answer').topics[0]!)).toBe(0);
  });

  it('refuses a rule that is not a question, a row that does not exist and a request that is not a yes or no', async () => {
    const rule = topic('dispensary-operations', 'limits-and-requirements').rows[0]!.id;
    expect((await mark(rule, { done: true })).status).toBe(404);
    expect((await mark(999999, { done: true })).status).toBe(404);
    expect((await mark(firstQuestion().id, { done: 'yes' })).status).toBe(400);
    expect((await mark(firstQuestion().id, {})).status).toBe(400);
    expect((await mark(firstQuestion().id, { done: true }, 'DELETE')).status).toBe(405);
    expect((await site.signedIn(gm, '/api/regulations/elsewhere', write('PATCH', { done: true }))).status).toBe(404);
    expect((await read()).areas.flatMap((entry) => entry.topics.flatMap((candidate) => candidate.rows)).filter((row) => row.doneAt !== null)).toEqual([]);
  });

  it('refuses a signed-out request and a request from another site', async () => {
    const id = firstQuestion().id;
    expect((await site.request(`/api/regulations/rows/${id}`, write('PATCH', { done: true }))).status).toBe(401);
    const elsewhere = { method: 'PATCH', headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.test' }, body: JSON.stringify({ done: true }) };
    expect((await site.signedIn(gm, `/api/regulations/rows/${id}`, elsewhere)).status).toBe(403);
    expect((await read()).areas.at(-2)!.topics[0]!.rows[0]!.doneAt).toBeNull();
  });
});

describe('finding a rule', () => {
  it('breaks what was typed into separate lower-case words', () => {
    expect(wordsOf('  Delivery   ID delivery ')).toEqual(['delivery', 'id']);
    expect(wordsOf('   ')).toEqual([]);
  });

  it('finds entries by keyword, wherever the word sits in the entry', () => {
    const found = searchRegulations(regulations, 'drive-through');
    expect(found.map((group) => group.area.slug)).toContain('dispensary-operations');
    for (const group of found) {
      for (const row of group.rows) {
        expect(`${group.area.title} ${group.topic.title} ${row.cells.join(' ')}`.toLowerCase()).toContain('drive-through');
      }
    }
    const everyRow = regulations.areas.flatMap((entry) => entry.topics.flatMap((candidate) => candidate.rows));
    expect(foundCount(found)).toBe(everyRow.filter((row) => JSON.stringify(row.cells).toLowerCase().includes('drive-through')).length);
    expect(foundCount(found)).toBeGreaterThan(1);
  });

  it('finds a whole area or subcategory by its name', () => {
    const cultivation = searchRegulations(regulations, 'cultivation').find((group) => group.area.slug === 'cultivation')!;
    expect(cultivation.rows).toHaveLength(9);
    const cycles = searchRegulations(regulations, 'recurring cycles');
    expect(cycles.find((group) => group.topic.slug === 'recurring-cycles')!.rows).toHaveLength(5);
  });

  it('needs every word to be present, and finds nothing for a word that is not there', () => {
    const both = searchRegulations(regulations, 'delivery metrc');
    expect(foundCount(both)).toBeGreaterThan(0);
    expect(foundCount(both)).toBeLessThan(foundCount(searchRegulations(regulations, 'delivery')));
    for (const group of both) {
      for (const row of group.rows) {
        const text = `${group.area.title} ${group.topic.title} ${row.cells.join(' ')}`.toLowerCase();
        expect(text.includes('delivery') && text.includes('metrc')).toBe(true);
      }
    }
    expect(searchRegulations(regulations, 'zeppelin')).toEqual([]);
    expect(searchRegulations(regulations, '')).toEqual([]);
  });

  it('marks the words found, including ones with brackets or dots', () => {
    expect(pieces('Delivery to any address', ['delivery', 'address'])).toEqual([
      { text: 'Delivery', hit: true },
      { text: ' to any ', hit: false },
      { text: 'address', hit: true },
    ]);
    expect(pieces('1.180(2)(C) and 11180', ['1.180(2)'])).toEqual([
      { text: '1.180(2)', hit: true },
      { text: '(C) and 11180', hit: false },
    ]);
    expect(pieces('Nothing here', [])).toEqual([{ text: 'Nothing here', hit: false }]);
  });
});

describe('the address of an area and a subcategory', () => {
  it('opens an area with one subcategory straight to its rules', () => {
    const cultivation = area('cultivation');
    expect(areaPath(cultivation)).toBe('/missouri-regulations/cultivation');
    expect(topicPath(cultivation, cultivation.topics[0]!)).toBe('/missouri-regulations/cultivation');
    expect(located(regulations, ['cultivation'])).toMatchObject({ area: { slug: 'cultivation' }, topic: { slug: 'cultivation' }, missing: false });
    expect(topicTitle(cultivation, cultivation.topics[0]!)).toBe('Cultivation');
    expect(areaCountText(cultivation)).toBe('9 entries');
  });

  it('opens an area with several subcategories to the list, then to one of them', () => {
    const promotions = area('promotions-discounts-and-free-product');
    expect(located(regulations, [promotions.slug])).toMatchObject({ area: { slug: promotions.slug }, topic: null, missing: false });
    expect(topicPath(promotions, promotions.topics[3]!)).toBe('/missouri-regulations/promotions-discounts-and-free-product/customer-data');
    expect(located(regulations, [promotions.slug, 'customer-data'])).toMatchObject({ topic: { title: 'Customer data' }, missing: false });
    expect(topicTitle(promotions, promotions.topics[3]!)).toBe('Promotions, discounts and free product: Customer data');
    expect(areaCountText(promotions)).toBe('33 entries in 4 subcategories');
    expect(entriesText(1)).toBe('1 entry');
  });

  it('reports an address that is not in the regulations', () => {
    expect(located(regulations, [])).toEqual({ area: null, topic: null, missing: false });
    expect(located(regulations, ['nowhere'])).toMatchObject({ area: null, missing: true });
    expect(located(regulations, ['promotions-discounts-and-free-product', 'nowhere'])).toMatchObject({ topic: null, missing: true });
    expect(located(regulations, ['cultivation', 'cultivation'])).toMatchObject({ missing: true });
  });

  it('gives a pin the rule and its source', () => {
    const limits = topic('dispensary-operations', 'limits-and-requirements');
    expect(pinDetail(limits, limits.rows[4]!)).toBe('Rule: At least 1 agent for every 3 customers where product is accessible.\nSource: 1.180(2)(A)3');
  });
});
