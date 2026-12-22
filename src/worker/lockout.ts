export const FAILURE_WINDOW_SECONDS = 15 * 60;
export const LOCK_SECONDS = 15 * 60;
export const ACCOUNT_FAILURE_LIMIT = 5;
export const ADDRESS_FAILURE_LIMIT = 20;

export function accountSubject(username: string): string {
  return `account:${username}`;
}

export function addressSubject(address: string): string {
  return `address:${address}`;
}

export function countAttempt(db: D1Database, subject: string, limit: number, now: number, unlessLocked = ''): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO sign_in_failures (subject, failures, window_started_at, locked_until)
       SELECT ?1, 1, ?2, CASE WHEN ?3 <= 1 THEN ?2 + ?5 ELSE 0 END
       WHERE NOT EXISTS (SELECT 1 FROM sign_in_failures WHERE subject = ?6 AND locked_until > ?2)
       ON CONFLICT (subject) DO UPDATE SET
         failures = CASE WHEN ?2 - window_started_at >= ?4 THEN 1 ELSE failures + 1 END,
         window_started_at = CASE WHEN ?2 - window_started_at >= ?4 THEN ?2 ELSE window_started_at END,
         locked_until = CASE WHEN (CASE WHEN ?2 - window_started_at >= ?4 THEN 1 ELSE failures + 1 END) >= ?3 THEN ?2 + ?5 ELSE 0 END
       WHERE locked_until <= ?2`,
    )
    .bind(subject, now, limit, FAILURE_WINDOW_SECONDS, LOCK_SECONDS, unlessLocked);
}

export async function secondsUntilUnlocked(db: D1Database, subjects: string[], now: number): Promise<number> {
  let latest = now;
  for (const subject of subjects) {
    const row = await db
      .prepare('SELECT locked_until AS lockedUntil FROM sign_in_failures WHERE subject = ?1')
      .bind(subject)
      .first<{ lockedUntil: number }>();
    if (row !== null && row.lockedUntil > latest) latest = row.lockedUntil;
  }
  return latest - now;
}

export function forgetAccountFailures(db: D1Database, subject: string): D1PreparedStatement {
  return db.prepare('DELETE FROM sign_in_failures WHERE subject = ?1').bind(subject);
}

export function uncountAttempt(db: D1Database, subject: string, limit: number): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE sign_in_failures SET
         failures = failures - 1,
         locked_until = CASE WHEN failures - 1 >= ?2 THEN locked_until ELSE 0 END
       WHERE subject = ?1`,
    )
    .bind(subject, limit);
}

export function deleteStaleFailures(db: D1Database, now: number): D1PreparedStatement {
  return db
    .prepare('DELETE FROM sign_in_failures WHERE locked_until <= ?1 AND ?1 - window_started_at >= ?2')
    .bind(now, FAILURE_WINDOW_SECONDS);
}
