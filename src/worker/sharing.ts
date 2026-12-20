import { LIMITS, type WorkspaceCopy } from '../shared/api';

export interface Recipient {
  id: number;
  name: string;
}

export async function findRecipient(db: D1Database, fromAccountId: number, value: unknown): Promise<Recipient | null> {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value === fromAccountId) return null;
  return db.prepare('SELECT id, display_name AS name FROM accounts WHERE id = ?1').bind(value).first<Recipient>();
}

async function total(db: D1Database, sql: string, accountId: number): Promise<number> {
  return (await db.prepare(sql).bind(accountId).first<{ total: number }>())?.total ?? 0;
}

export async function copyProject(db: D1Database, projectId: number, toAccountId: number, copiedFrom: string, titleStart: string, now: number): Promise<number | null> {
  if ((await total(db, 'SELECT COUNT(*) AS total FROM projects WHERE owner_id = ?1', toAccountId)) >= LIMITS.projectsPerAccount) return null;
  const copy = await db
    .prepare(
      `INSERT INTO projects (owner_id, kind, title, goal, stage, event_date, created_at, updated_at, copied_from)
       SELECT ?2, kind, substr(?5 || title, 1, ?6), goal, stage, event_date, ?3, ?3, ?4 FROM projects WHERE id = ?1 RETURNING id`,
    )
    .bind(projectId, toAccountId, now, copiedFrom, titleStart, LIMITS.projectTitle)
    .first<{ id: number }>();
  if (copy === null) return null;
  await db.batch([
    db.prepare('INSERT INTO project_members (project_id, account_id, added_at) VALUES (?1, ?2, ?3)').bind(copy.id, toAccountId, now),
    db
      .prepare(
        `INSERT INTO project_partners (project_id, name, organization, role, contact, created_at)
         SELECT ?2, name, organization, role, contact, created_at FROM project_partners WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId, copy.id),
    db
      .prepare(
        `INSERT INTO project_ideas (project_id, text, status, created_by, created_at)
         SELECT ?2, text, status, created_by, created_at FROM project_ideas WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId, copy.id),
    db
      .prepare(
        `INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
         SELECT ?2, item_key, title, detail, path, note, added_by, created_at FROM project_materials WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId, copy.id),
    db
      .prepare(
        `INSERT INTO project_sections (project_id, position, heading, body, created_at)
         SELECT ?2, position, heading, body, created_at FROM project_sections WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId, copy.id),
    db
      .prepare(
        `INSERT INTO project_tasks (project_id, text, owner_name, due_on, done_at, created_at)
         SELECT ?2, text, owner_name, due_on, done_at, created_at FROM project_tasks WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId, copy.id),
  ]);
  return copy.id;
}

export async function copyList(db: D1Database, listId: number, to: Recipient, fromName: string, now: number): Promise<boolean> {
  if ((await total(db, 'SELECT COUNT(*) AS total FROM lists WHERE owner_id = ?1', to.id)) >= LIMITS.listsPerAccount) return false;
  const copy = await db
    .prepare(
      `INSERT INTO lists (owner_id, kind, title, copied_from, created_at, updated_at)
       SELECT ?2, kind, title, ?4, ?3, ?3 FROM lists WHERE id = ?1 RETURNING id`,
    )
    .bind(listId, to.id, now, fromName)
    .first<{ id: number }>();
  if (copy === null) return false;
  await db
    .prepare(
      `INSERT INTO list_items (list_id, name, about, contact, place, held, attendance, audience, link, note, done_at, created_at)
       SELECT ?2, name, about, contact, place, held, attendance, audience, link, note, done_at, created_at FROM list_items WHERE list_id = ?1 ORDER BY id`,
    )
    .bind(listId, copy.id)
    .run();
  return true;
}

export async function copyWorkspace(db: D1Database, fromAccountId: number, fromName: string, to: Recipient, now: number): Promise<WorkspaceCopy> {
  const [projects, lists] = await db.batch([
    db.prepare('SELECT id FROM projects WHERE owner_id = ?1 AND archived_at IS NULL ORDER BY id').bind(fromAccountId),
    db.prepare('SELECT id FROM lists WHERE owner_id = ?1 ORDER BY id').bind(fromAccountId),
  ]);
  const sent: WorkspaceCopy = { to: to.name, projects: 0, lists: 0, pins: 0 };
  for (const { id } of projects!.results as Array<{ id: number }>) {
    if ((await copyProject(db, id, to.id, fromName, '', now)) !== null) sent.projects += 1;
  }
  for (const { id } of lists!.results as Array<{ id: number }>) {
    if (await copyList(db, id, to, fromName, now)) sent.lists += 1;
  }
  const room = LIMITS.pinsPerAccount - (await total(db, 'SELECT COUNT(*) AS total FROM pins WHERE account_id = ?1', to.id));
  const pins = await db
    .prepare(
      `INSERT INTO pins (account_id, item_key, title, detail, path, note, created_at)
       SELECT ?2, item_key, title, detail, path, note, ?3 FROM pins
       WHERE account_id = ?1 AND item_key NOT IN (SELECT item_key FROM pins WHERE account_id = ?2)
       ORDER BY id LIMIT ?4`,
    )
    .bind(fromAccountId, to.id, now, Math.max(0, room))
    .run();
  sent.pins = pins.meta.changes;
  return sent;
}
