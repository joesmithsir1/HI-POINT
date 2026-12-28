import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { CustomerReviews, StoreVoice } from '../src/shared/api';
import { barWidth, largestShare, mentionsText, negativeShare, negativeText, shareText, voiceOf } from '../web/app/customer-reviews';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let report: CustomerReviews;

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const store = (name: string): StoreVoice => report.stores.find((candidate) => candidate.name === name)!;
const STAFF_NAMES = /\b(Tomi|Alex|Ryan|Michael|Halley|Margaret|Chloe|Cameron|Scott|Cione)\b/i;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  const token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  report = await (await site.signedIn(token, '/api/customer-reviews')).json();
});

afterAll(async () => {
  await database.close();
});

describe('what customers say in reviews', () => {
  it('requires signing in', async () => {
    expect((await site.request('/api/customer-reviews')).status).toBe(401);
  });

  it('covers Hi-Pointe and its five competitors, Hi-Pointe first then nearest first, through November 8, 2026', () => {
    expect(report.throughOn).toBe('2026-11-08');
    expect(report.stores.map((candidate) => [candidate.name, candidate.isHiPointe, candidate.reviewsRead, candidate.positive, candidate.negative, candidate.namingStaff])).toEqual([
      ['Hi-Pointe Cannabis', true, 198, 189, 9, 67],
      ['CODES (Hampton Avenue)', false, 1827, 1761, 64, 632],
      ['Kind Goods (Hampton Avenue)', false, 343, 322, 21, 93],
      ['Good Day Farm (Clayton)', false, 192, 189, 3, 69],
      ['Key Missouri (Richmond Heights)', false, 85, 71, 14, 20],
      ['Good Day Farm (Central West End)', false, 156, 136, 20, 38],
    ]);
    expect(report.reviewsRead).toBe(2801);
    for (const candidate of report.stores) expect(candidate.positive + candidate.negative, candidate.name).toBeLessThanOrEqual(candidate.reviewsRead);
  });

  it('states what each store is praised for most and complained about most', () => {
    expect(report.stores.map((candidate) => [candidate.praisedMost, candidate.complainedMost])).toEqual([
      ['Staff and service', 'Price and deals'],
      ['Staff and service', 'Price and deals'],
      ['Staff and service', 'Price and deals'],
      ['Staff and service', 'Staff and service'],
      ['Staff and service', 'Staff and service'],
      ['Staff and service', 'Price and deals'],
    ]);
    for (const candidate of report.stores) expect(candidate.lead.length, candidate.name).toBeGreaterThan(60);
  });

  it('carries the counted subjects for each store', () => {
    const counted = (name: string): Array<[string, string, number]> => [
      ...store(name).praise.filter((point) => point.mentions !== null).map((point): [string, string, number] => ['praise', point.subject, point.mentions!]),
      ...store(name).complaints.filter((point) => point.mentions !== null).map((point): [string, string, number] => ['complaint', point.subject, point.mentions!]),
    ];
    expect(counted('Hi-Pointe Cannabis')).toEqual([['praise', 'Staff and service', 77]]);
    expect(counted('CODES (Hampton Avenue)')).toEqual([
      ['praise', 'Staff and service', 457],
      ['complaint', 'Price and deals', 27],
      ['complaint', 'Change of owner', 9],
    ]);
    expect(counted('Kind Goods (Hampton Avenue)')).toEqual([['praise', 'Price and deals', 65]]);
    expect(counted('Good Day Farm (Clayton)')).toEqual([['praise', 'Staff and service', 67]]);
    expect(counted('Good Day Farm (Central West End)')).toEqual([
      ['praise', 'Staff and service', 56],
      ['complaint', 'Vehicles booted or towed', 9],
    ]);
    expect(counted('Key Missouri (Richmond Heights)')).toEqual([['praise', 'Staff and service', 21]]);
    expect(store('CODES (Hampton Avenue)').complaints[2]!.detail).toContain('36 reviews mention Good Day Farm taking over');
    expect(store('Hi-Pointe Cannabis').complaints[0]!.detail).toBe('Reviewers call Hi-Pointe the most expensive store in town, by $80 to $160 an ounce.');
  });

  it('gives every store praise and complaints, each with examples', () => {
    for (const candidate of report.stores) {
      expect(candidate.praise.length, candidate.name).toBeGreaterThanOrEqual(2);
      expect(candidate.complaints.length, candidate.name).toBeGreaterThanOrEqual(2);
      expect(candidate.praiseExamples.length, candidate.name).toBeGreaterThanOrEqual(1);
      expect(candidate.complaintExamples.length, candidate.name).toBeGreaterThanOrEqual(2);
    }
    expect(report.stores.map((candidate) => [candidate.praiseExamples.length, candidate.complaintExamples.length])).toEqual([[2, 2], [1, 2], [2, 2], [2, 2], [2, 2], [2, 2]]);
    expect(store('Hi-Pointe Cannabis').complaintExamples.map((example) => example.excerpt)).toEqual(['The MOST EXPENSIVE dispensary in town!', 'Bought an ounce. Mostly stems.']);
    expect(store('Good Day Farm (Central West End)').complaintExamples[0]!.excerpt).toBe("I'm going to Luxury leaf instead.");
  });

  it('names no staff member anywhere, in praise or in complaints', () => {
    expect(JSON.stringify(report)).not.toMatch(STAFF_NAMES);
    expect(read('migrations/0042_customer_reviews_november_8_2026.sql')).not.toMatch(STAFF_NAMES);
  });

  it('keeps every excerpt from a review short, and writes the rest as a plain summary', () => {
    for (const candidate of report.stores) {
      for (const example of [...candidate.praiseExamples, ...candidate.complaintExamples]) {
        expect(example.excerpt.split(/\s+/).filter((word) => word !== '').length, example.excerpt).toBeLessThan(15);
        expect(example.summary).toMatch(/^A (first-time )?reviewer /);
      }
    }
  });

  it('never says where the reviews were gathered or by whom', () => {
    expect(JSON.stringify(report)).not.toMatch(/MenuIQ|collected|scrap|corpus/i);
  });

  it('lists four things true at every store and five ways the stores differ', () => {
    expect(report.atEveryStore.map((finding) => finding.title)).toEqual([
      'Service earns the five stars at every store',
      'Price is the most common complaint at every store',
      'Online ordering leans negative',
      'Product accuracy draws the sharpest complaints',
    ]);
    expect(report.storeToStore.map((finding) => finding.title)).toEqual(['Price', 'Online ordering', 'Product accuracy', 'Two issues at single stores', 'The fewest and the most complaints']);
  });
});

