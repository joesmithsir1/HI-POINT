import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AccountName, NewPassword, Person, ProjectSummary, SessionInfo } from '../src/shared/api';
import { LIMITS } from '../src/shared/api';
import { CONFIRMED_SECONDS } from '../src/worker/password-change';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
let database: LocalDatabase;
let site: TestSite;
let owner: string;
let gm: string;

const confirm = (token: string, password = PASSWORD): Promise<Response> => site.signedIn(token, '/api/password/confirm', write('POST', { currentPassword: password }));
const send = (token: string, method: 'POST' | 'DELETE', path: string, body: unknown = {}): Promise<Response> => site.signedIn(token, path, write(method, body));
const people = async (): Promise<Person[]> => (await site.signedIn(owner, '/api/people')).json();
const idOf = async (username: string): Promise<number> => (await people()).find((person) => person.username === username)!.id;
const add = async (username: string, name: string): Promise<Response> => {
  await confirm(owner);
  return send(owner, 'POST', '/api/people', { username, name });
};

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'owner', PASSWORD);
  await addAccount(database.db, 'gm', PASSWORD);
  await database.db.prepare("UPDATE accounts SET manages_accounts = 1 WHERE username = 'owner'").run();
  owner = sessionToken(await site.signIn('owner', PASSWORD));
  gm = sessionToken(await site.signIn('gm', PASSWORD));
});

afterAll(() => database.close());

describe('people in Settings', () => {
  it('are shown and changed only by an account that manages people', async () => {
    const info = async (token: string): Promise<SessionInfo> => (await site.signedIn(token, '/api/session')).json();
    expect([(await info(owner)).managesAccounts, (await info(gm)).managesAccounts]).toEqual([true, false]);
    expect((await site.request('/api/people')).status).toBe(401);
    expect((await site.signedIn(gm, '/api/people')).status).toBe(403);
    await confirm(gm);
    const id = await idOf('owner');
    expect((await send(gm, 'POST', '/api/people', { username: 'new', name: 'New' })).status).toBe(403);
    expect((await send(gm, 'POST', `/api/people/${id}/password`)).status).toBe(403);
    expect((await send(gm, 'DELETE', `/api/people/${id}`)).status).toBe(403);
    expect((await people()).map((person) => [person.username, person.manages, person.isSelf])).toEqual([
      ['gm', false, false],
      ['owner', true, true],
    ]);
  });

  it('are added only after the manager enters their own password, once for each change', async () => {
    expect((await send(owner, 'POST', '/api/people', { username: 'area manager', name: 'Area Manager' })).status).toBe(403);
    expect((await confirm(owner, 'wrong-password-here')).status).toBe(401);
    expect((await send(owner, 'POST', '/api/people', { username: 'area manager', name: 'Area Manager' })).status).toBe(403);
    await confirm(owner);
    site.now += CONFIRMED_SECONDS;
    expect((await send(owner, 'POST', '/api/people', { username: 'area manager', name: 'Area Manager' })).status).toBe(403);

    const added = await add(' Area  Manager ', 'Area Manager');
    expect(added.status).toBe(201);
    expect(added.headers.get('Cache-Control')).toBe('no-store');
    const answer = (await added.json()) as NewPassword;
    expect(answer.username).toBe('area manager');
    expect(answer.password).toMatch(/^[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){3}$/);
    expect(answer.people.map((person) => person.name)).toContain('Area Manager');
    expect((await send(owner, 'POST', '/api/people', { username: 'ceo', name: 'CEO' })).status).toBe(403);

    const signedIn = await site.signIn('Area Manager', answer.password);
    expect(signedIn.status).toBe(200);
    expect(((await signedIn.json()) as SessionInfo).managesAccounts).toBe(false);
    const stored = await database.db.prepare("SELECT * FROM accounts WHERE username = 'area manager'").first();
    expect(JSON.stringify(stored)).not.toContain(answer.password);
    expect(JSON.stringify(await people())).not.toMatch(/hash|salt/i);
  });

  it('refuses a used, badly formed or unnamed username, and keeps to the limit', async () => {
    expect((await add('GM', 'Someone')).status).toBe(409);
    expect((await add('a', 'Someone')).status).toBe(400);
    expect((await add('someone', ' ')).status).toBe(400);
    const spare = LIMITS.accounts - (await people()).length;
    for (let index = 0; index < spare; index += 1) await addAccount(database.db, `extra ${index}`, PASSWORD, 1000);
    expect((await add('one more', 'One More')).status).toBe(409);
    await database.db.prepare("DELETE FROM accounts WHERE username LIKE 'extra %'").run();
  });

  it('can be given a new password, which ends their sessions and any lock', async () => {
    for (let attempt = 0; attempt < 12; attempt += 1) await site.signIn('gm', 'wrong-password-here', `203.0.113.${attempt + 20}`);
    await confirm(owner);
    const answer = (await (await send(owner, 'POST', `/api/people/${await idOf('gm')}/password`)).json()) as NewPassword;
    expect((await site.signedIn(gm, '/api/session')).status).toBe(401);
    expect((await site.signIn('gm', PASSWORD, '203.0.113.60')).status).toBe(401);
    const again = await site.signIn('gm', answer.password, '203.0.113.61');
    expect(again.status).toBe(200);
    gm = sessionToken(again);
  });

  it('can be removed, and their shared project passes to another member', async () => {
    const made = (await (await site.signedIn(gm, '/api/projects', write('POST', { title: 'Shared', kind: 'project', goal: '' }))).json()) as { id: number };
    const names = (await (await site.signedIn(gm, '/api/accounts')).json()) as AccountName[];
    await site.signedIn(gm, `/api/projects/${made.id}/members`, write('POST', { accountId: names.find((name) => name.name === 'Name of owner')!.id }));
    const id = await idOf('gm');
    expect((await send(owner, 'DELETE', `/api/people/${id}`)).status).toBe(403);
    await confirm(owner);
    expect((await send(owner, 'DELETE', `/api/people/${id}`)).status).toBe(200);
    expect((await people()).map((person) => person.username)).toEqual(['area manager', 'owner']);
    expect((await site.signedIn(gm, '/api/session')).status).toBe(401);
    expect(((await (await site.signedIn(owner, '/api/projects')).json()) as ProjectSummary[]).map((project) => project.title)).toContain('Shared');
  });

  it('an account that manages people cannot be removed or reset here', async () => {
    const id = await idOf('owner');
    await confirm(owner);
    expect((await send(owner, 'DELETE', `/api/people/${id}`)).status).toBe(403);
    expect((await send(owner, 'POST', `/api/people/${id}/password`)).status).toBe(403);
    expect((await send(owner, 'DELETE', '/api/people/999999')).status).toBe(404);
  });

  it('a wrong current password stays on the page and does not leave for the sign-in page', () => {
    const client = readFileSync(new URL('../web/app/api.ts', import.meta.url), 'utf8');
    expect(client).toContain("response.status === 401 && !path.startsWith('/api/password')");
  });
});
