import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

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

describe('a signed-out visitor', () => {
  it.each(['/', '/index.html', '/assets/index.js', '/competitors/overview', '/data/menu.json', '/theme-boot.js', '/favicon.svg'])(
    'is sent to the sign-in page for %s and no file is read',
    async (path) => {
      const response = await site.request(path);
      expect(response.status).toBe(302);
      expect(response.headers.get('Location')).toBe('/sign-in');
      expect(site.servedFiles).toEqual([]);
    },
  );

  it.each(['/sign-in/..%2findex.html', '/sign-in/%2e%2e/index.html', '/sign-in/../index.html', '/sign-in/.hidden', '/sign-in/', '/sign-in//assets/x.js', '/sign-in\\..\\index.html', '/sign-inside'])(
    'cannot reach other files through the sign-in path %s',
    async (path) => {
      const response = await site.request(path);
      expect(response.status).toBe(302);
      expect(site.servedFiles).toEqual([]);
    },
  );

  it.each(['/api/menu', '/api/accounts', '/api/facts', '/api/workspace', '/api/pins', '/api/todos/1', '/api/password', '/api/deals', '/api/status', '/api/calendar', '/api/journal/1', '/api/news'])('gets 401 from %s', async (path) => {
    const response = await site.request(path);
    expect(response.status).toBe(401);
    expect(site.servedFiles).toEqual([]);
  });

  it('gets 401 for a write to any page address', async () => {
    expect((await site.request('/anything', { method: 'POST' })).status).toBe(401);
  });

  it('can load the sign-in page and only its own files', async () => {
    expect(await (await site.request('/sign-in')).text()).toBe('file /sign-in/index.html');
    expect(await (await site.request('/sign-in/assets/index-abc123.js')).text()).toBe('file /sign-in/assets/index-abc123.js');
    expect(site.servedFiles).toEqual(['/sign-in/index.html', '/sign-in/assets/index-abc123.js']);
  });

  it('can read the version, which carries no site data', async () => {
    const response = await site.request('/api/version');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ version: 'local' });
  });
});

describe('a signed-in visitor', () => {
  let token: string;

  beforeEach(async () => {
    token = sessionToken(await site.signIn('gm', PASSWORD));
  });

  it('gets the site page for page addresses and the exact file for file addresses', async () => {
    expect(await (await site.signedIn(token, '/')).text()).toBe('file /index.html');
    expect(await (await site.signedIn(token, '/competitors/overview')).text()).toBe('file /index.html');
    expect(await (await site.signedIn(token, '/assets/index.js')).text()).toBe('file /assets/index.js');
  });

  it('is sent from the sign-in page to the site', async () => {
    const response = await site.signedIn(token, '/sign-in');
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/');
  });

  it('gets 404 from an address under /api that does not exist', async () => {
    expect((await site.signedIn(token, '/api/nothing-here')).status).toBe(404);
    expect((await site.signedIn(token, '/api/nothing-here', { method: 'POST', headers: { Origin: 'https://site.test' } })).status).toBe(404);
  });

  it('gets private, revalidated files', async () => {
    expect((await site.signedIn(token, '/assets/index.js')).headers.get('Cache-Control')).toBe('private, no-cache');
  });
});

describe('every response', () => {
  it.each(['/', '/sign-in', '/api/version', '/api/session', '/robots.txt'])('from %s tells search engines not to index and sets the security headers', async (path) => {
    const response = await site.request(path);
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow, noarchive');
    expect(response.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
    expect(response.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
  });

  it('robots.txt disallows everything', async () => {
    expect(await (await site.request('/robots.txt')).text()).toBe('User-agent: *\nDisallow: /\n');
  });

  it('answers 500 without detail when something breaks', async () => {
    const broken = {
      prepare: () => {
        throw new Error('database unavailable');
      },
    } as unknown as D1Database;
    site.env = { ...site.env, DB: broken };
    const response = await site.signIn('gm', PASSWORD);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'server_error' });
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow, noarchive');
  });
});
