import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LIMITS, type Fact, type Pin, type Todo, type Workspace } from '../src/shared/api';
import { listFacts } from '../src/worker/facts';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
const PIN = { itemKey: 'fact:licenses-statewide', title: 'Dispensary licenses in Missouri: 238', detail: 'Statewide, as of December 10, 2026', path: '/missouri-market-data' };
let database: LocalDatabase;
let site: TestSite;
let gm: string;
let ceo: string;

beforeAll(async () => {
  database = await openLocalDatabase();
});

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', PASSWORD);
  await addAccount(database.db, 'ceo', PASSWORD);
  gm = sessionToken(await site.signIn('gm', PASSWORD));
  ceo = sessionToken(await site.signIn('ceo', PASSWORD));
});

async function workspace(token: string): Promise<Workspace> {
  return (await site.signedIn(token, '/api/workspace')).json();
}

describe('the Hi-Pointe facts the AI reads', () => {
  it('lists every fact in order, each with a value and its basis', async () => {
    const facts = (await (await listFacts(database.db)).json()) as Fact[];
    expect(facts.length).toBe(56);
    expect(facts[0]).toEqual({
      slug: 'competitors-codes-hampton-avenue-google-rating',
      category: 'Competitors',
      path: '/competitors',
      label: 'Google rating, CODES (Hampton Avenue)',
      value: '4.8 stars',
      basis: '2,107 Google reviews, as of December 19, 2026',
    });
    for (const fact of facts) {
      expect(fact.value).not.toBe('');
      expect(fact.basis).not.toBe('');
      expect(fact.path.startsWith('/')).toBe(true);
    }
    expect(new Set(facts.map((fact) => fact.slug)).size).toBe(facts.length);
  });

  it('names the source of public figures and no source for menu, promotion or competitor figures', async () => {
    const facts = (await (await listFacts(database.db)).json()) as Fact[];
    const bySlug = new Map(facts.map((fact) => [fact.slug, fact.basis]));
    expect(bySlug.get('local-demographics-hi-pointe-residents')).toBe('U.S. Census Bureau, American Community Survey, 2020 to 2024 five-year estimates');
    expect(bySlug.get('local-demographics-hi-pointe-users')).toBe(
      "Estimate from Missouri's 2023 to 2024 past-month use rates in the National Survey on Drug Use and Health. Range 362 to 472",
    );
    expect(bySlug.get('missouri-market-data-licenses-statewide')).toBe('Missouri Division of Cannabis Regulation, Verified Dispensary Map, updated December 10, 2026');
    for (const fact of facts) {
      const named = /Census|Survey|Division|Map/.test(fact.basis);
      expect([fact.slug, named]).toEqual([fact.slug, fact.category === 'Local demographics' || fact.category === 'Missouri market data']);
      expect(fact.basis).not.toMatch(/MenuIQ|Headset|collected|scrap/i);
    }
  });

  it('calls people who buy cannabis consumers', async () => {
    const facts = (await (await listFacts(database.db)).json()) as Fact[];
    expect(facts.find((fact) => fact.slug === 'local-demographics-hi-pointe-users')!.label).toBe('Estimated past-month cannabis consumers in the Hi-Pointe neighborhood');
    expect(facts.find((fact) => fact.slug === 'local-demographics-seven-users')!.label).toBe('Estimated past-month cannabis consumers across the seven areas');
    for (const fact of facts) expect([fact.label, fact.value, fact.basis].join(' ')).not.toMatch(/\busers?\b/i);
  });
});

