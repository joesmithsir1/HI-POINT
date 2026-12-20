import { json } from './http';

export const badRequest = (): Response => json({ error: 'bad_request' }, 400);
export const notFound = (): Response => json({ error: 'not_found' }, 404);
export const limitReached = (): Response => json({ error: 'limit_reached' }, 409);
export const removed = (): Response => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

export function text(value: unknown, max: number, min = 1): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length >= min && trimmed.length <= max ? trimmed : null;
}

export type AccountTable = 'pins' | 'todos' | 'calendar_items' | 'journal_entries';

export async function countRows(db: D1Database, table: AccountTable, accountId: number): Promise<number> {
  const row = await db.prepare(`SELECT COUNT(*) AS total FROM ${table} WHERE account_id = ?1`).bind(accountId).first<{ total: number }>();
  return row?.total ?? 0;
}

export async function removeRow(db: D1Database, table: AccountTable, accountId: number, id: number): Promise<Response> {
  const result = await db.prepare(`DELETE FROM ${table} WHERE id = ?1 AND account_id = ?2`).bind(id, accountId).run();
  return result.meta.changes === 1 ? removed() : notFound();
}
