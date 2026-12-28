import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Regulations, RuleText } from '../src/shared/api';
import {
  CITY_AREA,
  areaPath,
  citedRules,
  isConstitution,
  doneCount,
  entriesText,
  foundBlockCount,
  foundCount,
  located,
  neighbors,
  paragraphsText,
  pieces,
  pinDetail,
  ruleName,
  rulePath,
  searchRegulations,
  searchRuleText,
  topicPath,
  topicTitle,
  wordsOf,
} from '../web/app/regulations/search';
import { matchRoute } from '../web/app/sections';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, readRules, sessionToken, write, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
let database: LocalDatabase;
let site: TestSite;
let gm: string;
let regulations: Regulations;
let ruleText: RuleText;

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
  ruleText = await readRules(site, gm);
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
      'City of St. Louis',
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
    ]);
    expect(regulations.asOf).toBe('2026-12-18');
    expect(regulations.overview.startsWith('Missouri regulates cannabis through its state constitution (Article XIV)')).toBe(true);
  });

  it('carry every subcategory and every entry of each area', () => {
    expect(regulations.areas.map((entry) => entry.topics.length)).toEqual([6, 2, 1, 1, 1, 6, 4, 2, 2, 3, 1, 2, 2, 1]);
    const entries = (entry: (typeof regulations.areas)[number]): number => entry.topics.reduce((total, topic) => total + topic.rows.length, 0);
    expect(regulations.areas.map(entries)).toEqual([36, 19, 9, 7, 9, 26, 34, 14, 11, 31, 8, 33, 10, 11]);
    expect(regulations.areas.reduce((total, entry) => total + entries(entry), 0)).toBe(258);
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
    expect(ids.size).toBe(258);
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
    expect(regulations.terms).toHaveLength(13);
    expect(regulations.terms[0]).toEqual({
      term: 'Article XIV',
      meaning: 'Missouri Constitution, Article XIV. Section 1 covers medical use (adopted 2018). Section 2 covers adult use and took effect December 8, 2022.',
      citedAs: 'Art. XIV §2.4(1)(n) = Section 2, subsection 4, subdivision (1), paragraph (n)',
    });
    expect(regulations.terms.find((entry) => entry.term === 'Agent ID')).toEqual({
      term: 'Agent ID',
      meaning: 'The DCR identification card every employee, contractor and volunteer must hold before working at a facility. Holders must be 21 or older, except individuals who held an agent ID before July 30, 2023.',
      citedAs: '1.070(2)(A)–(B)',
    });
    expect(regulations.citing).toBe(
      'Every provision here is cited to the constitution, statute, rule or written state guidance it comes from. Guidance documents explain how the Division of Cannabis Regulation applies its rules; they are not rules themselves.',
    );
  });

  it('read as a page of the site, not as a document, and name no data supplier', () => {
    const text = everyText();
    for (const phrase of ['this document', 'see those sections', 'target markets', 'Appendix', '☐', 'MenuIQ', 'Jushi', 'department named', 'Illinois', 'CRTA', 'Kansas City']) {
      expect(text).not.toContain(phrase);
    }
    const questions = area('questions-the-rules-do-not-answer');
    expect(questions.point).toBe('Eleven questions are not answered by the constitution, rules or DCR guidance.');
    expect(questions.topics[0]!.columns).toEqual(['Question', 'Why it is open']);
    expect(questions.topics[0]!.rows).toHaveLength(11);
    expect(regulations.overview).toContain('The result is a market that keeps tight control over where product changes hands');
    expect(area('notification-and-response-deadlines').point).toContain('Fixed calendar dates are in Changes in 2026 and pending rules.');
  });
});