describe('reading the review figures', () => {
  it('works out the share of reviews that are negative, to one decimal place', () => {
    expect(report.stores.map((candidate) => negativeText(candidate))).toEqual(['9 of 198 (4.5%)', '64 of 1,827 (3.5%)', '21 of 343 (6.1%)', '3 of 192 (1.6%)', '14 of 85 (16.5%)', '20 of 156 (12.8%)']);
    expect(shareText(0)).toBe('0.0%');
    expect(negativeShare(store('CODES (Hampton Avenue)'))).toBeCloseTo(64 / 1827, 12);
    expect(negativeShare({ ...report.stores[0]!, reviewsRead: 0, negative: 0 })).toBe(0);
  });

  it('draws each bar against the store with the largest share', () => {
    const largest = largestShare(report.stores);
    expect(largest).toBeCloseTo(14 / 85, 10);
    expect(report.stores.map((candidate) => barWidth(negativeShare(candidate), largest))).toEqual([28, 21, 37, 9, 100, 78]);
    expect([barWidth(0.0001, largest), barWidth(0.1, 0)]).toEqual([2, 0]);
  });

  it('words a count of mentions by its tone, and says nothing when there is no count', () => {
    expect(mentionsText({ subject: 's', mentions: 77, detail: '' }, 'praise')).toBe('77 positive mentions');
    expect(mentionsText({ subject: 's', mentions: 1, detail: '' }, 'complaint')).toBe('1 negative mention');
    expect(mentionsText({ subject: 's', mentions: null, detail: '' }, 'complaint')).toBe('');
    expect(voiceOf(report.stores, report.stores[4]!.storeId)!.name).toBe('Key Missouri (Richmond Heights)');
    expect(voiceOf(report.stores, 999)).toBeUndefined();
  });
});

describe('the Reviews view', () => {
  const page = read('web/app/pages/ReviewsPage.tsx');
  const part = read('web/app/parts/CustomerVoices.tsx');

  it('opens with the complaint to fix, then one store at a time', () => {
    expect(page.indexOf('<CustomerVoices report={voices} path={path} />')).toBeGreaterThan(-1);
    expect(page.indexOf('<CustomerVoices report={voices} path={path} />')).toBeLessThan(page.indexOf('<StoreReviews key={shown.storeId}'));
    expect(page.indexOf(': <StoreVoicePanel voice={voice} />}')).toBeGreaterThan(-1);
    expect(page.indexOf('<StoreVoicePanel voice={voice} />')).toBeLessThan(page.indexOf('<p class="review-now">'));
    expect(page).toMatch(/<details class="company-more review-history">/);
  });

  it('names each competitor’s weak spot beside its share of negative reviews, and folds the findings away', () => {
    expect(part.indexOf('id="voices-title"')).toBeLessThan(part.indexOf('<ul class="voices-rows">'));
    expect(part.indexOf('<ul class="voices-rows">')).toBeLessThan(part.indexOf('<Findings title="True at every store"'));
    expect(part).toContain('<span style={{ width: `${barWidth(negativeShare(store), largest)}%` }} />');
    expect(part).toContain('<strong class="voices-weak">{weakSpot(store)}</strong>');
    expect(part).toContain('note="Positive is 4 or 5 stars. Negative is 1 to 3 stars."');
    expect(part).toContain('through {through}');
    expect(part).not.toMatch(/MenuIQ/);
  });
});
