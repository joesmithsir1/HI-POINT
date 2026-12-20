import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getPlatformProxy } from 'wrangler';
import { ROOT } from '../../scripts/tools';

export interface LocalDatabase {
  db: D1Database;
  close: () => Promise<void>;
}

export async function openLocalDatabase(): Promise<LocalDatabase> {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({ configPath: join(ROOT, 'wrangler.jsonc'), persist: false });
  const db = proxy.env.DB;
  const directory = join(ROOT, 'migrations');
  for (const file of readdirSync(directory).sort()) {
    const statements = readFileSync(join(directory, file), 'utf8')
      .split(/;\s*(?:\r?\n|$)/)
      .map((statement) => statement.trim())
      .filter((statement) => statement !== '');
    await db.batch(statements.map((statement) => db.prepare(statement)));
  }
  return { db, close: () => proxy.dispose() };
}

export async function clearTables(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM pins'),
    db.prepare('DELETE FROM news_items'),
    db.prepare('DELETE FROM news_checks'),
    db.prepare('DELETE FROM calendar_items'),
    db.prepare('DELETE FROM journal_entries'),
    db.prepare('DELETE FROM todos'),
    db.prepare('DELETE FROM sessions'),
    db.prepare('DELETE FROM sign_in_failures'),
    db.prepare('DELETE FROM accounts'),
  ]);
}
