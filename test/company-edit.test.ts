import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LIMITS, type CompanyChapter, type CompanyItem } from '../src/shared/api';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let gm: string;
let owner: string;

async function profile(token = gm): Promise<CompanyChapter[]> {
  return (await site.signedIn(token, '/api/company')).json();
}

async function chapter(slug: string): Promise<CompanyChapter> {
  return (await profile()).find((candidate) => candidate.slug === slug)!;
}

async function item(slug: string, label: string): Promise<CompanyItem> {
  return (await chapter(slug)).items.find((candidate) => candidate.label === label)!;
}

const fact = (change: Record<string, unknown> = {}) => ({ label: 'Hours', value: 'Every day 8 AM to 10 PM', detail: '', source: '', happenedOn: '', ...change });

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  await addAccount(database.db, 'owner', 'correct-horse-battery');
  gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  owner = sessionToken(await site.signIn('owner', 'correct-horse-battery'));
});

afterAll(async () => {
  await database.close();
});

describe('changing a company fact', () => {
  it('saves the new wording for every account, and says who changed it and when', async () => {
    const hours = await item('store', 'Hours');
    site.now += 60;
    const response = await site.signedIn(gm, `/api/company/items/${hours.id}`, write('PATCH', fact({ detail: 'Changed in January 2027.', source: 'Store door sign' })));
    expect(response.status).toBe(200);
    const saved = ((await response.json()) as CompanyChapter[]).find((candidate) => candidate.slug === 'store')!.items.find((candidate) => candidate.id === hours.id)!;
    expect(saved).toMatchObject({
      label: 'Hours',
      value: 'Every day 8 AM to 10 PM',
      detail: 'Changed in January 2027.',
      source: 'Store door sign',
      updatedAt: site.now,
      updatedBy: 'Name of gm',
    });
    const seenByOwner = (await profile(owner)).find((candidate) => candidate.slug === 'store')!.items.find((candidate) => candidate.id === hours.id)!;
    expect(seenByOwner.value).toBe('Every day 8 AM to 10 PM');
    expect((await chapter('store')).items.map((candidate) => candidate.id).indexOf(hours.id)).toBe(3);
  });

  it('keeps the wording it replaced', async () => {
    const hours = await item('store', 'Hours');
    const kept = await database.db
      .prepare("SELECT action, changed_by AS changedBy, before FROM company_changes WHERE target = 'item' AND target_id = ?1 ORDER BY id")
      .bind(hours.id)
      .all<{ action: string; changedBy: string; before: string }>();
    expect(kept.results.map((row) => [row.action, row.changedBy])).toEqual([['edit', 'Name of gm']]);
    expect(JSON.parse(kept.results[0]!.before)).toMatchObject({ label: 'Hours', value: 'Sunday to Wednesday 8 AM to 8 PM. Thursday to Saturday 8 AM to 10 PM', updatedAt: null });
  });

  it.each([
    ['an empty fact', fact({ value: '   ' })],
    ['an empty label', fact({ label: '' })],
    ['a fact that is too long', fact({ value: 'x'.repeat(LIMITS.companyValue + 1) })],
    ['detail that is too long', fact({ detail: 'x'.repeat(LIMITS.companyDetail + 1) })],
    ['a source that is not text', fact({ source: 5 })],
    ['a missing field', { label: 'Hours', value: 'Every day' }],
  ])('refuses %s and changes nothing', async (_name, body) => {
    const before = await item('store', 'Payment');
    const response = await site.signedIn(gm, `/api/company/items/${before.id}`, write('PATCH', body));
    expect(response.status).toBe(400);
    expect(await item('store', 'Payment')).toEqual(before);
  });

  it('needs a real date to move an event in the history', async () => {
    const opened = await item('history', 'February 23, 2024');
    const body = { label: 'February 24, 2024', value: opened.value, detail: opened.detail, source: opened.source };
    expect((await site.signedIn(gm, `/api/company/items/${opened.id}`, write('PATCH', { ...body, happenedOn: '2024-02-30' }))).status).toBe(400);
    expect((await site.signedIn(gm, `/api/company/items/${opened.id}`, write('PATCH', { ...body, happenedOn: '' }))).status).toBe(400);
    expect((await site.signedIn(gm, `/api/company/items/${opened.id}`, write('PATCH', { ...body, happenedOn: '2024-06-01' }))).status).toBe(200);
    const labels = (await chapter('history')).items.map((candidate) => candidate.label);
    expect(labels.indexOf('February 24, 2024')).toBe(labels.indexOf('May 24, 2024') + 1);
  });
});

