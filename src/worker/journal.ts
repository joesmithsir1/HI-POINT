import { LIMITS, type JournalEntry } from '../shared/api';
import { isIsoDate } from '../shared/dates';
import { json } from './http';
import { badRequest, countRows, limitReached, notFound, text } from './input';

export const JOURNAL_COLUMNS = 'id, entry_date AS entryDate, text, created_at AS createdAt, copied_from AS copiedFrom';

export async function addJournalEntry(db: D1Database, accountId: number, body: Record<string, unknown>, now: number): Promise<Response> {
  const entryText = text(body.text, LIMITS.journalText);
  const entryDate = typeof body.entryDate === 'string' && isIsoDate(body.entryDate) ? body.entryDate : null;
  if (entryText === null || entryDate === null) return badRequest();
  if ((await countRows(db, 'journal_entries', accountId)) >= LIMITS.journalEntriesPerAccount) return limitReached();
  const entry = await db
    .prepare(`INSERT INTO journal_entries (account_id, entry_date, text, created_at) VALUES (?1, ?2, ?3, ?4) RETURNING ${JOURNAL_COLUMNS}`)
    .bind(accountId, entryDate, entryText, now)
    .first<JournalEntry>();
  return json(entry, 201);
}

export async function updateJournalEntry(db: D1Database, accountId: number, id: number, body: Record<string, unknown>): Promise<Response> {
  const entryText = text(body.text, LIMITS.journalText);
  if (entryText === null) return badRequest();
  const entry = await db
    .prepare(`UPDATE journal_entries SET text = ?3 WHERE id = ?1 AND account_id = ?2 RETURNING ${JOURNAL_COLUMNS}`)
    .bind(id, accountId, entryText)
    .first<JournalEntry>();
  return entry === null ? notFound() : json(entry);
}