describe('the corrections of December 20, 2026', () => {
  const cells = (areaSlug: string, topicSlug: string, subject: string) => topic(areaSlug, topicSlug).rows.find((row) => row.cells[0] === subject)!.cells;

  it('state the medical tax, the one local tax and the hemp tax', () => {
    const taxes = 'local-government-authority-and-taxes';
    expect(cells(taxes, taxes, 'State marijuana tax')).toEqual([
      'State marijuana tax',
      '6% of the retail price on adult-use sales; 4% on medical sales. Since November 12, 2026, also charged on intoxicating hemp-derived products (RSMo 195.900).',
      'Art. XIV §1; Art. XIV §2.6(1); Missouri Department of Revenue',
    ]);
    expect(cells(taxes, taxes, 'Local marijuana tax')[1]).toContain('the City of St. Louis is in no county, so only a city tax can apply there.');
    expect(cells('dispensary-operations', 'limits-and-requirements', 'Purchase limit (medical)')[1]).toContain('Medical sales carry a 4% state marijuana tax rather than the 6% adult-use tax (Art. XIV §1).');
    expect(everyText()).not.toContain('exempt from the 6%');
  });

  it('give the published ownership caps, the current cultivation fee and the St. Louis hours ordinance', () => {
    expect(cells('partnerships-between-companies', 'ownership-limits', 'Cap per facility type')[1]).toContain('224 comprehensive and medical dispensary licenses, cap 22; 68 cultivation, cap 6; 91 manufacturing, cap 9');
    expect(cells('cultivation', 'cultivation', 'Annual license fee')[1]).toContain('$28,920.33 per comprehensive cultivation license and $32,099.67 per medical cultivation license');
    expect(cells('dispensary-operations', 'sales-channels-and-formats', 'Hours')).toEqual([
      'Hours',
      'Not set by state rule. The City of St. Louis allows a dispensary to open from 8:00 AM to 10:00 PM, every day (City Code 26.70.040(B)(5), last amended by Ordinance 71897, effective October 11, 2024).',
      '19 CSR 100-1.180; St. Louis Ord. 71897',
    ]);
  });

  it('say an agent must be 21 except one who held a card before the rule took effect', () => {
    expect(cells('dispensary-operations', 'limits-and-requirements', 'Staff')[1]).toBe(
      'Agent ID required before work; all agents 21 or older, except individuals who held an agent ID before July 30, 2023; training within one week of hire, including strain effects, methods of use and onset times, and age and limit verification.',
    );
  });

  it('add the consent question in its place and keep every other entry its own number', () => {
    const data = topic('promotions-discounts-and-free-product', 'customer-data');
    expect(data.point).toContain('consent counts only if the dispensary does not refuse service to customers who decline');
    expect(data.rows).toHaveLength(11);
    expect(data.rows[2]!.cells[0]).toBe('Can a dispensary require consent before a sale, an online order or a delivery?');
    expect(data.rows.map((row) => row.id)).toEqual([94, 95, 226, 96, 97, 98, 99, 100, 101, 102, 103]);
  });

  it('carry eleven open questions, the two new ones last', () => {
    const rows = area('questions-the-rules-do-not-answer').topics[0]!.rows;
    expect(rows.map((row) => row.id)).toEqual([211, 212, 213, 214, 215, 216, 217, 218, 219, 227, 228]);
    expect(rows[2]!.cells[0]).toBe('Do the City of St. Louis or St. Louis County license public consumption areas or same-day restaurant service, permit consumption lounges, or restrict marijuana on liquor-licensed premises?');
    expect(rows[9]!.cells[0]).toBe('How does a dispensary take and deliver an order for a customer who declines written consent?');
    expect(rows[10]!.cells[0]).toContain('Does any Missouri law limit what a cultivator or manufacturer may pay for or provide to a dispensary');
  });
});

describe('the City of St. Louis rules', () => {
  it('are an area of their own, first, with a list to walk the store with', () => {
    const city = regulations.areas[0]!;
    expect([city.slug, city.title]).toEqual([CITY_AREA, 'City of St. Louis']);
    expect(city.topics.map((entry) => [entry.title, entry.rows.length, entry.checkable])).toEqual([
      ['Walk the store', 15, true],
      ['City rules beside state rules', 6, false],
      ['Zoning, sales windows and curbside', 3, false],
      ['Events on city streets and parks', 5, false],
      ['Possession and smoking in the city', 3, false],
      ['What to ask the city', 4, true],
    ]);
    expect(city.basis).toContain('Ask the Zoning Section, 314-622-3666');
    for (const entry of city.topics) {
      for (const row of entry.rows) {
        expect(row.cells.at(-1), row.cells[0]).not.toBe('');
        expect(row.factors, row.cells[0]).toContain('local');
      }
    }
    expect(city.topics[0]!.rows.every((row) => row.cells[1]!.startsWith('City Code 26.70.040'))).toBe(true);
  });

  it('have their own place on the page, apart from the state areas', () => {
    const page = readFileSync(join(ROOT, 'web/app/pages/RegulationsPage.tsx'), 'utf8');
    expect(page).toContain('<Screen id="city" title={city.title}');
    expect(page).toContain('regulations.areas.filter((area) => area !== city)');
  });
});

