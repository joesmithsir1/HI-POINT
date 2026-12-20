import type { SiteStatus } from '../shared/api';
import { json } from './http';

export async function readStatus(db: D1Database, now: number): Promise<Response> {
  const status: SiteStatus = {
    checkedAt: now,
    database: { ok: false },
    menus: { ok: false, stores: 0, storesCaptured: 0, capturedOn: null },
    facts: { ok: false, count: 0 },
  };
  try {
    const [menus, facts] = await db.batch([
      db.prepare('SELECT COUNT(*) AS stores, COUNT(menu_captured_on) AS storesCaptured, MIN(menu_captured_on) AS capturedOn FROM stores'),
      db.prepare('SELECT COUNT(*) AS total FROM facts'),
    ]);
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
