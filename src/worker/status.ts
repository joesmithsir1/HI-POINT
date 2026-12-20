import type { SiteStatus } from '../shared/api';
import { json } from './http';
import { NEWS_SOURCES } from './news';

export async function readStatus(db: D1Database, now: number): Promise<Response> {
  const status: SiteStatus = {
    checkedAt: now,
    database: { ok: false },
    menus: { ok: false, stores: 0, storesCaptured: 0, capturedOn: null },
    facts: { ok: false, count: 0 },
    news: { ok: false, sources: NEWS_SOURCES.length, sourcesRead: 0, lastCheckedAt: null },
  };
  try {
    const [menus, facts, news] = await db.batch([
      db.prepare('SELECT COUNT(*) AS stores, COUNT(menu_captured_on) AS storesCaptured, MIN(menu_captured_on) AS capturedOn FROM stores'),
      db.prepare('SELECT COUNT(*) AS total FROM facts'),
      db.prepare('SELECT source_id AS id, ok, attempted_at AS attemptedAt FROM news_checks'),
    ]);
    const known = new Set(NEWS_SOURCES.map((source) => source.id));
    const checks = ((news?.results ?? []) as Array<{ id: string; ok: number; attemptedAt: number }>).filter((check) => known.has(check.id));
    const sourcesRead = checks.filter((check) => check.ok === 1).length;
    status.news = {
      ok: sourcesRead === NEWS_SOURCES.length,
      sources: NEWS_SOURCES.length,
      sourcesRead,
      lastCheckedAt: checks.length === 0 ? null : Math.max(...checks.map((check) => check.attemptedAt)),
    };
    const menuRow = menus?.results[0] as { stores: number; storesCaptured: number; capturedOn: string | null } | undefined;
    const factRow = facts?.results[0] as { total: number } | undefined;
    status.database.ok = true;
    if (menuRow !== undefined) status.menus = { ...menuRow, ok: menuRow.stores > 0 && menuRow.storesCaptured === menuRow.stores };
    if (factRow !== undefined) status.facts = { count: factRow.total, ok: factRow.total > 0 };
  } catch (error) {
    console.error(error);
  }
  return json(status);
}
