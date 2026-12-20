import { LIMITS, type NewsItem, type NewsReport, type NewsScope } from '../shared/api';
import { parseFeed, type FeedItem } from './news-feed';

export interface NewsSource {
  id: string;
  name: string;
  feedUrl: string;
}

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

export const NEWS_SOURCES: NewsSource[] = [
  { id: 'marijuana-moment', name: 'Marijuana Moment', feedUrl: 'https://www.marijuanamoment.net/feed/' },
  { id: 'mjbizdaily', name: 'MJBizDaily', feedUrl: 'https://mjbizdaily.com/feed/' },
  { id: 'greenway', name: 'Greenway Magazine', feedUrl: 'https://mogreenway.com/feed/' },
];

export const MINIMUM_SECONDS_BETWEEN_CHECKS = 25 * 60;
export const STALE_AFTER_SECONDS = 2 * 60 * 60;
const KEEP_SECONDS = 45 * 24 * 60 * 60;
const MAX_FEED_CHARACTERS = 2_000_000;
const MAX_TITLE_CHARACTERS = 300;
const MAX_URL_CHARACTERS = 600;
const MISSOURI = /\bmissouri\b|\bst\.? louis\b|\bkansas city\b|\bjefferson city\b/i;

export function scopeOf(item: FeedItem): NewsScope {
  return MISSOURI.test(item.title) || item.categories.some((category) => MISSOURI.test(category)) ? 'missouri' : 'national';
}

async function readFeed(source: NewsSource, fetcher: Fetcher): Promise<FeedItem[]> {
  const response = await fetcher(source.feedUrl, {
    headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`The feed answered ${response.status}`);
  const xml = await response.text();
  if (xml.length > MAX_FEED_CHARACTERS) throw new Error('The feed is larger than 2,000,000 characters');
  const items = parseFeed(xml).filter((item) => item.title.length <= MAX_TITLE_CHARACTERS && item.url.length <= MAX_URL_CHARACTERS);
  if (items.length === 0) throw new Error('The feed held no readable items');
  return items;
}

async function nextSource(db: D1Database, now: number): Promise<NewsSource | null> {
  const { results } = await db.prepare('SELECT source_id AS id, attempted_at AS attemptedAt FROM news_checks').all<{ id: string; attemptedAt: number }>();
  const attempted = new Map(results.map((row) => [row.id, row.attemptedAt]));
  let oldest: NewsSource | null = null;
  for (const source of NEWS_SOURCES) {
    if ((attempted.get(source.id) ?? 0) < (oldest === null ? Infinity : (attempted.get(oldest.id) ?? 0))) oldest = source;
  }
  if (oldest === null || now - (attempted.get(oldest.id) ?? 0) < MINIMUM_SECONDS_BETWEEN_CHECKS) return null;
  return oldest;
}

function recordCheck(db: D1Database, source: NewsSource, now: number, found: number, error: string): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO news_checks (source_id, attempted_at, ok, items_found, error) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT (source_id) DO UPDATE SET attempted_at = excluded.attempted_at, ok = excluded.ok, items_found = excluded.items_found, error = excluded.error`,
    )
    .bind(source.id, now, error === '' ? 1 : 0, found, error);
}

export async function refreshNextSource(db: D1Database, now: number, fetcher: Fetcher): Promise<boolean> {
  const source = await nextSource(db, now);
  if (source === null) return false;
  let items: FeedItem[];
  try {
    items = await readFeed(source, fetcher);
  } catch (error) {
    await recordCheck(db, source, now, 0, error instanceof Error ? error.message.slice(0, 200) : 'The feed could not be read').run();
    return true;
  }
  await db.batch([
    ...items.map((item) =>
      db
        .prepare('INSERT OR IGNORE INTO news_items (source_id, scope, title, url, published_at, first_seen_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
        .bind(source.id, scopeOf(item), item.title, item.url, item.publishedAt, now),
    ),
    db.prepare('DELETE FROM news_items WHERE source_id = ?1 AND published_at < ?2').bind(source.id, now - KEEP_SECONDS),
    recordCheck(db, source, now, items.length, ''),
  ]);
  return true;
}

export async function readNews(db: D1Database, now: number): Promise<NewsReport> {
  const names = new Map(NEWS_SOURCES.map((source) => [source.id, source.name]));
  const select = `SELECT id, source_id AS sourceId, title, url, published_at AS publishedAt FROM news_items WHERE scope = ?1 ORDER BY published_at DESC, id DESC LIMIT ?2`;
  const [national, missouri, checks] = await db.batch([
    db.prepare(select).bind('national', LIMITS.newsShown),
    db.prepare(select).bind('missouri', LIMITS.newsShown),
    db.prepare('SELECT source_id AS id, attempted_at AS attemptedAt, ok FROM news_checks'),
  ]);
  const toItems = (rows: unknown[]): NewsItem[] =>
    (rows as Array<Omit<NewsItem, 'source'> & { sourceId: string }>).map(({ sourceId, ...item }) => ({ ...item, source: names.get(sourceId) ?? sourceId }));
  const checked = new Map((checks?.results ?? []).map((row) => [(row as { id: string }).id, row as { attemptedAt: number; ok: number }]));
  const sources = NEWS_SOURCES.map((source) => {
    const check = checked.get(source.id);
    return { name: source.name, attemptedAt: check?.attemptedAt ?? null, ok: check?.ok === 1 };
  });
  return {
    national: toItems(national?.results ?? []),
    missouri: toItems(missouri?.results ?? []),
    sources,
    stale: sources.some((source) => source.attemptedAt === null || now - source.attemptedAt > STALE_AFTER_SECONDS),
  };
}
