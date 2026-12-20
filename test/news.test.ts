import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { NewsReport, SiteStatus } from '../src/shared/api';
import { MINIMUM_SECONDS_BETWEEN_CHECKS, NEWS_SOURCES, readNews, refreshNextSource, scopeOf, STALE_AFTER_SECONDS, type Fetcher } from '../src/worker/news';
import { parseFeed } from '../src/worker/news-feed';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const NOW = Math.floor(Date.UTC(2026, 11, 20, 6, 0) / 1000);

function feed(items: Array<{ title: string; link: string; date: string; categories?: string[]; body?: string }>): string {
  const blocks = items.map(
    (item) => `
    <item>
      <title>${item.title}</title>
      <link>${item.link}</link>
      <dc:creator><![CDATA[Staff]]></dc:creator>
      <pubDate>${item.date}</pubDate>
      ${(item.categories ?? []).map((category) => `<category><![CDATA[${category}]]></category>`).join('')}
      <description><![CDATA[<p>Short teaser</p>]]></description>
      <content:encoded><![CDATA[${item.body ?? '<p>Full article text with a <a href="https://example.com/x">link</a>.</p>'}]]></content:encoded>
    </item>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Feed</title><link>https://example.com</link>${blocks.join('')}</channel></rss>`;
}

const FEDERAL = feed([
  { title: 'DEA judge recommends keeping non-medical marijuana in Schedule I', link: 'https://news.test/dea-judge', date: 'Sat, 19 Dec 2026 02:53:24 +0000', categories: ['Politics'] },
  { title: 'IRS issues guidance &#8217;on&#8217; 280E &amp; rescheduling', link: 'https://news.test/irs', date: 'Fri, 18 Dec 2026 22:22:43 +0000' },
]);
const TRADE = feed([
  { title: 'Missouri regulators issue 42 new cannabis licenses', link: 'https://trade.test/licenses', date: 'Thu, 17 Dec 2026 02:31:05 +0000', categories: ['Regulation'] },
  { title: 'Operator opens two Florida stores', link: 'https://trade.test/florida', date: 'Thu, 17 Dec 2026 00:39:44 +0000', categories: ['Business'] },
  { title: 'New rules for curbside pickup', link: 'https://trade.test/curbside', date: 'Wed, 16 Dec 2026 15:00:00 +0000', categories: ['Missouri'] },
]);

function fetcherFor(feeds: Record<string, string | number | Error>): Fetcher & { calls: string[] } {
  const calls: string[] = [];
  const fetcher = async (url: string): Promise<Response> => {
    calls.push(url);
    const answer = feeds[url];
    if (answer instanceof Error) throw answer;
    if (typeof answer === 'number') return new Response('unavailable', { status: answer });
    return new Response(answer ?? feed([]), { status: 200 });
  };
  return Object.assign(fetcher, { calls });
}

const [MOMENT, BIZ, GREENWAY] = NEWS_SOURCES.map((source) => source.feedUrl) as [string, string, string];

describe('reading a feed', () => {
  it('takes the title, link, date and categories of each item and nothing from the article body', () => {
    const items = parseFeed(FEDERAL);
    expect(items).toEqual([
      { title: 'DEA judge recommends keeping non-medical marijuana in Schedule I', url: 'https://news.test/dea-judge', publishedAt: 1797648804, categories: ['Politics'] },
      { title: 'IRS issues guidance \u2019on\u2019 280E & rescheduling', url: 'https://news.test/irs', publishedAt: 1797632563, categories: [] },
    ]);
    expect(JSON.stringify(items)).not.toContain('Full article');
  });

  it('skips items without a title, a secure link or a readable date', () => {
    const items = parseFeed(
      feed([
        { title: '', link: 'https://news.test/a', date: 'Sat, 19 Dec 2026 02:53:24 +0000' },
        { title: 'Plain http link', link: 'http://news.test/b', date: 'Sat, 19 Dec 2026 02:53:24 +0000' },
        { title: 'Script link', link: 'javascript:alert(1)', date: 'Sat, 19 Dec 2026 02:53:24 +0000' },
        { title: 'No date', link: 'https://news.test/c', date: 'soon' },
        { title: '<b>Kept</b> item', link: 'https://news.test/d', date: 'Sat, 19 Dec 2026 02:53:24 +0000' },
      ]),
    );
    expect(items.map((item) => item.title)).toEqual(['Kept item']);
  });

  it('files an item under Missouri when its title or a category names Missouri or one of its cities', () => {
    const scopes = parseFeed(TRADE).map((item) => [item.title, scopeOf(item)]);
    expect(scopes).toEqual([
      ['Missouri regulators issue 42 new cannabis licenses', 'missouri'],
      ['Operator opens two Florida stores', 'national'],
      ['New rules for curbside pickup', 'missouri'],
    ]);
    expect(scopeOf({ title: 'St. Louis dispensary expands', url: 'https://x.test/', publishedAt: 1, categories: [] })).toBe('missouri');
  });
});

describe('the news job', () => {
  let database: LocalDatabase;

  beforeAll(async () => {
    database = await openLocalDatabase();
  });

  afterAll(async () => {
    await database.close();
  });

  beforeEach(async () => {
    await clearTables(database.db);
  });

  it('reads one source per run, each in turn, then waits before reading any again', async () => {
    const fetcher = fetcherFor({ [MOMENT]: FEDERAL, [BIZ]: FEDERAL, [GREENWAY]: TRADE });
    expect(await refreshNextSource(database.db, NOW, fetcher)).toBe(true);
    expect(await refreshNextSource(database.db, NOW + 60, fetcher)).toBe(true);
    expect(await refreshNextSource(database.db, NOW + 120, fetcher)).toBe(true);
    expect(fetcher.calls).toEqual([MOMENT, BIZ, GREENWAY]);

    expect(await refreshNextSource(database.db, NOW + 180, fetcher)).toBe(false);
    expect(await refreshNextSource(database.db, NOW + MINIMUM_SECONDS_BETWEEN_CHECKS - 1, fetcher)).toBe(false);
    expect(fetcher.calls).toHaveLength(3);
    expect(await refreshNextSource(database.db, NOW + MINIMUM_SECONDS_BETWEEN_CHECKS, fetcher)).toBe(true);
    expect(fetcher.calls.at(-1)).toBe(MOMENT);
  });

  it('stores each article once, newest first, in its group, with the name of its publication', async () => {
    const fetcher = fetcherFor({ [MOMENT]: FEDERAL, [BIZ]: FEDERAL, [GREENWAY]: TRADE });
    for (let run = 0; run < 3; run += 1) await refreshNextSource(database.db, NOW + run, fetcher);
    const news = await readNews(database.db, NOW + 10);
    expect(news.national.map((item) => [item.title, item.source])).toEqual([
      ['DEA judge recommends keeping non-medical marijuana in Schedule I', 'Marijuana Moment'],
      ['IRS issues guidance \u2019on\u2019 280E & rescheduling', 'Marijuana Moment'],
      ['Operator opens two Florida stores', 'Greenway Magazine'],
    ]);
    expect(news.missouri.map((item) => item.title)).toEqual(['Missouri regulators issue 42 new cannabis licenses', 'New rules for curbside pickup']);
    expect(news.sources).toEqual([
      { name: 'Marijuana Moment', attemptedAt: NOW, ok: true },
      { name: 'MJBizDaily', attemptedAt: NOW + 1, ok: true },
      { name: 'Greenway Magazine', attemptedAt: NOW + 2, ok: true },
    ]);
    expect(news.stale).toBe(false);
    expect((await readNews(database.db, NOW + STALE_AFTER_SECONDS + 1)).stale).toBe(true);
  });

  it.each([
    ['answers with an error', 503],
    ['cannot be reached', new Error('network unreachable')],
    ['holds no readable items', '<rss version="2.0"><channel></channel></rss>'],
    ['is larger than the size limit', `${FEDERAL}${' '.repeat(2_000_001)}`],
  ])('keeps the articles it already has when a source %s, and records the failure', async (_case, answer) => {
    await refreshNextSource(database.db, NOW, fetcherFor({ [MOMENT]: FEDERAL }));
    const later = NOW + MINIMUM_SECONDS_BETWEEN_CHECKS * 3;
    await refreshNextSource(database.db, later - 2, fetcherFor({ [BIZ]: FEDERAL }));
    await refreshNextSource(database.db, later - 1, fetcherFor({ [GREENWAY]: TRADE }));
    expect(await refreshNextSource(database.db, later, fetcherFor({ [MOMENT]: answer }))).toBe(true);

    const news = await readNews(database.db, later);
    expect(news.national.map((item) => item.title)).toContain('DEA judge recommends keeping non-medical marijuana in Schedule I');
    expect(news.sources[0]).toEqual({ name: 'Marijuana Moment', attemptedAt: later, ok: false });
    const check = await database.db.prepare("SELECT error FROM news_checks WHERE source_id = 'marijuana-moment'").first<{ error: string }>();
    expect(check!.error).not.toBe('');
  });

  it('drops articles older than 45 days when their source is read again', async () => {
    const old = feed([{ title: 'Old story', link: 'https://news.test/old', date: 'Sun, 01 Nov 2026 12:00:00 +0000' }]);
    await refreshNextSource(database.db, NOW - 30 * 86400, fetcherFor({ [MOMENT]: `${old}` }));
    expect((await readNews(database.db, NOW)).national.map((item) => item.title)).toEqual(['Old story']);
    await database.db.prepare('DELETE FROM news_checks').run();
    await refreshNextSource(database.db, NOW, fetcherFor({ [MOMENT]: FEDERAL }));
    expect((await readNews(database.db, NOW)).national.map((item) => item.title)).not.toContain('Old story');
  });
});

describe('news in the site', () => {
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
    site.env = { ...site.env, FETCH: fetcherFor({ [MOMENT]: FEDERAL, [BIZ]: FEDERAL, [GREENWAY]: TRADE }) };
    await addAccount(database.db, 'gm', 'correct-horse-battery');
    token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  });

  it('starts empty and stale, fills as sources are read, and the status check passes only when every source was read', async () => {
    const empty = (await (await site.signedIn(token, '/api/news')).json()) as NewsReport;
    expect(empty).toMatchObject({ national: [], missouri: [], stale: true });

    for (let run = 0; run < 2; run += 1) await site.signedIn(token, '/api/news/refresh', write('POST'));
    const partial = (await (await site.signedIn(token, '/api/status')).json()) as SiteStatus;
    expect(partial.news).toEqual({ ok: false, sources: 3, sourcesRead: 2, lastCheckedAt: site.now });

    const full = (await (await site.signedIn(token, '/api/news/refresh', write('POST'))).json()) as NewsReport;
    expect(full.stale).toBe(false);
    expect(full.missouri).toHaveLength(2);
    const status = (await (await site.signedIn(token, '/api/status')).json()) as SiteStatus;
    expect(status.news).toEqual({ ok: true, sources: 3, sourcesRead: 3, lastCheckedAt: site.now });
  });

  it('refuses a refresh from another site or when signed out', async () => {
    const crossSite = await site.signedIn(token, '/api/news/refresh', { method: 'POST', headers: { Origin: 'https://elsewhere.test' } });
    expect(crossSite.status).toBe(403);
    expect((await site.request('/api/news/refresh', write('POST'))).status).toBe(401);
    expect(((await (await site.signedIn(token, '/api/news')).json()) as NewsReport).sources.every((source) => source.attemptedAt === null)).toBe(true);
  });
});
