import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { earlierVersion, LOCAL_DATABASE, readingsFrom, readSettings, refusal, timesByPath, withAccount, withDatabase, type Deployment } from '../scripts/live-settings';
import { ROOT } from '../scripts/tools';

const FRESH = `{
  "name": "hi-pointe",
  "main": "src/worker/index.ts",
  "d1_databases": [
    {
      "database_id": "${LOCAL_DATABASE}",
      "preview_database_id": "${LOCAL_DATABASE}"
    }
  ]
}`;

describe('the settings of the live site', () => {
  it('start empty, take the account and the database once each, and can be changed', () => {
    expect(readSettings(FRESH)).toEqual({ accountId: null, databaseId: null });
    const connected = withDatabase(withAccount(FRESH, 'account-one'), 'database-one');
    expect(readSettings(connected)).toEqual({ accountId: 'account-one', databaseId: 'database-one' });
    const moved = withDatabase(withAccount(connected, 'account-two'), 'database-two');
    expect(readSettings(moved)).toEqual({ accountId: 'account-two', databaseId: 'database-two' });
    expect(moved.match(/"account_id"/g)).toHaveLength(1);
    expect(() => JSON.parse(moved) as unknown).not.toThrow();
  });

  it('leave the database on the laptop where it is when the live one is connected', () => {
    const config = withDatabase(readFileSync(join(ROOT, 'wrangler.jsonc'), 'utf8'), 'live-database');
    expect(config).toContain(`"preview_database_id": "${LOCAL_DATABASE}"`);
    expect(config).toContain('"database_id": "live-database"');
  });
});

describe('going back a version', () => {
  const entry = (day: number, version: string, message?: string): Deployment => ({ created_on: `2026-12-${day}T00:00:00Z`, annotations: message === undefined ? {} : { 'workers/message': message }, versions: [{ version_id: version, percentage: 100 }] });

  it('picks the newest published version that is not the current one, in any order', () => {
    expect(earlierVersion([entry(22, 'three', 'Site c'), entry(20, 'one', 'Site a'), entry(21, 'two', 'Site b')])).toBe('two');
    expect(earlierVersion([entry(20, 'one', 'Site a'), entry(21, 'lock'), entry(22, 'three', 'Site c')])).toBe('one');
  });

  it('finds none when only one version was published', () => {
    expect(earlierVersion([entry(20, 'one', 'Site a')])).toBeNull();
    expect(earlierVersion([])).toBeNull();
  });
});

describe('the reported processing times', () => {
  const event = (path: string, outcome: string, cpuTime?: number): string => JSON.stringify({ outcome, cpuTime, event: { request: { url: `https://site.test${path}`, method: 'GET' } } }, null, 2);

  it('are read from the stream, without the search words in an address, and other lines are skipped', () => {
    expect(readingsFrom(`a line of text\n${event('/api/search?q=hi', 'ok', 4)}\n${event('/api/news', 'exceededCpu', 31)}\n{"event":`)).toEqual([
      { path: 'GET /api/search', outcome: 'ok', cpuMs: 4 },
      { path: 'GET /api/news', outcome: 'exceededCpu', cpuMs: 31 },
    ]);
    expect(readingsFrom(event('/', 'ok'))).toEqual([{ path: 'GET /', outcome: 'ok', cpuMs: null }]);
  });
});

describe('what is shown when Cloudflare refuses', () => {
  it('is one instruction for an email address that is not verified', () => {
    const text = refusal('Uploaded hi-pointe\n\nX [ERROR] A request failed.\n\n  You need to verify your email address to use Workers. [code: 10034]\n');
    expect(text).toContain('Send verification email');
    expect(text).not.toContain('[ERROR]');
  });

  it('is the error alone for anything else, and the whole output when there is no error line', () => {
    expect(refusal('+ /index.html\n\u001b[31mX \u001b[0m[ERROR] A request failed.\n\n  Not allowed [code: 1]\n\n  If you think this is a bug, please open an issue\nLogs were written to x')).toBe('A request failed.\n\n  Not allowed [code: 1]');
    expect(refusal(' fetch failed ')).toBe('fetch failed');
  });
});

describe('the times of each address', () => {
  it('keeps every try, puts the address that is slow every time first, and counts the tries over the limit', () => {
    const reading = (path: string, cpuMs: number | null) => ({ path, outcome: 'ok', cpuMs });
    expect(timesByPath([reading('GET /a', 25), reading('GET /b', 12), reading('GET /a', 4), reading('GET /b', 14), reading('GET /a', null), reading('GET /c', 10)])).toEqual([
      { path: 'GET /b', tries: 2, lowest: 12, highest: 14, over: 2 },
      { path: 'GET /c', tries: 1, lowest: 10, highest: 10, over: 0 },
      { path: 'GET /a', tries: 2, lowest: 4, highest: 25, over: 1 },
    ]);
  });
});