describe('changing a chapter summary', () => {
  it('saves the new sentence and keeps the old one', async () => {
    const response = await site.signedIn(owner, '/api/company/chapters/brands', write('PATCH', { point: 'Four house brands.' }));
    expect(response.status).toBe(200);
    expect(await chapter('brands')).toMatchObject({ point: 'Four house brands.', updatedBy: 'Name of owner' });
    const kept = await database.db.prepare("SELECT before FROM company_changes WHERE target = 'chapter' ORDER BY id DESC").first<{ before: string }>();
    expect(JSON.parse(kept!.before).point).toMatch(/^Three house brands/);
    expect((await site.signedIn(owner, '/api/company/chapters/brands', write('PATCH', { point: '' }))).status).toBe(400);
    expect((await site.signedIn(owner, '/api/company/chapters/nothing', write('PATCH', { point: 'A sentence.' }))).status).toBe(404);
  });
});

describe('adding a company fact', () => {
  it('puts a new fact at the end of its chapter', async () => {
    const response = await site.signedIn(gm, '/api/company/chapters/brands/items', write('POST', fact({ label: 'Fourth brand', value: 'Launched January 2027' })));
    expect(response.status).toBe(200);
    const brands = await chapter('brands');
    expect(brands.items.at(-1)).toMatchObject({ label: 'Fourth brand', value: 'Launched January 2027', headline: false, rows: [], updatedBy: 'Name of gm' });
    expect(brands.items).toHaveLength(14);
  });

  it('puts a new event into the history by its date', async () => {
    const event = { label: 'March 3, 2025', value: 'A new event.', detail: '', source: '', happenedOn: '2025-03-03' };
    expect((await site.signedIn(gm, '/api/company/chapters/history/items', write('POST', { ...event, happenedOn: '' }))).status).toBe(400);
    expect((await site.signedIn(gm, '/api/company/chapters/history/items', write('POST', event))).status).toBe(200);
    const labels = (await chapter('history')).items.map((candidate) => candidate.label);
    expect(labels.indexOf('March 3, 2025')).toBe(labels.indexOf('April 2025') - 1);
  });
});

describe('removing a company fact', () => {
  it('takes it off the page and keeps it in the database', async () => {
    const before = await item('marketing', 'Ticket to Toke');
    const response = await site.signedIn(gm, `/api/company/items/${before.id}`, write('DELETE'));
    expect(response.status).toBe(200);
    expect((await chapter('marketing')).items.map((candidate) => candidate.label)).not.toContain('Ticket to Toke');
    const row = await database.db.prepare('SELECT value, removed_at AS removedAt FROM company_items WHERE id = ?1').bind(before.id).first<{ value: string; removedAt: number }>();
    expect(row).toEqual({ value: before.value, removedAt: site.now });
    const kept = await database.db.prepare("SELECT action FROM company_changes WHERE target = 'item' AND target_id = ?1").bind(before.id).first<{ action: string }>();
    expect(kept!.action).toBe('remove');
    expect((await site.signedIn(gm, `/api/company/items/${before.id}`, write('PATCH', fact()))).status).toBe(404);
    expect((await site.signedIn(gm, `/api/company/items/${before.id}`, write('DELETE'))).status).toBe(404);
  });
});

describe('who may change company facts', () => {
  it('is nobody signed out, and nobody from another site', async () => {
    const hours = await item('store', 'Hours');
    expect((await site.request(`/api/company/items/${hours.id}`, write('PATCH', fact({ value: 'Never' })))).status).toBe(401);
    const crossSite = await site.signedIn(gm, `/api/company/items/${hours.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.test' },
      body: JSON.stringify(fact({ value: 'Never' })),
    });
    expect(crossSite.status).toBe(403);
    expect((await site.signedIn(gm, '/api/company/items/999999', write('PATCH', fact()))).status).toBe(404);
    expect((await site.signedIn(gm, `/api/company/items/${hours.id}`, write('POST', fact()))).status).toBe(405);
    expect((await item('store', 'Hours')).value).toBe('Every day 8 AM to 10 PM');
  });
});