describe('the rule text', () => {
  const rule = (number: string) => ruleText.rules.find((candidate) => candidate.number === number)!;
  const cited = (cite: string) => ruleText.rules.flatMap((candidate) => candidate.blocks).filter((block) => block.cite === cite);

  it('is not served without signing in', async () => {
    for (const part of [1, 2, 3]) expect((await site.request(`/api/regulations/rules/${part}`)).status).toBe(401);
  });

  it('is sent in three parts of like size that together hold every paragraph once', async () => {
    const sizes: number[] = [];
    for (const part of [1, 2, 3]) sizes.push((await (await site.signedIn(gm, `/api/regulations/rules/${part}`)).text()).length);
    expect(Math.max(...sizes)).toBeLessThan(260_000);
    const stored = await database.db.prepare('SELECT COUNT(*) AS total FROM regulation_rule_blocks').first<{ total: number }>();
    const ids = ruleText.rules.flatMap((entry) => entry.blocks.map((block) => block.id));
    expect(ids).toHaveLength(stored!.total);
    expect(new Set(ids).size).toBe(stored!.total);
    for (const path of ['/api/regulations/rules', '/api/regulations/rules/4', '/api/regulations/rules/0']) expect((await site.signedIn(gm, path)).status).toBe(404);
  });

  it('holds all twenty rules of 19 CSR 100-1 in order, each with its purpose and authority', () => {
    expect(ruleText.rules.filter((entry) => !isConstitution(entry.number)).map((entry) => entry.number)).toEqual(Array.from({ length: 20 }, (_, index) => `1.${String((index + 1) * 10).padStart(3, '0')}`));
    expect(regulations.rules).toEqual(ruleText.rules.map(({ number, title }) => ({ number, title })));
    expect(rule('1.030').title).toBe('Complaints, Inspections, and Investigations');
    expect(rule('1.130').title).toBe('Inventory Control and Seed-to-Sale Tracking');
    expect(rule('1.180')).toMatchObject({
      title: 'Dispensary Facilities',
      page: 40,
      purpose:
        'Under Article XIV, Sections 1 and 2 of the Missouri Constitution, the Department of Health and Senior Services has the authority to regulate and control medical and marijuana facilities and licensees. This rule explains what regulations apply to dispensary facilities and licensees.',
    });
    for (const entry of ruleText.rules.filter((rule) => !isConstitution(rule.number))) {
      expect(entry.purpose).not.toBe('');
      expect(entry.authority).toContain('Article XIV');
      expect([entry.sourceUrl, entry.sourceNote]).toEqual(['', '']);
    }
    expect(regulations.ruleSource).toEqual({
      name: 'Code of State Regulations, 19 CSR 100-1, Missouri Secretary of State',
      publishedOn: '2026-10-31',
      effectiveOn: '2026-11-30',
      url: 'https://www.sos.mo.gov/CMSImages/AdRules/csr/current/19csr/19c100-1.pdf',
    });
  });

  it('carries every paragraph, numbered as the rule numbers it', () => {
    expect(ruleText.rules.filter((entry) => !isConstitution(entry.number)).map((entry) => entry.blocks.length)).toEqual([126, 51, 59, 174, 46, 153, 38, 15, 67, 120, 186, 49, 74, 70, 15, 24, 21, 80, 43, 212]);
    expect(rule('1.010').blocks.filter((block) => block.level === 0)).toHaveLength(99);
    const ids = ruleText.rules.flatMap((entry) => entry.blocks.map((block) => block.id));
    expect(new Set(ids).size).toBe(1623 + 414);
    for (const entry of ruleText.rules.filter((rule) => !isConstitution(rule.number))) {
      const sections = entry.blocks.filter((block) => block.level === 0 && block.cite !== '').map((block) => block.cite);
      expect(sections).toEqual(sections.map((_, index) => `${ruleName(entry.number)}(${index + 1})`));
    }
  });

  it('gives the words of a provision exactly, found by its citation', () => {
    expect(cited('19 CSR 100-1.070(2)(B)').map((block) => block.text)).toEqual([
      '(B) All facility agents must be twenty-one (21) years of age or older. Individuals under twenty-one (21) who possess a facility agent identification card prior to the effective date of this rule may remain facility agents.',
    ]);
    expect(cited('19 CSR 100-1.100(5)(B)4')[0]).toMatchObject({ level: 2, kind: 'text', text: '4. Any statement concerning a brand of marijuana that is inconsistent with any statement on the labeling;' });
    expect(cited('19 CSR 100-1.010(26)')[0]!.text).toBe(
      '(26) “Dried, unprocessed marijuana or its equivalent” means the marijuana flower after it has been cured and trimmed, or its equivalent amount of marijuana concentrate or tetrahydrocannabinol (THC) content. For purposes of purchase and possession limitations, one (1) ounce of dried, unprocessed marijuana is equivalent to eight (8) grams of marijuana concentrate or eight hundred (800) milligrams of THC in infused products.',
    );
    expect(cited('19 CSR 100-1.180(2)(D)2.E')).toHaveLength(1);
    expect(cited('19 CSR 100-1.200(9)(L)1.C.(II)(i)I')).toHaveLength(1);
    expect(cited('19 CSR 100-1.010(49)')[0]!.text).toContain('pursuant to Article XIV, Section 2 of the Missouri Constitution, but shall not include a medical facility or marijuana research facility.');
  });

  it('joins words broken across lines and keeps real hyphens', () => {
    const text = ruleText.rules.flatMap((entry) => entry.blocks.map((block) => block.text)).join('\n');
    for (const word of ['depart-ment', 'twen-ty', 'resi-dency', 'marijuanainfused', 'seedto', 'tosale', ' ,', '  ']) {
      expect(text).not.toContain(word);
    }
    for (const word of ['marijuana-infused', 'seed-to-sale', 'state-wide', 'twenty-four', 'residency', 'CO2;']) {
      expect(text).toContain(word);
    }
  });

  it('marks each table of the rule with its page and leaves its figures out', () => {
    const tables = ruleText.rules.flatMap((entry) => entry.blocks.filter((block) => block.kind === 'table').map((block) => [entry.number, block.page, block.text]));
    expect(tables).toEqual([
      ['1.060', 19, ''],
      ['1.110', 29, ''],
      ['1.110', 29, ''],
      ['1.110', 31, ''],
      ['1.110', 31, ''],
      ['1.110', 32, ''],
    ]);
    const text = JSON.stringify(ruleText);
    for (const figure of ['Abamectin', '71751-41-2', 'Process Lot Weight', '63188']) {
      expect(text).not.toContain(figure);
    }
    expect(rule('1.200').blocks[0]).toMatchObject({ kind: 'note', cite: '' });
  });

  it('is found by keyword, by citation and by the name of a rule', () => {
    const found = searchRuleText(ruleText.rules, 'pneumatic');
    expect(found.map((group) => group.rule.number)).toEqual(['1.180']);
    expect(found[0]!.blocks.map((block) => block.cite)).toEqual(['19 CSR 100-1.180(2)(A)4.A']);
    expect(foundBlockCount(found)).toBe(1);
    expect(searchRuleText(ruleText.rules, '1.070(2)(B)')[0]!.blocks.map((block) => block.cite)).toEqual(['19 CSR 100-1.070(2)(B)']);
    const waste = searchRuleText(ruleText.rules, 'Marijuana Waste Disposal').find((group) => group.rule.number === '1.150')!;
    expect(waste.whole).toBe(true);
    const both = searchRuleText(ruleText.rules, 'agent twenty-one');
    for (const group of both) {
      for (const block of group.blocks) {
        expect(block.text.toLowerCase().includes('agent') && block.text.toLowerCase().includes('twenty-one')).toBe(true);
      }
    }
    expect(foundBlockCount(both)).toBeGreaterThan(0);
    expect(searchRuleText(ruleText.rules, 'zeppelin')).toEqual([]);
    expect(searchRuleText(ruleText.rules, ' ')).toEqual([]);
    expect(paragraphsText(1)).toBe('1 paragraph');
    expect(paragraphsText(3)).toBe('3 paragraphs');
  });

  it('has an address for each rule, and links an area to the rules it cites', () => {
    expect(rulePath('1.180')).toBe('/missouri-regulations/rule-text/1-180');
    expect(matchRoute(rulePath('1.180'))).toMatchObject({ kind: 'section', trail: ['rule-text', '1-180'] });
    expect(located(regulations, ['rule-text', '1-180'])).toMatchObject({ area: null, rule: { number: '1.180', title: 'Dispensary Facilities' }, missing: false });
    expect(located(regulations, ['rule-text'])).toEqual({ area: null, topic: null, rule: null, missing: false });
    expect(located(regulations, ['rule-text', '1-999'])).toMatchObject({ rule: null, missing: true });
    expect(citedRules(area('cultivation'), regulations.rules).map((entry) => entry.number)).toEqual(['art-xiv-2', '1.090', '1.100', '1.130', '1.160']);
    expect(citedRules(area('questions-the-rules-do-not-answer'), regulations.rules).map((entry) => entry.number)).toEqual(['art-xiv-2', '1.050', '1.070', '1.100', '1.140', '1.180', '1.190']);
    expect(neighbors(regulations.rules, '1.010')).toEqual({ previous: { number: 'art-xiv-2', title: 'Marijuana legalization, regulation, and taxation' }, next: { number: '1.020', title: 'Generally Applicable Provisions' } });
    expect(neighbors(regulations.rules, 'art-xiv-1').previous).toBeNull();
    expect(neighbors(regulations.rules, '1.200').next).toBeNull();
    expect(neighbors(regulations.rules, '1.180').previous).toEqual({ number: '1.170', title: 'Manufacturing Facilities' });
  });
});

