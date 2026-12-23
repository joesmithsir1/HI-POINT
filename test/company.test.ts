import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CompanyChapter } from '../src/shared/api';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let chapters: CompanyChapter[];

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  const token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  chapters = await (await site.signedIn(token, '/api/company')).json();
});

afterAll(async () => {
  await database.close();
});

const chapter = (slug: string): CompanyChapter => chapters.find((candidate) => candidate.slug === slug)!;

describe('the company profile', () => {
  it('has nine chapters in a fixed order, led by who Hi-Pointe is, each with its point and its facts', () => {
    expect(chapters.map((candidate) => [candidate.slug, candidate.kind, candidate.items.length])).toEqual([
      ['identity', 'facts', 7],
      ['company', 'facts', 7],
      ['history', 'timeline', 15],
      ['store', 'facts', 22],
      ['brands', 'facts', 13],
      ['marketing', 'facts', 11],
      ['reviews', 'facts', 6],
      ['labor', 'facts', 3],
      ['market', 'facts', 4],
    ]);
    for (const candidate of chapters) {
      expect(candidate.point.length).toBeGreaterThan(40);
      expect(candidate.asOf).toMatch(/^2026-(11|12)-[0-9]{2}$/);
    }
  });

  it('puts the history in date order, earliest first', () => {
    expect(chapter('history').items.map((item) => item.label)).toEqual([
      '2019',
      'December 26, 2019',
      'November 27, 2023',
      'January 8, 2024',
      'January 19, 2024',
      'January 26, 2024',
      'February 23, 2024',
      'May 24, 2024',
      'April 2025',
      'May 2025',
      'By August 6, 2026',
      'August 21, 2026',
      'September 19, 2026',
      'October 2 to November 26, 2026',
      'December 5, 2026',
    ]);
  });

  it('keeps the other chapters in their written order', () => {
    expect(chapter('company').items.map((item) => item.label)).toEqual([
      'Legal name',
      'Licenses',
      'Dispensary license number',
      'Stores',
      'House brands',
      'Chief executive',
      'Cultivation site',
    ]);
  });

  it('marks six facts for the opening summary, none of them already in the sentence beside them', () => {
    const headlines = chapters.flatMap((candidate) => candidate.items.filter((item) => item.headline).map((item) => [item.label, item.value]));
    expect(headlines).toEqual([
      ['House brands', 'Three: Lush Gardens, Lush Labs and 1st Smoke'],
      ['Hours', 'Sunday to Wednesday 8 AM to 8 PM. Thursday to Saturday 8 AM to 10 PM'],
      ['Deli counter', 'Flower weighed to order from 1 gram'],
      ['Dispensaries carrying Lush Labs', '14 in Missouri, including Hi-Pointe'],
      ['Google rating', '4.8 stars from 590 reviews, as of December 23, 2026'],
      ['Grows its own flower', 'One of five St. Louis-area retailers that do'],
    ]);
    expect(chapters[0]!.point).toBe('An independent, locally operated dispensary in the Hi-Pointe neighborhood of St. Louis. It is St. Louis-area owned, and it grows, makes and sells its own.');
    expect(chapters[0]!.point).not.toMatch(/licen[sc]e|LLC/i);
    expect(chapter('identity').items.map((item) => item.label)).toEqual(['Independent', 'Ownership', 'Made here', 'Neighborhood', 'Known for', 'The name', 'What it says it cares about']);
  });

  it('attaches each list to the one fact it belongs to, and to no other', () => {
    const withRows = chapters.flatMap((candidate) => candidate.items).filter((item) => item.rows.length > 0);
    expect(withRows.map((item) => [item.label, item.rowsTitle, item.rows.length])).toEqual([
      ['Dispensaries carrying Lush Labs', 'The 14 Missouri dispensaries carrying Lush Labs', 14],
      ['How Lush Labs rosin is made', 'How Lush Labs rosin is made', 6],
      ['Website journal', 'Posts in the website journal', 6],
    ]);
    expect(withRows[0]!.rows[2]).toEqual({ name: 'Hi-Pointe Cannabis', place: 'St. Louis, Missouri', note: 'Concentrates, Pre-Roll, Tincture & Sublingual' });
    expect(new Set(withRows[0]!.rows.map((row) => row.name)).size).toBe(14);
  });

  it('never says where menu, price, promotion or review data came from', () => {
    const text = JSON.stringify(chapters).toLowerCase();
    expect(text).not.toContain('menuiq');
    expect(text).not.toContain('collected');
    for (const item of chapter('reviews').items) expect(item.source).toBe('');
  });

  it('writes every date as Month Day, Year', () => {
    const text = chapters
      .flatMap((candidate) => [candidate.point, ...candidate.items.flatMap((item) => [item.label, item.value, item.detail, item.source, item.rowsTitle])])
      .join('\n');
    expect(text).not.toMatch(/[0-9]{4}-[0-9]{2}-[0-9]{2}/);
    expect(text).not.toMatch(/\b[0-9]{1,2}\/[0-9]{1,2}\/[0-9]{2,4}\b/);
  });

  it('is closed to a signed-out visitor', async () => {
    expect((await site.request('/api/company')).status).toBe(401);
  });
});
