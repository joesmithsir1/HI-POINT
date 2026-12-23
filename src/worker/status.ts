import type { SiteStatus } from '../shared/api';
import { centralDay } from './daily-reads';
import { json } from './http';
import { NEWS_SOURCES } from './news';
import { LATE_SECONDS } from './updates';

const MENU_DAYS_ALLOWED = 2;

export async function readStatus(db: D1Database, now: number): Promise<Response> {
  const status: SiteStatus = {
    checkedAt: now,
    database: { ok: false },
    menus: { ok: false, stores: 0, storesCaptured: 0, capturedOn: null },
    news: { ok: false, sources: NEWS_SOURCES.length, sourcesRead: 0, lastCheckedAt: null },
    daily: { ok: false, tried: 0, current: 0 },
  };
  try {
    const [menus, news, daily] = await db.batch([
      db.prepare('SELECT COUNT(*) AS stores, COUNT(menu_captured_on) AS storesCaptured, MIN(menu_captured_on) AS capturedOn, (SELECT COUNT(*) FROM scheduled_reads WHERE job LIKE \'menu-%\') AS reads, SUM(menu_captured_on IS NULL AND EXISTS (SELECT 1 FROM products WHERE store_id = stores.id)) AS lost FROM stores'),
      db.prepare('SELECT source_id AS id, ok, attempted_at AS attemptedAt FROM news_checks'),
      db.prepare("SELECT COUNT(*) AS tried, COUNT(CASE WHEN last_ok_at >= ?1 THEN 1 END) AS current FROM scheduled_reads WHERE job NOT LIKE 'menu-%'").bind(now - LATE_SECONDS),
    ]);
    const { tried, current: upToDate } = daily?.results[0] as { tried: number; current: number };
    status.daily = { ok: upToDate === tried, tried, current: upToDate };
    const known = new Set(NEWS_SOURCES.map((source) => source.id));
    const checks = ((news?.results ?? []) as Array<{ id: string; ok: number; attemptedAt: number }>).filter((check) => known.has(check.id));
    const sourcesRead = checks.filter((check) => check.ok === 1).length;
    status.news = {
      ok: sourcesRead === NEWS_SOURCES.length,
      sources: NEWS_SOURCES.length,
      sourcesRead,
      lastCheckedAt: checks.length === 0 ? null : Math.max(...checks.map((check) => check.attemptedAt)),
    };
    const menuRow = menus?.results[0] as { stores: number; storesCaptured: number; capturedOn: string | null; reads: number; lost: number } | undefined;
    status.database.ok = true;
    if (menuRow !== undefined) {
      const { reads, lost, ...counts } = menuRow;
      const current = reads === 0 || (counts.storesCaptured === counts.stores && counts.capturedOn !== null && counts.capturedOn >= centralDay(now - MENU_DAYS_ALLOWED * 86_400).date);
      status.menus = { ...counts, ok: counts.storesCaptured > 0 && lost === 0 && current };
    }
  } catch (error) {
    console.error(error);
  }
  return json(status);
}