describe('pins', () => {
  it('are saved once per item, keep their note when pinned again, and can be marked done', async () => {
    const created = await site.signedIn(gm, '/api/pins', write('POST', PIN));
    expect(created.status).toBe(201);
    const pin = (await created.json()) as Pin;
    expect(pin).toMatchObject({ ...PIN, note: '', createdAt: site.now, doneAt: null });

    const noted = (await (await site.signedIn(gm, `/api/pins/${pin.id}`, write('PATCH', { note: 'Ask about this on Monday' }))).json()) as Pin;
    expect(noted.note).toBe('Ask about this on Monday');

    const again = await site.signedIn(gm, '/api/pins', write('POST', { ...PIN, title: 'Dispensary licenses in Missouri: 240' }));
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ id: pin.id, title: 'Dispensary licenses in Missouri: 240', note: 'Ask about this on Monday' });

    site.now += 60;
    const done = (await (await site.signedIn(gm, `/api/pins/${pin.id}`, write('PATCH', { done: true }))).json()) as Pin;
    expect(done).toMatchObject({ doneAt: site.now, note: 'Ask about this on Monday' });
    const reopened = (await (await site.signedIn(gm, `/api/pins/${pin.id}`, write('PATCH', { done: false }))).json()) as Pin;
    expect(reopened.doneAt).toBeNull();

    expect((await workspace(gm)).pins).toHaveLength(1);
    expect((await site.signedIn(gm, `/api/pins/${pin.id}`, write('DELETE'))).status).toBe(204);
    expect((await workspace(gm)).pins).toEqual([]);
  });

  it('belong to one account: another account cannot see, change or remove them', async () => {
    const pin = (await (await site.signedIn(gm, '/api/pins', write('POST', PIN))).json()) as Pin;
    expect((await workspace(ceo)).pins).toEqual([]);
    expect((await site.signedIn(ceo, `/api/pins/${pin.id}`, write('PATCH', { note: 'changed' }))).status).toBe(404);
    expect((await site.signedIn(ceo, `/api/pins/${pin.id}`, write('DELETE'))).status).toBe(404);
    expect((await workspace(gm)).pins[0]).toMatchObject({ id: pin.id, note: '' });

    const same = (await (await site.signedIn(ceo, '/api/pins', write('POST', PIN))).json()) as Pin;
    expect(same.id).not.toBe(pin.id);
  });

  it.each([
    { ...PIN, title: '' },
    { ...PIN, title: 'x'.repeat(LIMITS.title + 1) },
    { ...PIN, path: 'http://elsewhere.test/' },
    { ...PIN, path: 'javascript:alert(1)' },
    { ...PIN, path: 'competitors' },
    { ...PIN, path: '//elsewhere.test/' },
    { ...PIN, itemKey: 5 },
    { title: 'No key' },
  ])('refuse input that is not a valid pin: %j', async (body) => {
    expect((await site.signedIn(gm, '/api/pins', write('POST', body))).status).toBe(400);
    expect((await workspace(gm)).pins).toEqual([]);
  });

  it('accept a secure link to an article as well as a page of the site', async () => {
    const response = await site.signedIn(gm, '/api/pins', write('POST', { ...PIN, itemKey: 'news:1', path: 'https://news.test/article' }));
    expect(response.status).toBe(201);
    expect(((await response.json()) as Pin).path).toBe('https://news.test/article');
  });

  it('refuse a note that is too long and an update with nothing in it', async () => {
    const pin = (await (await site.signedIn(gm, '/api/pins', write('POST', PIN))).json()) as Pin;
    expect((await site.signedIn(gm, `/api/pins/${pin.id}`, write('PATCH', { note: 'x'.repeat(LIMITS.note + 1) }))).status).toBe(400);
    expect((await site.signedIn(gm, `/api/pins/${pin.id}`, write('PATCH', {}))).status).toBe(400);
    expect((await site.signedIn(gm, `/api/pins/${pin.id}`, write('PATCH', { done: 'yes' }))).status).toBe(400);
  });

  it('refuse a write from another site', async () => {
    const response = await site.signedIn(gm, '/api/pins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.test' },
      body: JSON.stringify(PIN),
    });
    expect(response.status).toBe(403);
    expect((await workspace(gm)).pins).toEqual([]);
  });

  it('stop at the limit per account', async () => {
    const statements = Array.from({ length: LIMITS.pinsPerAccount }, (_, index) =>
      database.db
        .prepare("INSERT INTO pins (account_id, item_key, title, detail, path, note, created_at) SELECT id, ?1, 't', '', '/', '', 1 FROM accounts WHERE username = 'gm'")
        .bind(`key-${index}`),
    );
    await database.db.batch(statements);
    expect((await site.signedIn(gm, '/api/pins', write('POST', PIN))).status).toBe(409);
    expect((await site.signedIn(gm, '/api/pins', write('POST', { ...PIN, itemKey: 'key-3' }))).status).toBe(200);
    expect((await site.signedIn(ceo, '/api/pins', write('POST', PIN))).status).toBe(201);
  });

  it('are removed with the account', async () => {
    await site.signedIn(gm, '/api/pins', write('POST', PIN));
    await site.signedIn(gm, '/api/todos', write('POST', { text: 'Call the landlord' }));
    await database.db.prepare("DELETE FROM accounts WHERE username = 'gm'").run();
    const left = await database.db.prepare('SELECT (SELECT COUNT(*) FROM pins) + (SELECT COUNT(*) FROM todos) AS total').first<{ total: number }>();
    expect(left!.total).toBe(0);
  });
});

describe('to-dos', () => {
  it('are added, edited, marked done and removed', async () => {
    const created = await site.signedIn(gm, '/api/todos', write('POST', { text: '  Review Friday promotions  ' }));
    expect(created.status).toBe(201);
    const todo = (await created.json()) as Todo;
    expect(todo).toMatchObject({ text: 'Review Friday promotions', createdAt: site.now, doneAt: null });

    const done = (await (await site.signedIn(gm, `/api/todos/${todo.id}`, write('PATCH', { done: true }))).json()) as Todo;
    expect(done.doneAt).toBe(site.now);
    const edited = (await (await site.signedIn(gm, `/api/todos/${todo.id}`, write('PATCH', { text: 'Review Saturday promotions' }))).json()) as Todo;
    expect(edited).toMatchObject({ text: 'Review Saturday promotions', doneAt: site.now });

    expect((await site.signedIn(gm, `/api/todos/${todo.id}`, write('DELETE'))).status).toBe(204);
    expect((await site.signedIn(gm, `/api/todos/${todo.id}`, write('DELETE'))).status).toBe(404);
    expect((await workspace(gm)).todos).toEqual([]);
  });

  it('belong to one account', async () => {
    const todo = (await (await site.signedIn(gm, '/api/todos', write('POST', { text: 'Private task' }))).json()) as Todo;
    expect((await workspace(ceo)).todos).toEqual([]);
    expect((await site.signedIn(ceo, `/api/todos/${todo.id}`, write('PATCH', { done: true }))).status).toBe(404);
    expect((await site.signedIn(ceo, `/api/todos/${todo.id}`, write('DELETE'))).status).toBe(404);
    expect((await workspace(gm)).todos).toHaveLength(1);
  });

  it.each([{ text: '' }, { text: '   ' }, { text: 'x'.repeat(LIMITS.todoText + 1) }, { text: 7 }, {}])('refuse %j', async (body) => {
    expect((await site.signedIn(gm, '/api/todos', write('POST', body))).status).toBe(400);
  });

  it('refuse a body that is not JSON', async () => {
    const response = await site.signedIn(gm, '/api/todos', { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: 'https://site.test' }, body: 'text=x' });
    expect(response.status).toBe(400);
  });
});
