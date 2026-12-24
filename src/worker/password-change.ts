import { LIMITS, type SignInFailure } from '../shared/api';
import { hashPassword, verifyPassword, type PasswordRecord } from '../shared/password';
import { json } from './http';
import { ACCOUNT_FAILURE_LIMIT, accountSubject, countAttempt, forgetAccountFailures, secondsUntilUnlocked } from './lockout';
import { endOtherSessions, type Session } from './sessions';

export const CONFIRMED_SECONDS = 60;

const done = (): Response => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

export async function confirmPassword(db: D1Database, session: Session, body: Record<string, unknown>, now: number): Promise<Response> {
  const { currentPassword } = body;
  if (typeof currentPassword !== 'string' || currentPassword.length === 0 || currentPassword.length > LIMITS.passwordMax) return json({ error: 'bad_request' }, 400);

  const subject = accountSubject(session.username);
  const [counted, account] = await db.batch([
    countAttempt(db, subject, ACCOUNT_FAILURE_LIMIT, now),
    db.prepare('SELECT password_hash AS hash, password_salt AS salt, password_iterations AS iterations FROM accounts WHERE id = ?1').bind(session.accountId),
  ]);
  if (counted!.meta.changes !== 1) {
    const failure: SignInFailure = { error: 'locked', retryAfterSeconds: await secondsUntilUnlocked(db, [subject], now) };
    return json(failure, 429, { 'Retry-After': String(failure.retryAfterSeconds) });
  }
  const record = account!.results[0] as PasswordRecord | undefined;
  if (record === undefined || !(await verifyPassword(currentPassword, record))) {
    const failure: SignInFailure = { error: 'wrong_credentials' };
    return json(failure, 401);
  }
  await db.batch([db.prepare('UPDATE sessions SET password_confirmed_at = ?1 WHERE token_hash = ?2').bind(now, session.tokenHash), forgetAccountFailures(db, subject)]);
  return done();
}

export async function useConfirmation(db: D1Database, session: Session, now: number): Promise<boolean> {
  const confirmed = await db
    .prepare('UPDATE sessions SET password_confirmed_at = NULL WHERE token_hash = ?1 AND password_confirmed_at > ?2')
    .bind(session.tokenHash, now - CONFIRMED_SECONDS)
    .run();
  return confirmed.meta.changes === 1;
}

export async function changePassword(db: D1Database, session: Session, body: Record<string, unknown>, now: number): Promise<Response> {
  const { newPassword } = body;
  if (typeof newPassword !== 'string' || newPassword.length < LIMITS.passwordMin || newPassword.length > LIMITS.passwordMax) return json({ error: 'bad_request' }, 400);

  if (!(await useConfirmation(db, session, now))) return json({ error: 'not_confirmed' }, 403);

  const updated = await hashPassword(newPassword);
  await db.batch([
    db.prepare('UPDATE accounts SET password_hash = ?1, password_salt = ?2, password_iterations = ?3 WHERE id = ?4').bind(updated.hash, updated.salt, updated.iterations, session.accountId),
    endOtherSessions(db, session),
  ]);
  return done();
}