describe('marking an open question done', () => {
  const firstQuestion = () => area('questions-the-rules-do-not-answer').topics[0]!.rows[0]!;
  const mark = (id: number, body: unknown, method: 'PATCH' | 'POST' | 'DELETE' = 'PATCH') => site.signedIn(gm, `/api/regulations/rows/${id}`, write(method, body));

  it('is offered only on the open questions and the city lists', () => {
    const checkable = regulations.areas.flatMap((entry) => entry.topics.filter((candidate) => candidate.checkable).map((candidate) => candidate.title));
    expect(checkable).toEqual(['Walk the store', 'What to ask the city', 'Questions the rules do not answer']);
  });

  it('records who marked it and when, and can be undone', async () => {
    const id = firstQuestion().id;
    const done = await mark(id, { done: true });
    expect(done.status).toBe(200);
    regulations = await done.json();
    expect(firstQuestion()).toMatchObject({ doneAt: site.now, doneBy: 'Name of gm' });
    expect(doneCount(area('questions-the-rules-do-not-answer').topics[0]!)).toBe(1);
    expect((await read()).areas.at(-1)!.topics[0]!.rows[0]).toMatchObject({ doneAt: site.now, doneBy: 'Name of gm' });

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
    expect((await read()).areas.at(-1)!.topics[0]!.rows[0]!.doneAt).toBeNull();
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
  });

  it('opens an area with several subcategories to the list, then to one of them', () => {
    const promotions = area('promotions-discounts-and-free-product');
    expect(located(regulations, [promotions.slug])).toMatchObject({ area: { slug: promotions.slug }, topic: null, missing: false });
    expect(topicPath(promotions, promotions.topics[3]!)).toBe('/missouri-regulations/promotions-discounts-and-free-product/customer-data');
    expect(located(regulations, [promotions.slug, 'customer-data'])).toMatchObject({ topic: { title: 'Customer data' }, missing: false });
    expect(topicTitle(promotions, promotions.topics[3]!)).toBe('Promotions, discounts and free product: Customer data');
    expect(entriesText(1)).toBe('1 entry');
  });

  it('reports an address that is not in the regulations', () => {
    expect(located(regulations, [])).toEqual({ area: null, topic: null, rule: null, missing: false });
    expect(located(regulations, ['nowhere'])).toMatchObject({ area: null, missing: true });
    expect(located(regulations, ['promotions-discounts-and-free-product', 'nowhere'])).toMatchObject({ topic: null, missing: true });
    expect(located(regulations, ['cultivation', 'cultivation'])).toMatchObject({ missing: true });
  });

  it('gives a pin the rule and its source', () => {
    const limits = topic('dispensary-operations', 'limits-and-requirements');
    expect(pinDetail(limits, limits.rows[4]!)).toBe('Rule: At least 1 agent for every 3 customers where product is accessible.\nSource: 1.180(2)(A)3');
  });
});
