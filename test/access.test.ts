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

  it.each(['/api/menu', '/api/customer-groups', '/api/teams', '/api/deadlines', '/api/scenarios', '/api/ready-projects', '/api/plans', '/api/plans/ideas', '/api/crossword', '/api/crossword/games/1', '/api/search?q=hi', '/api/contacts', '/api/pictures', '/api/pictures/1/image', '/api/accounts', '/api/workspace', '/api/pins', '/api/todos/1', '/api/password', '/api/password/confirm', '/api/deals', '/api/status', '/api/calendar', '/api/journal/1', '/api/news', '/api/weather', '/api/weather/refresh', '/api/st-louis-market', '/api/companies', '/api/house-promotions', '/api/customer-reviews', '/api/traffic', '/api/events', '/api/city-events', '/api/state-changes', '/api/updates', '/api/best-targets', '/api/organizations', '/api/ai', '/api/ai/key', '/api/ai/models', '/api/ai/chats', '/api/ai/crossword', '/api/ai/chats/1', '/api/ai/messages/1/suggestions', '/api/desk', '/api/desk/arrange', '/api/desk/1'])('gets 401 from %s', async (path) => {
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

describe('part of a file', () => {
  const file = 'file /assets/song.mp3';
  let token: string;

  beforeEach(async () => {
    token = sessionToken(await site.signIn('gm', PASSWORD));
  });
  const ask = (range: string): Promise<Response> => site.signedIn(token, '/assets/song.mp3', { headers: { Range: range } });

  it.each([
    ['bytes=0-3', 'bytes 0-3/21', 'file'],
    ['bytes=5-', 'bytes 5-20/21', '/assets/song.mp3'],
    ['bytes=-4', 'bytes 17-20/21', '.mp3'],
    ['bytes=10-999', 'bytes 10-20/21', 'ts/song.mp3'],
  ])('%s is answered with exactly those bytes', async (range, contentRange, text) => {
    const response = await ask(range);
    expect([response.status, response.headers.get('Content-Range'), response.headers.get('Content-Length'), await response.text()]).toEqual([
      206,
      contentRange,
      String(text.length),
      text,
    ]);
    expect(file).toContain(text);
    expect(response.headers.get('Cache-Control')).toBe('private, no-cache');
  });

  it.each(['bytes=21-', 'bytes=9-2', 'bytes=-', 'bytes=-99', 'lines=0-3', 'bytes=0-1,4-5'])('%s cannot be satisfied', async (range) => {
    const response = await ask(range);
    expect([response.status, response.headers.get('Content-Range'), await response.text()]).toEqual([416, 'bytes */21', '']);
  });

  it('is offered on a whole file, and never given to a signed-out visitor', async () => {
    const whole = await site.signedIn(token, '/assets/song.mp3');
    expect([whole.status, whole.headers.get('Accept-Ranges'), await whole.text()]).toEqual([200, 'bytes', file]);
    const signedOut = await site.request('/assets/song.mp3', { headers: { Range: 'bytes=0-3' } });
    expect([signedOut.status, signedOut.headers.get('Location'), await signedOut.text()]).toEqual([302, '/sign-in', '']);
  });
});

describe('every response', () => {
  it.each(['/', '/sign-in', '/api/version', '/api/session', '/robots.txt'])('from %s tells search engines not to index and sets the security headers', async (path) => {
    const response = await site.request(path);
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow, noarchive');
    expect(response.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
    expect(response.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
    expect(response.headers.get('Content-Security-Policy')).toContain("media-src 'self'");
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
