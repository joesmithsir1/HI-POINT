import type { StoreSalesMonth } from '../shared/api';
import { centralDay } from '../shared/dates';
import { json, readJsonObject } from './http';
import { badRequest, notFound } from './input';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 512;
const MOST_DOLLARS = 100_000_000;
const PATH = /^\/api\/store-sales(?:\/([0-9]{4}-(?:0[1-9]|1[0-2])))?$/;
const MONTH = /^20[0-9]{2}-(0[1-9]|1[0-2])$/;

export async function readStoreSales(db: D1Database): Promise<Response> {
  const { results } = await db.prepare('SELECT month, dollars, entered_by AS enteredBy FROM store_sales ORDER BY month DESC').all<StoreSalesMonth>();
  return json(results);
}

export async function storeSalesRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const month = match[1];
  if (request.method === 'DELETE' && month !== undefined) {
    const result = await db.prepare('DELETE FROM store_sales WHERE month = ?1').bind(month).run();
    return result.meta.changes === 1 ? readStoreSales(db) : notFound();
  }
  if (request.method !== 'POST' || month !== undefined) return notFound();
  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  if (body === null || typeof body.month !== 'string' || !MONTH.test(body.month) || typeof body.dollars !== 'number') return badRequest();
  const dollars = Math.round(body.dollars);
  if (!(dollars > 0 && dollars <= MOST_DOLLARS) || body.month >= centralDay(now).slice(0, 7)) return badRequest();
  await db
    .prepare('INSERT INTO store_sales (month, dollars, entered_by, entered_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (month) DO UPDATE SET dollars = excluded.dollars, entered_by = excluded.entered_by, entered_at = excluded.entered_at')
    .bind(body.month, dollars, session.displayName, now)
    .run();
  return readStoreSales(db);
}
