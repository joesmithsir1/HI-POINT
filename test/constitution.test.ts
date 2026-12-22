import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Regulations, RuleBlock, RuleText } from '../src/shared/api';
import { matchRoute } from '../web/app/sections';
import { blockForCite, citePieces, isConstitution, located, ruleName, rulePath } from '../web/app/regulations/search';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

const block = (id: number, cite: string): RuleBlock => ({ id, level: 1, cite, kind: 'text', text: '', page: 0 });

describe('citing the constitution', () => {
  it('names and addresses each section of Article XIV', () => {
    expect([isConstitution('art-xiv-2'), isConstitution('1.180'), isConstitution('article')]).toEqual([true, false, false]);
    expect(ruleName('art-xiv-2')).toBe('Missouri Constitution, Article XIV, Section 2');
    expect(ruleName('1.180')).toBe('19 CSR 100-1.180');
    expect(rulePath('art-xiv-1')).toBe('/missouri-regulations/rule-text/art-xiv-1');
    expect(matchRoute(rulePath('art-xiv-1'))).toMatchObject({ kind: 'section', trail: ['rule-text', 'art-xiv-1'] });
  });

  it('splits a sentence around each Article XIV citation', () => {
    expect(citePieces('See Art. XIV §2.4(1)(n) and Art. XIV §1, then 19 CSR 100-1.180.')).toEqual([
      { text: 'See ', rule: null, cite: '' },
      { text: 'Art. XIV §2.4(1)(n)', rule: 'art-xiv-2', cite: 'Art. XIV §2.4(1)(n)' },
      { text: ' and ', rule: null, cite: '' },
      { text: 'Art. XIV §1', rule: 'art-xiv-1', cite: 'Art. XIV §1' },
      { text: ', then 19 CSR 100-1.180.', rule: null, cite: '' },
    ]);
    expect(citePieces('No citation here.')).toEqual([{ text: 'No citation here.', rule: null, cite: '' }]);
    expect(citePieces('')).toEqual([]);
  });

  it('opens at the exact paragraph, or the nearest paragraph that contains it', () => {
    const blocks = [block(1, 'Art. XIV §2.4'), block(2, 'Art. XIV §2.4(1)'), block(3, 'Art. XIV §2.4(1)(n)'), block(4, 'Art. XIV §2.4(10)')];
    expect(blockForCite(blocks, 'Art. XIV §2.4(1)(n)')?.id).toBe(3);
    expect(blockForCite(blocks, 'Art. XIV §2.4(1)(n)(2)')?.id).toBe(3);
    expect(blockForCite(blocks, 'Art. XIV §2.4(1)(b)')?.id).toBe(2);
    expect(blockForCite(blocks, 'Art. XIV §2.4(10)')?.id).toBe(4);
    expect(blockForCite(blocks, 'Art. XIV §2.5')).toBeNull();
    expect(blockForCite([block(5, 'Art. XIV §2.1')], 'Art. XIV §2.10(5)')).toBeNull();
  });
});

describe('Article XIV on the site', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let token: string;
  let text: RuleText;
  let regulations: Regulations;

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
    await addAccount(database.db, 'gm', 'correct-horse-battery');
    token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    text = (await (await site.signedIn(token, '/api/regulations/rules')).json()) as RuleText;
    regulations = (await (await site.signedIn(token, '/api/regulations')).json()) as Regulations;
  });

  afterAll(async () => {
    await database.close();
  });

  it('holds both sections in full, before the rules, with their history and official source', () => {
    const sections = text.rules.filter((rule) => isConstitution(rule.number));
    expect(sections.map((rule) => [rule.number, rule.title, rule.authority, rule.blocks.length])).toEqual([
      ['art-xiv-1', 'Right to access medical marijuana', 'Adopted November 6, 2018. Amended November 8, 2022.', 174],
      ['art-xiv-2', 'Marijuana legalization, regulation, and taxation', 'Adopted November 8, 2022.', 240],
    ]);
    expect(sections.map((rule) => rule.purpose.slice(0, 40))).toEqual(['This section is intended to permit state', 'The purpose of this section is to make m']);
    expect(text.rules.slice(0, 2).map((rule) => rule.number)).toEqual(['art-xiv-1', 'art-xiv-2']);
    for (const rule of sections) {
      expect(rule.sourceUrl).toMatch(/^https:\/\/revisor\.mo\.gov\/main\/OneSection\.aspx\?section=XIV/);
      expect(rule.sourceNote).toContain('as published by the Revisor of Missouri, in effect since December 8, 2022');
      expect(rule.blocks.every((entry) => entry.cite === '' || entry.cite.startsWith(`Art. XIV §${rule.number.slice(-1)}.`))).toBe(true);
      expect(rule.blocks.map((entry) => entry.text).join('\n')).not.toMatch(/\u00ad|marijuanainfused|52\.010/);
    }
    const advertising = blockForCite(sections[1]!.blocks, 'Art. XIV §2.4(1)(n)')!;
    expect(advertising.text).toMatch(/^\(n\) Regulate the advertising and promotion of marijuana sales/);
    expect(blockForCite(sections[0]!.blocks, 'Art. XIV §1.2')!.text).toBe('2. Definitions.');
    expect(located(regulations, ['rule-text', 'art-xiv-2'])).toMatchObject({ rule: { number: 'art-xiv-2' }, missing: false });
  });

  it('can open every Article XIV citation on the regulations pages at its own paragraph', () => {
    const sections = new Map(text.rules.filter((rule) => isConstitution(rule.number)).map((rule) => [rule.number, rule.blocks]));
    const written = [
      regulations.overview,
      ...regulations.terms.flatMap((term) => [term.meaning, term.citedAs]),
      ...regulations.areas.flatMap((area) => [area.basis, ...area.topics.flatMap((topic) => [topic.basis, ...topic.notes, ...topic.rows.flatMap((row) => row.cells)])]),
    ];
    const cites = written.flatMap((sentence) => citePieces(sentence).filter((piece) => piece.rule !== null));
    expect(cites.length).toBeGreaterThan(40);
    const unopened = cites.filter((piece) => !sections.has(piece.rule!) || (/§\d+\./.test(piece.cite) && blockForCite(sections.get(piece.rule!)!, piece.cite) === null));
    expect(unopened.map((piece) => piece.cite)).toEqual([]);
  });
});
