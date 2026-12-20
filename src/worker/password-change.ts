import { LIMITS, type SignInFailure } from '../shared/api';
import { hashPassword, verifyPassword, type PasswordRecord } from '../shared/password';
import { json } from './http';
import { ACCOUNT_FAILURE_LIMIT, accountSubject, countAttempt, forgetAccountFailures, secondsUntilUnlocked } from './lockout';
import { endOtherSessions, type Session } from './sessions';

export async function changePassword(db: D1Database, session: Session, body: Record<string, unknown>, now: number): Promise<Response> {
  const { currentPassword, newPassword } = body;
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') return json({ error: 'bad_request' }, 400);
  if (currentPassword.length === 0 || currentPassword.length > LIMITS.passwordMax) return json({ error: 'bad_request' }, 400);
  if (newPassword.length < LIMITS.passwordMin || newPassword.length > LIMITS.passwordMax || newPassword === currentPassword) {
    return json({ error: 'bad_request' }, 400);
  }

  const subject = accountSubject(session.username);
  if (!(await countAttempt(db, subject, ACCOUNT_FAILURE_LIMIT, now))) {
    const failure: SignInFailure = { error: 'locked', retryAfterSeconds: await secondsUntilUnlocked(db, [subject], now) };
    return json(failure, 429, { 'Retry-After': String(failure.retryAfterSeconds) });
  }
  const record = await db
    .prepare('SELECT password_hash AS hash, password_salt AS salt, password_iterations AS iterations FROM accounts WHERE id = ?1')
    .bind(session.accountId)
    .first<PasswordRecord>();
  if (record === null || !(await verifyPassword(currentPassword, record))) {
    const failure: SignInFailure = { error: 'wrong_credentials' };
    return json(failure, 401);
  }

  const updated = await hashPassword(newPassword);
  await db
    .prepare('UPDATE accounts SET password_hash = ?1, password_salt = ?2, password_iterations = ?3 WHERE id = ?4')
    .bind(updated.hash, updated.salt, updated.iterations, session.accountId)
    .run();
  await forgetAccountFailures(db, subject);
  await endOtherSessions(db, session);
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
