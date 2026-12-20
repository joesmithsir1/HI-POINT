import type { Fact } from '../shared/api';
import { json } from './http';

export async function listFacts(db: D1Database): Promise<Response> {
  const { results } = await db.prepare('SELECT slug, category, path, label, value, basis FROM facts ORDER BY position').all<Fact>();
  return json(results);
}
