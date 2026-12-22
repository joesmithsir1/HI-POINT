import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNT_FAILURE_LIMIT } from '../src/worker/lockout';
import { CONFIRMED_SECONDS } from '../src/worker/password-change';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const OLD = 'K7QF-M2XA-9TRD-HW4C';
const NEW = 'a longer phrase of my own';
let database: LocalDatabase;
let site: TestSite;
let token: string;

beforeAll(async () => {
  database = await openLocalDatabase();
});

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', OLD);
  token = sessionToken(await site.signIn('gm', OLD));
});

const confirm = (currentPassword: unknown, withToken = token): Promise<Response> => site.signedIn(withToken, '/api/password/confirm', write('POST', { currentPassword }));
const replace = (newPassword: unknown, withToken = token): Promise<Response> => site.signedIn(withToken, '/api/password', write('POST', { newPassword }));

async function change(currentPassword: unknown, newPassword: unknown): Promise<Response> {
  const confirmed = await confirm(currentPassword);
  return confirmed.ok ? replace(newPassword) : confirmed;
}

describe('changing your own password', () => {
  it('replaces the password, keeps this session and ends the others', async () => {
    const otherDevice = sessionToken(await site.signIn('gm', OLD));
    expect((await change(OLD, NEW)).status).toBe(204);

    expect((await site.signIn('gm', OLD)).status).toBe(401);
    expect((await site.signIn('gm', NEW)).status).toBe(200);
    expect((await site.signedIn(token, '/api/session')).status).toBe(200);
    expect((await site.signedIn(otherDevice, '/api/session')).status).toBe(401);
    const row = await database.db.prepare('SELECT * FROM accounts').first<Record<string, unknown>>();
    expect(JSON.stringify(row)).not.toContain(NEW);
  });

  it('requires the current password', async () => {
    expect((await change('not-the-password', NEW)).status).toBe(401);
    expect((await site.signIn('gm', OLD)).status).toBe(200);
  });

  it.each([
    ['shorter than 12 characters', 'short-pass1'],
    ['longer than 200 characters', 'x'.repeat(201)],
    ['not text', 12345678901234],
  ])('refuses a new password that is %s', async (_reason, newPassword) => {
    expect((await change(OLD, newPassword)).status).toBe(400);
    expect((await site.signIn('gm', OLD)).status).toBe(200);
  });

  it('refuses a new password unless this session has just confirmed the current one', async () => {
    const otherDevice = sessionToken(await site.signIn('gm', OLD));
    expect((await replace(NEW)).status).toBe(403);
    expect((await confirm(OLD, otherDevice)).status).toBe(204);
    expect((await replace(NEW)).status).toBe(403);
    expect((await confirm(OLD)).status).toBe(204);
    site.now += CONFIRMED_SECONDS;
    expect((await replace(NEW)).status).toBe(403);
    expect((await confirm(OLD)).status).toBe(204);
    expect((await replace(NEW)).status).toBe(204);
    expect((await replace('another phrase of my own')).status).toBe(403);
    expect((await site.signIn('gm', NEW)).status).toBe(200);
  });

  it('locks after repeated wrong current passwords', async () => {
    for (let attempt = 0; attempt < ACCOUNT_FAILURE_LIMIT; attempt += 1) {
      expect((await change('not-the-password', NEW)).status).toBe(401);
    }
    expect((await change(OLD, NEW)).status).toBe(429);
    expect((await site.signIn('gm', OLD, '198.51.100.9')).status).toBe(429);
  });

  it('is refused from another site and when signed out', async () => {
    for (const path of ['/api/password/confirm', '/api/password']) {
      const crossSite = await site.signedIn(token, path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.test' },
        body: JSON.stringify({ currentPassword: OLD, newPassword: NEW }),
      });
      expect(crossSite.status).toBe(403);
      expect((await site.request(path, write('POST', { currentPassword: OLD, newPassword: NEW }))).status).toBe(401);
    }
    expect((await site.signIn('gm', OLD)).status).toBe(200);
  });
});
