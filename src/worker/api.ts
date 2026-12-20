import type { Env } from './env';
import { listFacts } from './facts';
import { isSameOrigin, json, readJsonObject } from './http';
import { changePassword } from './password-change';
import type { Session } from './sessions';
import { addTodo, readWorkspace, remove, savePin, updatePin, updateTodo } from './workspace';

const MAX_BODY_CHARACTERS = 16384;
const ITEM_PATH = /^\/api\/(pins|todos)\/([1-9][0-9]{0,14})$/;

const notFound = (): Response => json({ error: 'not_found' }, 404);
const notAllowed = (allow: string): Response => json({ error: 'method_not_allowed' }, 405, { Allow: allow });

export async function apiRoute(request: Request, env: Env, session: Session, now: number, path: string): Promise<Response> {
  const method = request.method;
  const db = env.DB;
  const account = session.accountId;

  if (method === 'GET' || method === 'HEAD') {
    if (path === '/api/facts') return listFacts(db);
    if (path === '/api/workspace') return readWorkspace(db, account);
    return notFound();
  }
  if (!isSameOrigin(request)) return json({ error: 'forbidden' }, 403);

  const item = ITEM_PATH.exec(path);
  if (item !== null) {
    const table = item[1] as 'pins' | 'todos';
    const id = Number(item[2]);
    if (method === 'DELETE') return remove(db, table, account, id);
    if (method !== 'PATCH') return notAllowed('PATCH, DELETE');
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    if (body === null) return json({ error: 'bad_request' }, 400);
    return table === 'pins' ? updatePin(db, account, id, body, now) : updateTodo(db, account, id, body, now);
  }

  if (path !== '/api/pins' && path !== '/api/todos' && path !== '/api/password') return notFound();
  if (method !== 'POST') return notAllowed('POST');
  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  if (body === null) return json({ error: 'bad_request' }, 400);
  if (path === '/api/pins') return savePin(db, account, body, now);
  if (path === '/api/todos') return addTodo(db, account, body, now);
  return changePassword(db, session, body, now);
}
