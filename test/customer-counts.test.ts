import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CountToday, CustomerCount, CustomerCounts, NewPassword } from '../src/shared/api';
import { inPeriod, mondayOf, outOf, summaryOf, weeksOf } from '../web/app/customer-counts';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, ORIGIN, sessionToken, write, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
const PATH = '/api/customer-counts';
let database: LocalDatabase;
let site: TestSite;
let gm: string;
let counter: string;

const FIRST = { used: 'first', firstVisit: true, bought: 'Edibles', heard: 'Friend or family' };
const send = (token: string, method: 'POST' | 'DELETE', body: unknown): Promise<Response> => site.signedIn(token, PATH, write(method, body));

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  await database.db.prepare('DELETE FROM customer_counts').run();
  site = createSite(database.db);
  site.now = Math.floor(Date.parse('2026-12-24T04:30:00Z') / 1000);
  await addAccount(database.db, 'gm', PASSWORD);
  await database.db.prepare("UPDATE accounts SET manages_accounts = 1 WHERE username = 'gm'").run();
  gm = sessionToken(await site.signIn('gm', PASSWORD));
  await site.signedIn(gm, '/api/password/confirm', write('POST', { currentPassword: PASSWORD }));
  const made = (await (await site.signedIn(gm, '/api/people', write('POST', { username: 'counter', name: 'Counter', countsOnly: true }))).json()) as NewPassword;
  expect(made.people.map((person) => [person.username, person.countsOnly])).toEqual([['counter', true], ['gm', false]]);
  counter = sessionToken(await site.signIn('counter', made.password));
});

afterAll(() => database.close());

describe('the customer count', () => {
  it('counts one person at a time by the Central day, and takes the last one back', async () => {
    expect(await (await send(counter, 'POST', FIRST)).json()).toEqual({ onDate: '2026-12-23', people: 1 });
    expect(await (await send(counter, 'POST', FIRST)).json()).toEqual({ onDate: '2026-12-23', people: 2 });
    expect(await (await send(gm, 'POST', { used: 'over-5', firstVisit: false, bought: '', heard: '' })).json()).toEqual({ onDate: '2026-12-23', people: 3 });
    expect(await (await send(counter, 'DELETE', FIRST)).json()).toEqual({ onDate: '2026-12-23', people: 2 });
    expect((await (await site.signedIn(gm, PATH)).json()) as CustomerCounts).toEqual({
      today: '2026-12-23',
      counts: [
        { onDate: '2026-12-23', ...FIRST, people: 1 },
        { onDate: '2026-12-23', used: 'over-5', firstVisit: false, bought: '', heard: '', people: 1 },
      ],
    });
    await send(counter, 'DELETE', FIRST);
    expect(((await (await send(counter, 'DELETE', FIRST)).json()) as CountToday).people).toBe(1);
  });

  it('refuses answers that are not on the form, and keeps nothing else', async () => {
    for (const body of [{}, { ...FIRST, used: 'never' }, { ...FIRST, firstVisit: 'yes' }, { ...FIRST, bought: 'Anything' }, { ...FIRST, heard: 7 }]) expect((await send(gm, 'POST', body)).status).toBe(400);
    const columns = (await database.db.prepare('PRAGMA table_info(customer_counts)').all<{ name: string }>()).results.map((row) => row.name);
    expect(columns).toEqual(['on_date', 'used', 'first_visit', 'bought', 'heard', 'people']);
    expect((await site.request(PATH)).status).toBe(401);
    expect((await site.signedIn(gm, PATH, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.test' }, body: JSON.stringify(FIRST) })).status).toBe(403);
    expect(ORIGIN).not.toBe('https://elsewhere.test');
  });
});

describe('an account that opens only the count', () => {
  it('is sent to the count from every page and refused everything else', async () => {
    for (const path of ['/', '/competitors', '/workspace', '/customer-groups']) {
      const response = await site.signedIn(counter, path);
      expect([path, response.status, response.headers.get('Location')]).toEqual([path, 302, '/count']);
    }
    expect((await site.signedIn(counter, '/count')).status).toBe(200);
    expect((await site.signedIn(counter, '/api/customer-counts/today')).status).toBe(200);
    expect(((await (await site.signedIn(counter, '/api/session')).json()) as { countsOnly: boolean }).countsOnly).toBe(true);
    for (const path of [PATH, '/api/workspace', '/api/stores', '/api/deals', '/api/people', '/api/accounts', '/api/contacts', '/api/company', '/api/ai/chats', '/api/stores.json', '/api/pictures/1.jpg', '/api//stores']) {
      expect([path, (await site.signedIn(counter, path)).status]).toEqual([path, 403]);
    }
    for (const path of ['/api/pins', '/api/todos', '/api/projects', '/api/people', '/api/workspace/send', '/api/news/refresh', '/count']) {
      expect([path, (await site.signedIn(counter, path, write('POST', {}))).status]).toEqual([path, path === '/count' ? 405 : 403]);
    }
  });

  it('can still change its own password', async () => {
    expect((await site.signedIn(counter, '/api/password/confirm', write('POST', { currentPassword: 'not-this-password' }))).status).toBe(401);
  });
});

describe('what the count shows', () => {
  const row = (onDate: string, used: CustomerCount['used'], firstVisit: boolean, bought: string, heard: string, people: number): CustomerCount => ({ onDate, used, firstVisit, bought, heard, people });
  const rows = [
    row('2026-12-07', 'over-5', false, 'Flower', '', 6),
    row('2026-12-21', 'first', true, 'Edibles', 'An event', 2),
    row('2026-12-22', 'under-1', true, 'Edibles', 'Friend or family', 1),
    row('2026-12-22', 'under-1', false, 'Flower', '', 1),
    row('2026-12-23', '1-to-5', true, '', 'An event', 2),
  ];

  it('adds up who is new, what they bought and how first-time visitors heard, leaving out blank answers', () => {
    const found = summaryOf(rows);
    expect([found.people, found.firstTime, found.newToCannabis, found.firstVisits, found.newAtFirstVisit]).toEqual([12, 2, 4, 5, 3]);
    expect(found.used.map((entry) => [entry.label, entry.people])).toEqual([['This is my first time', 2], ['Less than a year', 2], ['1 to 5 years', 2], ['More than 5 years', 6]]);
    expect(found.bought).toEqual([{ label: 'Flower', people: 1, share: 25 }, { label: 'Edibles', people: 3, share: 75 }]);
    expect(found.heard).toEqual([{ label: 'An event', people: 4, share: 80 }, { label: 'Friend or family', people: 1, share: 20 }]);
    expect([outOf(4, 12), outOf(0, 0)]).toEqual(['33% of the 12 counted', 'None counted yet']);
  });

  it('keeps to the period chosen and lists each week from Monday', () => {
    expect(inPeriod(rows, '7', '2026-12-23').length).toBe(4);
    expect(inPeriod(rows, '30', '2026-12-23').length).toBe(5);
    expect([mondayOf('2026-12-21'), mondayOf('2026-12-27')]).toEqual(['2026-12-21', '2026-12-21']);
    expect(weeksOf(rows, '2026-12-23').map((week) => [week.label, week.people, week.newToCannabis])).toEqual([['Week of December 7, 2026', 6, 0], ['Week of December 14, 2026', 0, 0], ['Week of December 21, 2026', 6, 4]]);
    expect(weeksOf([], '2026-12-23')).toEqual([]);
  });
});
