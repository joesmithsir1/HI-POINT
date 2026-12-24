import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PASSWORD_HASH_ITERATIONS } from '../src/shared/password';
import { ACCOUNT_FAILURE_LIMIT, ADDRESS_FAILURE_LIMIT, LOCK_SECONDS } from '../src/worker/lockout';
import { handleRequest } from '../src/worker/app';
import { SESSION_SECONDS } from '../src/worker/sessions';
import { countQueries } from './support/counted-database';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, ORIGIN, sessionToken, write, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
let database: LocalDatabase;
let site: TestSite;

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
});

describe('signing in', () => {
  it('accepts the right password and sets a Secure, HttpOnly, SameSite=Strict cookie', async () => {
    const response = await site.signIn('gm', PASSWORD);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ username: 'gm', displayName: 'Name of gm', expiresAt: site.now + SESSION_SECONDS, welcomeDue: false, managesAccounts: false, countsOnly: false });
    const cookie = response.headers.get('Set-Cookie')!;
    expect(cookie).toMatch(/^__Host-hp_session=[A-Za-z0-9_-]{43}; Path=\/; Max-Age=604800; Secure; HttpOnly; SameSite=Strict$/);
  });

  it('treats the username as case-insensitive', async () => {
    expect((await site.signIn('  GM ', PASSWORD)).status).toBe(200);
  });

  it('accepts a full name as the username, however it is capitalized or spaced', async () => {
    await addAccount(database.db, 'pat sample', PASSWORD);
    expect((await site.signIn('Pat Sample', PASSWORD)).status).toBe(200);
    expect((await site.signIn(' PAT  sample ', PASSWORD)).status).toBe(200);
    expect((await site.signIn('Pat Sample', 'not-the-password')).status).toBe(401);
  });

  it('refuses a wrong password and an unknown username with the same answer', async () => {
    const wrongPassword = await site.signIn('gm', 'not-the-password');
    const unknownUser = await site.signIn('nobody', PASSWORD);
    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPassword.headers.get('Set-Cookie')).toBeNull();
    expect(await wrongPassword.text()).toBe(await unknownUser.text());
  });

  it('stores neither the password nor the session token', async () => {
    const token = sessionToken(await site.signIn('gm', PASSWORD));
    const account = await database.db.prepare('SELECT * FROM accounts').first<Record<string, unknown>>();
    const session = await database.db.prepare('SELECT * FROM sessions').first<Record<string, unknown>>();
    expect(JSON.stringify(account)).not.toContain(PASSWORD);
    expect(JSON.stringify(session)).not.toContain(token);
    expect(session!.token_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('refuses a request from another site', async () => {
    const response = await site.request('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.test' },
      body: JSON.stringify({ username: 'gm', password: PASSWORD }),
    });
    expect(response.status).toBe(403);
  });

  it('refuses a body that is not JSON credentials', async () => {
    const form = await site.request('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: ORIGIN },
      body: `username=gm&password=${PASSWORD}`,
    });
    const empty = await site.signIn('gm', '');
    expect(form.status).toBe(400);
    expect(empty.status).toBe(400);
  });

  it('re-hashes a password that was stored with a different iteration count', async () => {
    await addAccount(database.db, 'older', PASSWORD, PASSWORD_HASH_ITERATIONS / 2);
    expect((await site.signIn('older', PASSWORD)).status).toBe(200);
    const row = await database.db.prepare("SELECT password_iterations AS iterations FROM accounts WHERE username = 'older'").first<{ iterations: number }>();
    expect(row!.iterations).toBe(PASSWORD_HASH_ITERATIONS);
    expect((await site.signIn('older', PASSWORD)).status).toBe(200);
    expect((await site.signIn('older', 'not-the-password')).status).toBe(401);
  });
});

