import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SessionInfo } from '../src/shared/api';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
let database: LocalDatabase;
let site: TestSite;

async function welcomeDue(token: string): Promise<boolean> {
  return ((await (await site.signedIn(token, '/api/session')).json()) as SessionInfo).welcomeDue;
}

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', PASSWORD);
  await addAccount(database.db, 'owner', PASSWORD);
  await addAccount(database.db, 'builder', PASSWORD);
  await database.db.prepare("UPDATE accounts SET welcome_song = 1 WHERE username IN ('gm', 'owner')").run();
});

afterAll(async () => {
  await database.close();
});

describe('the song on a first sign-in', () => {
  it('is due for an account until that account has heard it, on every device', async () => {
    const first = await site.signIn('gm', PASSWORD);
    const token = sessionToken(first);
    expect(((await first.clone().json()) as SessionInfo).welcomeDue).toBe(true);
    expect(await welcomeDue(token)).toBe(true);

    const played = await site.signedIn(token, '/api/welcome', write('POST', {}));
    expect([played.status, await played.json()]).toEqual([200, { welcomeDue: false }]);
    expect(await welcomeDue(token)).toBe(false);

    const again = await site.signIn('gm', PASSWORD, '203.0.113.9');
    expect(((await again.clone().json()) as SessionInfo).welcomeDue).toBe(false);
    expect(await welcomeDue(sessionToken(again))).toBe(false);
  });

  it('stays due for every other account', async () => {
    expect(await welcomeDue(sessionToken(await site.signIn('owner', PASSWORD)))).toBe(true);
  });

  it('keeps the time it was first heard', async () => {
    const token = sessionToken(await site.signIn('gm', PASSWORD));
    const before = await database.db.prepare("SELECT welcome_played_at AS at FROM accounts WHERE username = 'gm'").first<{ at: number }>();
    site.now += 500;
    await site.signedIn(token, '/api/welcome', write('POST', {}));
    const after = await database.db.prepare("SELECT welcome_played_at AS at FROM accounts WHERE username = 'gm'").first<{ at: number }>();
    expect(before!.at).toBe(1_800_000_000);
    expect(after!.at).toBe(before!.at);
  });

  it('is never due for an account it has not been turned on for, and marking it does nothing there', async () => {
    const first = await site.signIn('builder', PASSWORD);
    const token = sessionToken(first);
    expect(((await first.clone().json()) as SessionInfo).welcomeDue).toBe(false);
    expect(await welcomeDue(token)).toBe(false);
    await site.signedIn(token, '/api/welcome', write('POST', {}));
    const row = await database.db.prepare("SELECT welcome_played_at AS at FROM accounts WHERE username = 'builder'").first<{ at: number | null }>();
    expect(row!.at).toBeNull();
  });

  it('cannot be marked from another site or without signing in', async () => {
    const token = sessionToken(await site.signIn('owner', PASSWORD));
    const crossSite = await site.signedIn(token, '/api/welcome', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.test' }, body: '{}' });
    expect(crossSite.status).toBe(403);
    expect((await site.request('/api/welcome', write('POST', {}))).status).toBe(401);
    expect(await welcomeDue(token)).toBe(true);
  });
});
