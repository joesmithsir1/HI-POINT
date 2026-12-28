import { LIMITS, type WorkspaceCopy, type WorkspaceExtra } from '../shared/api';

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

const NEW_PROJECT = '(SELECT MAX(id) FROM projects)';
const NEW_LIST = '(SELECT MAX(id) FROM lists)';

function projectCopy(db: D1Database, projectId: number, toAccountId: number, copiedFrom: string, titleStart: string, now: number): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `INSERT INTO projects (owner_id, kind, title, goal, stage, event_date, created_at, updated_at, copied_from, budget_cents)
         SELECT ?2, kind, substr(?5 || title, 1, ?6), goal, stage, event_date, ?3, ?3, ?4, budget_cents FROM projects WHERE id = ?1 RETURNING id`,
      )
      .bind(projectId, toAccountId, now, copiedFrom, titleStart, LIMITS.projectTitle),
    db
      .prepare(`INSERT INTO project_members (project_id, account_id, added_at) SELECT ${NEW_PROJECT}, ?2, ?3 FROM projects WHERE id = ?1`)
      .bind(projectId, toAccountId, now),
    db
      .prepare(
        `INSERT INTO project_partners (project_id, name, organization, role, contact, created_at)
         SELECT ${NEW_PROJECT}, name, organization, role, contact, created_at FROM project_partners WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId),
    db
      .prepare(
        `INSERT INTO project_ideas (project_id, text, status, created_by, created_at)
         SELECT ${NEW_PROJECT}, text, status, created_by, created_at FROM project_ideas WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId),
    db
      .prepare(
        `INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
         SELECT ${NEW_PROJECT}, item_key, title, detail, path, note, added_by, created_at FROM project_materials WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId),
    db
      .prepare(
        `INSERT INTO project_sections (project_id, position, heading, body, created_at)
         SELECT ${NEW_PROJECT}, position, heading, body, created_at FROM project_sections WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId),
    db
      .prepare(
        `INSERT INTO project_tasks (project_id, text, owner_name, due_on, state, done_at, created_at)
         SELECT ${NEW_PROJECT}, text, owner_name, due_on, state, done_at, created_at FROM project_tasks WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId),
    db
      .prepare(`INSERT INTO project_milestones (project_id, title, on_date, done_at, created_at) SELECT ${NEW_PROJECT}, title, on_date, done_at, created_at FROM project_milestones WHERE project_id = ?1 ORDER BY id`)
      .bind(projectId),
    db
      .prepare(
        `INSERT INTO project_costs (project_id, name, amount_cents, paid_at, note, added_by, created_at)
         SELECT ${NEW_PROJECT}, name, amount_cents, paid_at, note, added_by, created_at FROM project_costs WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId),
    db
      .prepare(
        `INSERT INTO project_panels (project_id, kind, ref_key, title, body, col, row, width, height, x, y, w, h, z, created_at)
         SELECT ${NEW_PROJECT}, kind, ref_key, title, body, col, row, width, height, x, y, w, h, z, created_at FROM project_panels WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId),
    db.prepare(`INSERT INTO project_spots (project_id, spot, kind, name, position) SELECT ${NEW_PROJECT}, spot, kind, name, position FROM project_spots WHERE project_id = ?1`).bind(projectId),
    db
      .prepare(
        `INSERT INTO project_things (project_id, spot, kind, ref_key, title, detail, added_by, created_at)
         SELECT ${NEW_PROJECT}, spot, kind, ref_key, title, detail, added_by, created_at FROM project_things WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId),
    db.prepare(`INSERT INTO project_shapes (project_id, type, scale, reach, purposes, parts) SELECT ${NEW_PROJECT}, type, scale, reach, purposes, parts FROM project_shapes WHERE project_id = ?1`).bind(projectId),
    db
      .prepare(
        `INSERT INTO project_shopping (project_id, name, url, price_cents, quantity, note, bought_at, added_by, created_at)
         SELECT ${NEW_PROJECT}, name, url, price_cents, quantity, note, bought_at, added_by, created_at FROM project_shopping WHERE project_id = ?1 ORDER BY id`,
      )
      .bind(projectId),
  ];
}

function listCopy(db: D1Database, listId: number, toAccountId: number, copiedFrom: string, now: number): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `INSERT INTO lists (owner_id, kind, title, copied_from, created_at, updated_at)
         SELECT ?2, kind, title, ?4, ?3, ?3 FROM lists WHERE id = ?1 RETURNING id`,
      )
      .bind(listId, toAccountId, now, copiedFrom),
    db
      .prepare(
        `INSERT INTO list_items (list_id, name, about, contact, place, held, attendance, audience, link, note, done_at, created_at)
         SELECT ${NEW_LIST}, name, about, contact, place, held, attendance, audience, link, note, done_at, created_at FROM list_items WHERE list_id = ?1 ORDER BY id`,
      )
      .bind(listId),
  ];
}

export async function copyProject(db: D1Database, projectId: number, toAccountId: number, copiedFrom: string, titleStart: string, now: number): Promise<number | null> {
  if ((await total(db, 'SELECT COUNT(*) AS total FROM projects WHERE owner_id = ?1', toAccountId)) >= LIMITS.projectsPerAccount) return null;
  const [copy] = await db.batch<{ id: number }>(projectCopy(db, projectId, toAccountId, copiedFrom, titleStart, now));
  return copy!.results[0]?.id ?? null;
}

export async function copyList(db: D1Database, listId: number, to: Recipient, fromName: string, now: number): Promise<boolean> {
  if ((await total(db, 'SELECT COUNT(*) AS total FROM lists WHERE owner_id = ?1', to.id)) >= LIMITS.listsPerAccount) return false;
  const [copy] = await db.batch<{ id: number }>(listCopy(db, listId, to.id, fromName, now));
  return copy!.results.length === 1;
}

