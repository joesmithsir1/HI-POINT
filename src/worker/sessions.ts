import type { SessionInfo } from '../shared/api';
import { toBase64 } from '../shared/password';

export const SESSION_COOKIE = '__Host-hp_session';
export const SESSION_SECONDS = 7 * 24 * 60 * 60;

export interface Session extends SessionInfo {
  accountId: number;
  tokenHash: string;
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toBase64(bytes).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export function readSessionToken(request: Request): string | null {
  const header = request.headers.get('Cookie');
  if (header === null) return null;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() === SESSION_COOKIE) return part.slice(separator + 1).trim();
  }
  return null;
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${SESSION_SECONDS}; Secure; HttpOnly; SameSite=Strict`;
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict`;
}

export async function newSession(db: D1Database, accountId: number, now: number): Promise<{ token: string; expiresAt: number; save: D1PreparedStatement }> {
  const token = newToken();
  const expiresAt = now + SESSION_SECONDS;
  const save = db
    .prepare('INSERT INTO sessions (token_hash, account_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(await hashToken(token), accountId, now, expiresAt);
  return { token, expiresAt, save };
}

export async function findSession(db: D1Database, request: Request, now: number): Promise<Session | null> {
  const token = readSessionToken(request);
  if (token === null || token === '') return null;
  const tokenHash = await hashToken(token);
  const row = await db
    .prepare(
      `SELECT accounts.id AS accountId, accounts.username AS username, accounts.display_name AS displayName, sessions.expires_at AS expiresAt,
              accounts.welcome_song = 1 AND accounts.welcome_played_at IS NULL AS welcomeDue,
              accounts.manages_accounts AS managesAccounts, accounts.counts_only AS countsOnly
       FROM sessions JOIN accounts ON accounts.id = sessions.account_id
       WHERE sessions.token_hash = ?1 AND sessions.expires_at > ?2`,
    )
    .bind(tokenHash, now)
    .first<Omit<Session, 'tokenHash' | 'welcomeDue' | 'managesAccounts' | 'countsOnly'> & { welcomeDue: number; managesAccounts: number; countsOnly: number }>();
  return row === null ? null : { ...row, welcomeDue: row.welcomeDue === 1, managesAccounts: row.managesAccounts === 1, countsOnly: row.countsOnly === 1, tokenHash };
}

export async function markWelcomePlayed(db: D1Database, session: Session, now: number): Promise<void> {
  await db.prepare('UPDATE accounts SET welcome_played_at = ?1 WHERE id = ?2 AND welcome_song = 1 AND welcome_played_at IS NULL').bind(now, session.accountId).run();
}

export async function endSession(db: D1Database, request: Request): Promise<void> {
  const token = readSessionToken(request);
  if (token === null || token === '') return;
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await hashToken(token)).run();
}

export function endOtherSessions(db: D1Database, session: Session): D1PreparedStatement {
  return db.prepare('DELETE FROM sessions WHERE account_id = ?1 AND token_hash <> ?2').bind(session.accountId, session.tokenHash);
}

export function deleteExpiredSessions(db: D1Database, now: number): D1PreparedStatement {
  return db.prepare('DELETE FROM sessions WHERE expires_at <= ?1').bind(now);
}
