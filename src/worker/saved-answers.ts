import { jsonText } from './http';

const LONGEST_SAVED = 600_000;

export const answersChanged = (db: D1Database): D1PreparedStatement => db.prepare('UPDATE answers_version SET number = number + 1');

export async function savedAnswer(db: D1Database, version: string, path: string, make: (db: D1Database) => Promise<Response>): Promise<Response> {
  if (version === '') return make(db);
  const saved = await db
    .prepare(
      `SELECT answers_version.number || ' ' || ?2 AS madeFor, saved_answers.body AS body
       FROM answers_version LEFT JOIN saved_answers ON saved_answers.path = ?1 AND saved_answers.made_for = answers_version.number || ' ' || ?2`,
    )
    .bind(path, version)
    .first<{ madeFor: string; body: string | null }>();
  if (saved !== null && saved.body !== null) return jsonText(saved.body);
  const made = await make(db);
  if (!made.ok) return made;
  const body = await made.text();
  if (saved !== null && body.length <= LONGEST_SAVED) {
    await db
      .prepare('INSERT INTO saved_answers (path, made_for, body) VALUES (?1, ?2, ?3) ON CONFLICT (path) DO UPDATE SET made_for = excluded.made_for, body = excluded.body')
      .bind(path, saved.madeFor, body)
      .all()
      .catch(() => undefined);
  }
  return jsonText(body);
}