describe('lockout', () => {
  it('locks the account after repeated wrong passwords, even for the right password, then unlocks', async () => {
    for (let attempt = 0; attempt < ACCOUNT_FAILURE_LIMIT; attempt += 1) {
      expect((await site.signIn('gm', 'not-the-password')).status).toBe(401);
    }
    const locked = await site.signIn('gm', PASSWORD, '198.51.100.9');
    expect(locked.status).toBe(429);
    expect(await locked.json()).toEqual({ error: 'locked', retryAfterSeconds: LOCK_SECONDS });
    expect(locked.headers.get('Retry-After')).toBe(String(LOCK_SECONDS));

    site.now += LOCK_SECONDS - 1;
    expect((await site.signIn('gm', PASSWORD, '198.51.100.9')).status).toBe(429);
    site.now += 1;
    expect((await site.signIn('gm', PASSWORD, '198.51.100.9')).status).toBe(200);
  });

  it('locks an unknown username the same way as a real one', async () => {
    for (let attempt = 0; attempt < ACCOUNT_FAILURE_LIMIT; attempt += 1) {
      expect((await site.signIn('nobody', 'guess')).status).toBe(401);
    }
    expect((await site.signIn('nobody', 'guess')).status).toBe(429);
  });

  it('locks the address after wrong passwords spread across usernames, and leaves other addresses alone', async () => {
    for (let attempt = 0; attempt < ADDRESS_FAILURE_LIMIT; attempt += 1) {
      expect((await site.signIn(`guess${attempt}`, 'guess', '192.0.2.44')).status).toBe(401);
    }
    expect((await site.signIn('gm', PASSWORD, '192.0.2.44')).status).toBe(429);
    expect((await site.signIn('gm', PASSWORD, '192.0.2.45')).status).toBe(200);
  });

  it('starts the count again after a successful sign-in', async () => {
    for (let round = 0; round < 3; round += 1) {
      for (let attempt = 0; attempt < ACCOUNT_FAILURE_LIMIT - 1; attempt += 1) {
        expect((await site.signIn('gm', 'not-the-password')).status).toBe(401);
      }
      expect((await site.signIn('gm', PASSWORD)).status).toBe(200);
    }
  });

  it('does not count attempts from a locked address against the account it names', async () => {
    for (let i = 0; i < ADDRESS_FAILURE_LIMIT; i += 1) await site.signIn(`nobody-${i}`, 'wrong-password-here', '198.51.100.7');
    for (let i = 0; i < ACCOUNT_FAILURE_LIMIT; i += 1) expect((await site.signIn('gm', 'wrong-password-here', '198.51.100.7')).status).toBe(429);
    expect((await site.signIn('gm', PASSWORD, '198.51.100.8')).status).toBe(200);
  });

  it('signs in with two trips to the database, and turns a wrong password away with one', async () => {
    const trips = async (password: string): Promise<number> => {
      const counted = countQueries(database.db);
      await handleRequest(new Request(`${ORIGIN}/api/session`, write('POST', { username: 'gm', password })), { ...site.env, DB: counted.db }, () => site.now);
      return counted.queries();
    };
    expect(await trips('wrong-password-here')).toBe(1);
    expect(await trips(PASSWORD)).toBe(2);
  });

  it('does not count successful sign-ins against the address', async () => {
    for (let attempt = 0; attempt < ADDRESS_FAILURE_LIMIT + 5; attempt += 1) {
      expect((await site.signIn('gm', PASSWORD)).status).toBe(200);
    }
  });

  it('forgets old wrong passwords once the window has passed', async () => {
    for (let attempt = 0; attempt < ACCOUNT_FAILURE_LIMIT - 1; attempt += 1) {
      await site.signIn('gm', 'not-the-password');
    }
    site.now += LOCK_SECONDS;
    expect((await site.signIn('gm', 'not-the-password')).status).toBe(401);
    expect((await site.signIn('gm', PASSWORD)).status).toBe(200);
  });
});

describe('sessions', () => {
  it('reports the signed-in account', async () => {
    const token = sessionToken(await site.signIn('gm', PASSWORD));
    const response = await site.signedIn(token, '/api/session');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ username: 'gm', displayName: 'Name of gm', expiresAt: site.now + SESSION_SECONDS, welcomeDue: false, managesAccounts: false, countsOnly: false });
  });

  it('expires', async () => {
    const token = sessionToken(await site.signIn('gm', PASSWORD));
    site.now += SESSION_SECONDS - 1;
    expect((await site.signedIn(token, '/api/session')).status).toBe(200);
    site.now += 1;
    expect((await site.signedIn(token, '/api/session')).status).toBe(401);
    expect((await site.signedIn(token, '/')).status).toBe(302);
  });

  it('ends on sign-out, so the old cookie stops working', async () => {
    const token = sessionToken(await site.signIn('gm', PASSWORD));
    const signOut = await site.signedIn(token, '/api/session', { method: 'DELETE', headers: { Origin: ORIGIN } });
    expect(signOut.status).toBe(204);
    expect(signOut.headers.get('Set-Cookie')).toContain('Max-Age=0');
    expect((await site.signedIn(token, '/api/session')).status).toBe(401);
  });

  it('rejects a made-up token', async () => {
    expect((await site.signedIn('A'.repeat(43), '/api/session')).status).toBe(401);
  });

  it('ends when the account is removed', async () => {
    const token = sessionToken(await site.signIn('gm', PASSWORD));
    await database.db.prepare("DELETE FROM accounts WHERE username = 'gm'").run();
    expect((await site.signedIn(token, '/api/session')).status).toBe(401);
  });
});
