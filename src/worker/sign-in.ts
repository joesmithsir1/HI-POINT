import { LIMITS, type SessionInfo, type SignInFailure } from '../shared/api';
import { hashPassword, PASSWORD_HASH_ITERATIONS, verifyPassword, type PasswordRecord } from '../shared/password';
import { normalizeUsername } from '../shared/username';
import type { Clock, Env } from './env';
import { isSameOrigin, json, readJsonObject } from './http';
import {
  ACCOUNT_FAILURE_LIMIT,
  ADDRESS_FAILURE_LIMIT,
  accountSubject,
  addressSubject,
  countAttempt,
  deleteStaleFailures,
  forgetAccountFailures,
  secondsUntilUnlocked,
  uncountAttempt,
} from './lockout';
import { clearedSessionCookie, deleteExpiredSessions, endSession, findSession, newSession, sessionCookie } from './sessions';

const MAX_BODY_CHARACTERS = 2048;
const UNKNOWN_ACCOUNT_SALT = 'AAAAAAAAAAAAAAAAAAAAAA==';
const UNKNOWN_ACCOUNT_HASH = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

interface AccountRow {
  id: number;
  username: string;
  displayName: string;
  welcomeDue: number;
  managesAccounts: number;
  countsOnly: number;
  hash: string;
  salt: string;
  iterations: number;
}

function failure(body: SignInFailure, status: number, headers: Record<string, string> = {}): Response {
  return json(body, status, headers);
}

async function readCredentials(request: Request): Promise<{ username: string | null; password: string } | null> {
  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  if (body === null) return null;
  const { username, password } = body;
  if (typeof username !== 'string' || typeof password !== 'string') return null;
  if (password.length === 0 || password.length > LIMITS.passwordMax) return null;
  return { username: normalizeUsername(username), password };
}

async function signIn(request: Request, env: Env, now: number): Promise<Response> {
  const credentials = await readCredentials(request);
  if (credentials === null) return failure({ error: 'bad_request' }, 400);

  const address = addressSubject(request.headers.get('CF-Connecting-IP') ?? 'local');
  const account = credentials.username === null ? null : accountSubject(credentials.username);
  const subjects = account === null ? [address] : [address, account];

  const steps = [countAttempt(env.DB, address, ADDRESS_FAILURE_LIMIT, now)];
  if (account !== null) {
    steps.unshift(countAttempt(env.DB, account, ACCOUNT_FAILURE_LIMIT, now, address));
    steps.push(
      env.DB.prepare(
        `SELECT id, username, display_name AS displayName, password_hash AS hash, password_salt AS salt, password_iterations AS iterations,
                welcome_song = 1 AND welcome_played_at IS NULL AS welcomeDue, manages_accounts AS managesAccounts, counts_only AS countsOnly
         FROM accounts WHERE username = ?1`,
      ).bind(credentials.username),
    );
  }
  const answers = await env.DB.batch(steps);
  if (answers.slice(0, subjects.length).some((answer) => answer.meta.changes !== 1)) {
    const retryAfterSeconds = await secondsUntilUnlocked(env.DB, subjects, now);
    return failure({ error: 'locked', retryAfterSeconds }, 429, { 'Retry-After': String(retryAfterSeconds) });
  }

  const row = account === null ? null : ((answers[2]!.results[0] as AccountRow | undefined) ?? null);
  const record: PasswordRecord = row ?? { hash: UNKNOWN_ACCOUNT_HASH, salt: UNKNOWN_ACCOUNT_SALT, iterations: PASSWORD_HASH_ITERATIONS };
  const matches = await verifyPassword(credentials.password, record);
  if (row === null || !matches) return failure({ error: 'wrong_credentials' }, 401);

  const session = await newSession(env.DB, row.id, now);
  const saves = [
    forgetAccountFailures(env.DB, accountSubject(row.username)),
    uncountAttempt(env.DB, address, ADDRESS_FAILURE_LIMIT),
    deleteExpiredSessions(env.DB, now),
    deleteStaleFailures(env.DB, now),
    session.save,
  ];
  if (row.iterations !== PASSWORD_HASH_ITERATIONS) {
    const updated = await hashPassword(credentials.password);
    saves.push(
      env.DB.prepare('UPDATE accounts SET password_hash = ?1, password_salt = ?2, password_iterations = ?3 WHERE id = ?4').bind(updated.hash, updated.salt, updated.iterations, row.id),
    );
  }
  await env.DB.batch(saves);

  const info: SessionInfo = { username: row.username, displayName: row.displayName, expiresAt: session.expiresAt, welcomeDue: row.welcomeDue === 1, managesAccounts: row.managesAccounts === 1, countsOnly: row.countsOnly === 1 };
  return json(info, 200, { 'Set-Cookie': sessionCookie(session.token) });
}

export async function sessionRoute(request: Request, env: Env, clock: Clock): Promise<Response> {
  const now = clock();
  if (request.method === 'GET') {
    const session = await findSession(env.DB, request, now);
    if (session === null) return json({ error: 'signed_out' }, 401);
    const info: SessionInfo = { username: session.username, displayName: session.displayName, expiresAt: session.expiresAt, welcomeDue: session.welcomeDue, managesAccounts: session.managesAccounts, countsOnly: session.countsOnly };
    return json(info);
  }
  if (!isSameOrigin(request)) return json({ error: 'forbidden' }, 403);
  if (request.method === 'POST') return signIn(request, env, now);
  if (request.method === 'DELETE') {
    await endSession(env.DB, request);
    return new Response(null, { status: 204, headers: { 'Set-Cookie': clearedSessionCookie(), 'Cache-Control': 'no-store' } });
  }
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST, DELETE' });
}