const CONTACT_COPY = `INSERT INTO contacts (owner_id, name, role, organization, phone, email, website, address, other, note, kinds, copied_from, created_at, updated_at)
     SELECT ?2, name, role, organization, phone, email, website, address, other, note, kinds, ?4, ?3, ?3 FROM contacts`;
const CONTACT_COUNT = 'SELECT COUNT(*) AS total FROM contacts WHERE owner_id = ?1';

export async function copyContact(db: D1Database, contactId: number, to: Recipient, fromName: string, now: number): Promise<boolean> {
  if ((await total(db, CONTACT_COUNT, to.id)) >= LIMITS.contactsPerAccount) return false;
  return (await db.prepare(`${CONTACT_COPY} WHERE id = ?1`).bind(contactId, to.id, now, fromName).run()).meta.changes === 1;
}

const EXTRAS: WorkspaceExtra[] = ['todos', 'reminders', 'events', 'journal', 'contacts'];

export function readExtras(body: Record<string, unknown>): WorkspaceExtra[] | null {
  if (body.include === undefined) return [];
  if (!Array.isArray(body.include) || body.include.some((entry) => !EXTRAS.includes(entry))) return null;
  return EXTRAS.filter((extra) => (body.include as unknown[]).includes(extra));
}

async function copyRows(db: D1Database, sql: string, count: string, limit: number, fromAccountId: number, to: Recipient, fromName: string, now: number): Promise<number> {
  const room = Math.max(0, limit - (await total(db, count, to.id)));
  return (await db.prepare(`${sql} ORDER BY id LIMIT ?5`).bind(fromAccountId, to.id, now, fromName, room).run()).meta.changes;
}

export async function copyWorkspace(db: D1Database, fromAccountId: number, fromName: string, to: Recipient, include: WorkspaceExtra[], now: number): Promise<WorkspaceCopy> {
  const [projects, lists] = await db.batch<{ id: number }>([
    db
      .prepare('SELECT id FROM projects WHERE owner_id = ?1 AND archived_at IS NULL ORDER BY id LIMIT MAX(0, ?3 - (SELECT COUNT(*) FROM projects WHERE owner_id = ?2))')
      .bind(fromAccountId, to.id, LIMITS.projectsPerAccount),
    db.prepare('SELECT id FROM lists WHERE owner_id = ?1 ORDER BY id LIMIT MAX(0, ?3 - (SELECT COUNT(*) FROM lists WHERE owner_id = ?2))').bind(fromAccountId, to.id, LIMITS.listsPerAccount),
  ]);
  const sent: WorkspaceCopy = { to: to.name, projects: 0, lists: 0, pins: 0, todos: 0, reminders: 0, events: 0, journal: 0, contacts: 0 };
  const copies = [
    ...projects!.results.map(({ id }) => projectCopy(db, id, to.id, fromName, '', now)),
    ...lists!.results.map(({ id }) => listCopy(db, id, to.id, fromName, now)),
  ];
  if (copies.length > 0) await db.batch(copies.flat());
  sent.projects = projects!.results.length;
  sent.lists = lists!.results.length;
  sent.pins = await copyRows(
    db,
    `INSERT INTO pins (account_id, item_key, title, detail, path, note, created_at, copied_from)
     SELECT ?2, item_key, title, detail, path, note, ?3, ?4 FROM pins
     WHERE account_id = ?1 AND item_key NOT IN (SELECT item_key FROM pins WHERE account_id = ?2)`,
    'SELECT COUNT(*) AS total FROM pins WHERE account_id = ?1',
    LIMITS.pinsPerAccount,
    fromAccountId,
    to,
    fromName,
    now,
  );
  if (include.includes('todos')) {
    sent.todos = await copyRows(
      db,
      'INSERT INTO todos (account_id, text, created_at, done_at, copied_from) SELECT ?2, text, ?3, done_at, ?4 FROM todos WHERE account_id = ?1',
      'SELECT COUNT(*) AS total FROM todos WHERE account_id = ?1',
      LIMITS.todosPerAccount,
      fromAccountId,
      to,
      fromName,
      now,
    );
  }
  for (const [extra, kind] of [
    ['reminders', 'reminder'],
    ['events', 'event'],
  ] as const) {
    if (!include.includes(extra)) continue;
    sent[extra] = await copyRows(
      db,
      `INSERT INTO calendar_items (account_id, kind, title, on_date, at_time, note, created_at, done_at, copied_from)
       SELECT ?2, kind, title, on_date, at_time, note, ?3, done_at, ?4 FROM calendar_items WHERE account_id = ?1 AND kind = '${kind}'`,
      'SELECT COUNT(*) AS total FROM calendar_items WHERE account_id = ?1',
      LIMITS.calendarItemsPerAccount,
      fromAccountId,
      to,
      fromName,
      now,
    );
  }
  if (include.includes('journal')) {
    sent.journal = await copyRows(
      db,
      'INSERT INTO journal_entries (account_id, entry_date, text, created_at, copied_from) SELECT ?2, entry_date, text, ?3, ?4 FROM journal_entries WHERE account_id = ?1',
      'SELECT COUNT(*) AS total FROM journal_entries WHERE account_id = ?1',
      LIMITS.journalEntriesPerAccount,
      fromAccountId,
      to,
      fromName,
      now,
    );
  }
  if (include.includes('contacts')) {
    sent.contacts = await copyRows(db, `${CONTACT_COPY} WHERE owner_id = ?1`, CONTACT_COUNT, LIMITS.contactsPerAccount, fromAccountId, to, fromName, now);
  }
  return sent;
}
