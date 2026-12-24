import { accountRemovalStatements } from '../shared/account-removal';
import { LIMITS, type NewPassword, type Person } from '../shared/api';
import { generatePassword } from '../shared/new-password';
import { hashPassword } from '../shared/password';
import { normalizeUsername } from '../shared/username';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import { accountSubject, forgetAccountFailures } from './lockout';
import { useConfirmation } from './password-change';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 2048;
const PATH = /^\/api\/people(?:\/([1-9][0-9]{0,9})(\/password)?)?$/;

const notAllowed = (allow: string): Response => json({ error: 'method_not_allowed' }, 405, { Allow: allow });
const forbidden = (): Response => json({ error: 'forbidden' }, 403);

async function listPeople(db: D1Database, session: Session): Promise<Person[]> {
  const { results } = await db
    .prepare(
      `SELECT id, username, display_name AS name, manages_accounts AS manages, counts_only AS countsOnly, created_at AS createdAt,
              (SELECT MAX(sessions.created_at) FROM sessions WHERE sessions.account_id = accounts.id) AS lastSignIn
       FROM accounts ORDER BY display_name COLLATE NOCASE, id`,
    )
    .all<Omit<Person, 'manages' | 'isSelf' | 'countsOnly'> & { manages: number; countsOnly: number }>();
  return results.map((person) => ({ ...person, manages: person.manages === 1, countsOnly: person.countsOnly === 1, isSelf: person.id === session.accountId }));
}

async function addPerson(db: D1Database, session: Session, body: Record<string, unknown>, now: number): Promise<Response> {
  const username = typeof body.username === 'string' ? normalizeUsername(body.username) : null;
  const name = text(body.name, LIMITS.displayName);
  const countsOnly = body.countsOnly ?? false;
  if (username === null || name === null || typeof countsOnly !== 'boolean') return badRequest();
  const people = await listPeople(db, session);
  if (people.length >= LIMITS.accounts) return limitReached();
  if (people.some((person) => person.username === username)) return json({ error: 'taken' }, 409);
  if (!(await useConfirmation(db, session, now))) return json({ error: 'not_confirmed' }, 403);
  const password = generatePassword();
  const record = await hashPassword(password);
  const added = await db
    .prepare(
      `INSERT INTO accounts (username, display_name, password_hash, password_salt, password_iterations, created_at, counts_only)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT (username) DO NOTHING`,
    )
    .bind(username, name, record.hash, record.salt, record.iterations, now, countsOnly ? 1 : 0)
    .run();
  if (added.meta.changes !== 1) return json({ error: 'taken' }, 409);
  const answer: NewPassword = { username, password, people: await listPeople(db, session) };
  return json(answer, 201);
}

export async function peopleRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  if (!session.managesAccounts) return forbidden();
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const method = request.method;
  if (match[1] === undefined) {
    if (method === 'GET' || method === 'HEAD') return json(await listPeople(db, session));
    if (method !== 'POST') return notAllowed('GET, HEAD, POST');
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    return body === null ? badRequest() : addPerson(db, session, body, now);
  }

  const resets = match[2] !== undefined;
  if (method !== (resets ? 'POST' : 'DELETE')) return notAllowed(resets ? 'POST' : 'DELETE');
  const id = Number(match[1]);
  const person = await db.prepare('SELECT username, manages_accounts AS manages FROM accounts WHERE id = ?1').bind(id).first<{ username: string; manages: number }>();
  if (person === null) return notFound();
  if (person.manages === 1) return forbidden();
  if (!(await useConfirmation(db, session, now))) return json({ error: 'not_confirmed' }, 403);

  if (!resets) {
    await db.batch(accountRemovalStatements(String(id)).map((sql) => db.prepare(sql)));
    return json(await listPeople(db, session));
  }
  const password = generatePassword();
  const record = await hashPassword(password);
  await db.batch([
    db.prepare('UPDATE accounts SET password_hash = ?1, password_salt = ?2, password_iterations = ?3 WHERE id = ?4').bind(record.hash, record.salt, record.iterations, id),
    db.prepare('DELETE FROM sessions WHERE account_id = ?1').bind(id),
    forgetAccountFailures(db, accountSubject(person.username)),
  ]);
  const answer: NewPassword = { username: person.username, password, people: await listPeople(db, session) };
  return json(answer);
}
