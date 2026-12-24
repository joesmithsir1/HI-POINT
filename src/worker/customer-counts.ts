import { COUNT_BOUGHT, COUNT_HEARD, COUNT_USED, type CountAnswer, type CustomerCount, type CustomerCounts } from '../shared/api';
import { centralDay } from '../shared/dates';
import { json, readJsonObject } from './http';
import { badRequest } from './input';

const MAX_BODY_CHARACTERS = 1024;
const DAYS_SHOWN = 370;
const ONE = 'on_date = ?1 AND used = ?2 AND first_visit = ?3 AND bought = ?4 AND heard = ?5';

function readAnswer(body: Record<string, unknown> | null): CountAnswer | null {
  if (body === null) return null;
  const used = COUNT_USED.find((each) => each.id === body.used)?.id;
  const bought = body.bought === '' ? '' : COUNT_BOUGHT.find((each) => each === body.bought);
  const heard = body.heard === '' ? '' : COUNT_HEARD.find((each) => each === body.heard);
  if (used === undefined || bought === undefined || heard === undefined || typeof body.firstVisit !== 'boolean') return null;
  return { used, firstVisit: body.firstVisit, bought, heard };
}

async function today(db: D1Database, date: string): Promise<number> {
  return (await db.prepare('SELECT COALESCE(SUM(people), 0) AS total FROM customer_counts WHERE on_date = ?1').bind(date).first<{ total: number }>())!.total;
}

export async function readCustomerCounts(db: D1Database, now: number): Promise<Response> {
  const date = centralDay(now);
  const { results } = await db
    .prepare(
      `SELECT on_date AS onDate, used, first_visit AS firstVisit, bought, heard, people FROM customer_counts
       WHERE on_date > DATE(?1, '-${DAYS_SHOWN} days') ORDER BY on_date, used, first_visit, bought, heard`,
    )
    .bind(date)
    .all<Omit<CustomerCount, 'firstVisit'> & { firstVisit: number }>();
  const answer: CustomerCounts = { today: date, counts: results.map((row) => ({ ...row, firstVisit: row.firstVisit === 1 })) };
  return json(answer);
}

export async function customerCountsRoute(request: Request, db: D1Database, now: number, path: string, countsOnly: boolean): Promise<Response> {
  const date = centralDay(now);
  if (path === '/api/customer-counts/today') {
    if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD' });
    return json({ onDate: date, people: await today(db, date) });
  }
  if (request.method === 'GET' || request.method === 'HEAD') return countsOnly ? json({ error: 'forbidden' }, 403) : readCustomerCounts(db, now);
  if (request.method !== 'POST' && request.method !== 'DELETE') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, POST, DELETE' });
  const answer = readAnswer(await readJsonObject(request, MAX_BODY_CHARACTERS));
  if (answer === null) return badRequest();
  const values = [date, answer.used, answer.firstVisit ? 1 : 0, answer.bought, answer.heard];
  if (request.method === 'POST') {
    await db
      .prepare(
        `INSERT INTO customer_counts (on_date, used, first_visit, bought, heard, people) VALUES (?1, ?2, ?3, ?4, ?5, 1)
         ON CONFLICT (on_date, used, first_visit, bought, heard) DO UPDATE SET people = people + 1`,
      )
      .bind(...values)
      .run();
    return json({ onDate: date, people: await today(db, date) }, 201);
  }
  await db.batch([
    db.prepare(`DELETE FROM customer_counts WHERE ${ONE} AND people = 1`).bind(...values),
    db.prepare(`UPDATE customer_counts SET people = people - 1 WHERE ${ONE} AND people > 1`).bind(...values),
  ]);
  return json({ onDate: date, people: await today(db, date) });
}
