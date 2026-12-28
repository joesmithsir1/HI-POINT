import {
  BOARD,
  type DeskPlace,
  LIMITS,
  PANEL_KINDS,
  pictureIdOf,
  TASK_STATUSES,
  type AccountName,
  type Deadline,
  type IdeaStatus,
  type Project,
  type ProjectIdea,
  type ProjectKind,
  type ProjectMaterial,
  type PanelRect,
  type ProjectCost,
  type ProjectMember,
  type ProjectMilestone,
  type ProjectPanel,
  type ProjectPartner,
  type ProjectSection,
  type ProjectShapeChange,
  type ProjectSpot,
  type ProjectStage,
  type ProjectSummary,
  type ProjectTask,
  type ProjectThing,
  type ShoppingItem,
} from '../shared/api';
import { DEFAULT_VIEW, firstFree, freeSpot, gridPlace } from '../shared/board';
import { arrange, readView } from './desk';
import { layOutDesk } from './project-desk';
import { changeSpace, forgetThing, laySpots, SPOTS, THINGS } from './project-space';
import { readShape, shapeOf, shapeStatements, SHAPE_COLUMNS } from './project-shape';
import { isIsoDate } from '../shared/dates';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import type { Session } from './sessions';
import { copyProject, findRecipient } from './sharing';
import { linkTarget } from './workspace';

const MAX_BODY_CHARACTERS = 32768;
const PATH = /^\/api\/projects(?:\/([1-9][0-9]{0,9})(?:\/(ideas|materials|sections|tasks|partners|panels|shopping|milestones|costs|members|send|copy|layout|seen|shape|spots|things)(?:\/([1-9][0-9]{0,9}))?)?)?$/;
const KINDS: ProjectKind[] = ['event', 'project'];
const STAGES: ProjectStage[] = ['brainstorm', 'plan', 'final'];
const IDEA_STATUSES: IdeaStatus[] = ['open', 'kept', 'set_aside'];
const PANEL_SIZES: Record<(typeof PANEL_KINDS)[number], [number, number]> = {
  note: [4, 4],
  plan: [6, 12],
  tasks: [4, 6],
  ideas: [4, 6],
  materials: [4, 6],
  material: [4, 4],
  partners: [4, 4],
  shopping: [4, 6],
  picture: [4, 5],
  timeline: [8, 5],
  budget: [4, 6],
};
const SINGLE_PANELS: Array<(typeof PANEL_KINDS)[number]> = ['plan', 'timeline', 'budget'];
const CHILD_TABLES = {
  ideas: 'project_ideas',
  materials: 'project_materials',
  sections: 'project_sections',
  tasks: 'project_tasks',
  partners: 'project_partners',
  panels: 'project_panels',
  shopping: 'project_shopping',
  milestones: 'project_milestones',
  costs: 'project_costs',
} as const;
const CHILD_LIMITS = {
  ideas: LIMITS.ideasPerProject,
  materials: LIMITS.materialsPerProject,
  sections: LIMITS.sectionsPerProject,
  tasks: LIMITS.tasksPerProject,
  partners: LIMITS.partnersPerProject,
  panels: LIMITS.panelsPerProject,
  shopping: LIMITS.shoppingPerProject,
  milestones: LIMITS.milestonesPerProject,
  costs: LIMITS.costsPerProject,
} as const;

type Collection = keyof typeof CHILD_TABLES;
type Body = Record<string, unknown>;

interface SummaryRow extends Omit<ProjectSummary, 'isOwner' | 'archived' | 'memberNames' | 'copyUnseen'> {
  ownerId: number;
  archivedAt: number | null;
  copySeenAt: number | null;
}

const SUMMARY = `SELECT projects.id AS id, kind, title, goal, stage, event_date AS eventDate, projects.copied_from AS copiedFrom, projects.copy_seen_at AS copySeenAt, owner.display_name AS ownerName, projects.owner_id AS ownerId,
    projects.archived_at AS archivedAt, projects.created_at AS createdAt, projects.updated_at AS updatedAt, projects.budget_cents AS budgetCents,
    (SELECT COUNT(*) FROM project_ideas WHERE project_id = projects.id AND status <> 'set_aside') AS ideas,
    (SELECT COUNT(*) FROM project_materials WHERE project_id = projects.id) AS materials,
    (SELECT COUNT(*) FROM project_tasks WHERE project_id = projects.id AND done_at IS NOT NULL) AS tasksDone,
    (SELECT COUNT(*) FROM project_tasks WHERE project_id = projects.id) AS tasksTotal
  FROM projects
  JOIN accounts AS owner ON owner.id = projects.owner_id
  JOIN project_members AS mine ON mine.project_id = projects.id AND mine.account_id = ?1`;

const MEMBERS = `SELECT project_members.project_id AS projectId, accounts.id AS accountId, accounts.display_name AS name
  FROM project_members
  JOIN accounts ON accounts.id = project_members.account_id
  JOIN projects ON projects.id = project_members.project_id`;
const MEMBER_ORDER = 'ORDER BY accounts.id = projects.owner_id DESC, accounts.display_name COLLATE NOCASE';

function summarize(row: SummaryRow, session: Session, memberNames: string[]): ProjectSummary {
  const { ownerId, archivedAt, copySeenAt, ...rest } = row;
  const isOwner = ownerId === session.accountId;
  return { ...rest, isOwner, copyUnseen: isOwner && rest.copiedFrom !== '' && copySeenAt === null, archived: archivedAt !== null, memberNames };
}

export async function readDeadlines(db: D1Database, session: Session): Promise<Response> {
  const mine = (table: string): string =>
    `FROM ${table} AS item JOIN projects ON projects.id = item.project_id JOIN project_members AS mine ON mine.project_id = projects.id AND mine.account_id = ?1
     WHERE projects.archived_at IS NULL AND item.done_at IS NULL`;
  const { results } = await db
    .prepare(
      `SELECT 'task' AS kind, item.id AS id, projects.id AS projectId, projects.title AS projectTitle, item.text AS title, item.due_on AS onDate, item.owner_name AS ownerName
       ${mine('project_tasks')} AND item.due_on <> ''
       UNION ALL
       SELECT 'milestone', item.id, projects.id, projects.title, item.title, item.on_date, ''
       ${mine('project_milestones')}
       ORDER BY onDate, projectTitle COLLATE NOCASE, kind, id`,
    )
    .bind(session.accountId)
    .all<Deadline>();
  return json(results);
}

export async function listAccountNames(db: D1Database, session: Session): Promise<Response> {
  const { results } = await db.prepare('SELECT id, display_name AS name FROM accounts ORDER BY display_name COLLATE NOCASE').all<Omit<AccountName, 'isSelf'>>();
  return json(results.map((account): AccountName => ({ ...account, isSelf: account.id === session.accountId })));
}

async function listProjects(db: D1Database, session: Session): Promise<Response> {
  const [projects, members] = await db.batch([
    db.prepare(`${SUMMARY} ORDER BY projects.archived_at IS NOT NULL, projects.updated_at DESC, projects.id DESC`).bind(session.accountId),
    db
      .prepare(`${MEMBERS} WHERE project_members.project_id IN (SELECT project_id FROM project_members WHERE account_id = ?1) ${MEMBER_ORDER}`)
      .bind(session.accountId),
  ]);
  const names = new Map<number, string[]>();
  for (const row of (members?.results ?? []) as Array<{ projectId: number; name: string }>) names.set(row.projectId, [...(names.get(row.projectId) ?? []), row.name]);
  return json(((projects?.results ?? []) as unknown as SummaryRow[]).map((row) => summarize(row, session, names.get(row.id) ?? [])));
}

async function findSummary(db: D1Database, session: Session, id: number): Promise<SummaryRow | null> {
  return db.prepare(`${SUMMARY} WHERE projects.id = ?2`).bind(session.accountId, id).first<SummaryRow>();
}

export async function readProject(db: D1Database, session: Session, id: number, status = 200): Promise<Response> {
  const summary = await findSummary(db, session, id);
  if (summary === null) return notFound();
  const [members, partners, ideas, materials, sections, tasks, panels, shopping, milestones, costs, shape, shapeChanges, spots, things] = await db.batch([
    db.prepare(`${MEMBERS} WHERE project_members.project_id = ?1 ${MEMBER_ORDER}`).bind(id),
    db.prepare('SELECT id, name, organization, role, contact FROM project_partners WHERE project_id = ?1 ORDER BY name COLLATE NOCASE, id').bind(id),
    db.prepare('SELECT id, text, status, created_by AS createdBy, created_at AS createdAt FROM project_ideas WHERE project_id = ?1 ORDER BY created_at, id').bind(id),
    db
      .prepare(
        `SELECT id, item_key AS itemKey, title, detail, path, note, added_by AS addedBy, created_at AS createdAt
         FROM project_materials WHERE project_id = ?1 ORDER BY created_at, id`,
      )
      .bind(id),
    db.prepare('SELECT id, heading, body FROM project_sections WHERE project_id = ?1 ORDER BY position, id').bind(id),
    db
      .prepare(
        `SELECT id, text, owner_name AS ownerName, due_on AS dueOn, CASE WHEN done_at IS NULL THEN state ELSE 'done' END AS status, done_at AS doneAt, created_at AS createdAt
         FROM project_tasks WHERE project_id = ?1 ORDER BY created_at, id`,
      )
      .bind(id),
    db.prepare('SELECT id, kind, ref_key AS refKey, title, body, col, row, width, height, x, y, w, h, z FROM project_panels WHERE project_id = ?1 ORDER BY z, id').bind(id),
    db
      .prepare(
        `SELECT id, name, url, price_cents AS priceCents, quantity, note, bought_at AS boughtAt, added_by AS addedBy, created_at AS createdAt
         FROM project_shopping WHERE project_id = ?1 ORDER BY created_at, id`,
      )
      .bind(id),
    db.prepare('SELECT id, title, on_date AS onDate, done_at AS doneAt, created_at AS createdAt FROM project_milestones WHERE project_id = ?1 ORDER BY on_date, id').bind(id),
    db
      .prepare('SELECT id, name, amount_cents AS amountCents, paid_at AS paidAt, note, added_by AS addedBy, created_at AS createdAt FROM project_costs WHERE project_id = ?1 ORDER BY created_at, id')
      .bind(id),
    db.prepare(`SELECT ${SHAPE_COLUMNS} FROM project_shapes WHERE project_id = ?1`).bind(id),
    db.prepare('SELECT id, text, changed_by AS changedBy, changed_at AS changedAt FROM project_shape_changes WHERE project_id = ?1 ORDER BY changed_at DESC, id DESC').bind(id),
    db.prepare(SPOTS).bind(id),
    db.prepare(THINGS).bind(id),
  ]);
  const people = ((members?.results ?? []) as Array<{ accountId: number; name: string }>).map(
    (row): ProjectMember => ({ accountId: row.accountId, name: row.name, isOwner: row.accountId === summary.ownerId, isSelf: row.accountId === session.accountId }),
  );
  const project: Project = {
    ...summarize(
      summary,
      session,
      people.map((person) => person.name),
    ),
    shape: shapeOf((shape?.results ?? [])[0] as Parameters<typeof shapeOf>[0]),
    shapeChanges: (shapeChanges?.results ?? []) as ProjectShapeChange[],
    spots: (spots?.results ?? []) as ProjectSpot[],
    things: (things?.results ?? []) as ProjectThing[],
    panels: (panels?.results ?? []) as ProjectPanel[],
    members: people,
    partners: (partners?.results ?? []) as ProjectPartner[],
    ideaList: (ideas?.results ?? []) as ProjectIdea[],
    materialList: (materials?.results ?? []) as ProjectMaterial[],
    sections: (sections?.results ?? []) as ProjectSection[],
    tasks: (tasks?.results ?? []) as ProjectTask[],
    shopping: (shopping?.results ?? []) as ShoppingItem[],
    milestones: (milestones?.results ?? []) as ProjectMilestone[],
    costs: (costs?.results ?? []) as ProjectCost[],
  };
  return json(project, status);
}

function oneOf<T extends string>(value: unknown, allowed: T[]): T | null {
  return typeof value === 'string' && (allowed as string[]).includes(value) ? (value as T) : null;
}

function dateOrEmpty(value: unknown): string | null {
  if (value === '') return '';
  return typeof value === 'string' && isIsoDate(value) ? value : null;
}

function optional<T>(body: Body, key: string, read: (value: unknown) => T | null): T | null | undefined {
  return body[key] === undefined ? undefined : read(body[key]);
}

function storeLink(value: unknown): string | null {
  if (value === '') return '';
  const link = text(value, LIMITS.path);
  return link !== null && /^https:\/\/[^\s]+$/.test(link) ? link : null;
}

function whole(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : null;
}

function starting<Item>(value: unknown, read: (item: unknown) => Item | null): Item[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > LIMITS.startingItems) return null;
  const items = value.map(read);
  return items.includes(null) ? null : (items as Item[]);
}

function startingSection(value: unknown): { heading: string; body: string } | null {
  if (typeof value !== 'object' || value === null) return null;
  const heading = text((value as Body).heading, LIMITS.sectionHeading);
  const body = text((value as Body).body ?? '', LIMITS.sectionBody, 0);
  return heading === null || body === null ? null : { heading, body };
}

async function createProject(db: D1Database, session: Session, body: Body, now: number): Promise<Response> {
  const kind = oneOf(body.kind, KINDS);
  const title = text(body.title, LIMITS.projectTitle);
  const goal = text(body.goal, LIMITS.projectGoal, 0);
  const eventDate = dateOrEmpty(body.eventDate ?? '');
  const sections = starting(body.sections, startingSection);
  const tasks = starting(body.tasks, (value) => text(value, LIMITS.taskText));
  if (kind === null || title === null || goal === null || eventDate === null || sections === null || tasks === null) return badRequest();
  const owned = await db.prepare('SELECT COUNT(*) AS total FROM projects WHERE owner_id = ?1').bind(session.accountId).first<{ total: number }>();
  if ((owned?.total ?? 0) >= LIMITS.projectsPerAccount) return limitReached();
  const created = await db
    .prepare(
      `INSERT INTO projects (owner_id, kind, title, goal, stage, event_date, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?7, ?5, ?6, ?6) RETURNING id`,
    )
    .bind(session.accountId, kind, title, goal, eventDate, now, sections.length > 0 ? 'plan' : 'brainstorm')
    .first<{ id: number }>();
  await db.batch([
    db.prepare('INSERT INTO project_members (project_id, account_id, added_at) VALUES (?1, ?2, ?3)').bind(created!.id, session.accountId, now),
    ...sections.map((section, position) =>
      db.prepare('INSERT INTO project_sections (project_id, position, heading, body, created_at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(created!.id, position + 1, section.heading, section.body, now),
    ),
    ...tasks.map((task) => db.prepare('INSERT INTO project_tasks (project_id, text, owner_name, due_on, created_at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(created!.id, task, '', '', now)),
    laySpots(db, created!.id),
    ...(sections.length + tasks.length > 0 ? [layOutDesk(db, created!.id, now)] : []),
  ]);
  return readProject(db, session, created!.id, 201);
}

async function updateProject(db: D1Database, session: Session, project: SummaryRow, body: Body, now: number): Promise<Response> {
  const kind = optional(body, 'kind', (value) => oneOf(value, KINDS));
  const stage = optional(body, 'stage', (value) => oneOf(value, STAGES));
  const title = optional(body, 'title', (value) => text(value, LIMITS.projectTitle));
  const goal = optional(body, 'goal', (value) => text(value, LIMITS.projectGoal, 0));
  const eventDate = optional(body, 'eventDate', dateOrEmpty);
  const archived = body.archived;
  const budget = body.budgetCents === undefined ? undefined : body.budgetCents === null ? 'none' : whole(body.budgetCents, 0, LIMITS.priceCents);
  if ([kind, stage, title, goal, eventDate, budget].includes(null) || (archived !== undefined && typeof archived !== 'boolean')) return badRequest();
  if ([kind, stage, title, goal, eventDate, archived, budget].every((value) => value === undefined)) return badRequest();
  if (archived !== undefined && project.ownerId !== session.accountId) return json({ error: 'forbidden' }, 403);
  await db
    .prepare(
      `UPDATE projects SET kind = ?2, stage = ?3, title = ?4, goal = ?5, event_date = ?6, archived_at = ?7, updated_at = ?8, budget_cents = ?9 WHERE id = ?1`,
    )
    .bind(
      project.id,
      kind ?? project.kind,
      stage ?? project.stage,
      title ?? project.title,
      goal ?? project.goal,
      eventDate ?? project.eventDate,
      archived === undefined ? project.archivedAt : archived ? now : null,
      now,
      budget === undefined ? project.budgetCents : budget === 'none' ? null : budget,
    )
    .run();
  return readProject(db, session, project.id);
}

async function childCount(db: D1Database, collection: Collection, projectId: number): Promise<number> {
  const row = await db.prepare(`SELECT COUNT(*) AS total FROM ${CHILD_TABLES[collection]} WHERE project_id = ?1`).bind(projectId).first<{ total: number }>();
  return row?.total ?? 0;
}

async function addChild(db: D1Database, session: Session, projectId: number, collection: Collection, body: Body, now: number): Promise<Response | null> {
  if (collection === 'materials') {
    const itemKey = text(body.itemKey, LIMITS.itemKey);
    const title = text(body.title, LIMITS.title);
    const detail = text(body.detail, LIMITS.detail, 0);
    const path = linkTarget(body.path);
    const note = text(body.note ?? '', LIMITS.note, 0);
    if (itemKey === null || title === null || detail === null || path === null || note === null) return badRequest();
    const existing = await db.prepare('SELECT id FROM project_materials WHERE project_id = ?1 AND item_key = ?2').bind(projectId, itemKey).first();
    if (existing === null && (await childCount(db, collection, projectId)) >= CHILD_LIMITS[collection]) return limitReached();
    await db
      .prepare(
        `INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT (project_id, item_key) DO UPDATE SET title = excluded.title, detail = excluded.detail, path = excluded.path`,
      )
      .bind(projectId, itemKey, title, detail, path, note, session.displayName, now)
      .run();
    return null;
  }
  if ((await childCount(db, collection, projectId)) >= CHILD_LIMITS[collection]) return limitReached();
  if (collection === 'panels') {
    const kind = oneOf(body.kind, [...PANEL_KINDS]);
    const title = text(body.title ?? '', LIMITS.panelTitle, 0);
    const content = text(body.body ?? '', LIMITS.panelBody, 0);
    const refKey = text(body.refKey ?? '', LIMITS.itemKey, 0);
    if (kind === null || title === null || content === null || refKey === null) return badRequest();
    if ((kind === 'material' || kind === 'picture') !== (refKey !== '')) return badRequest();
    if (SINGLE_PANELS.includes(kind) && (await db.prepare('SELECT id FROM project_panels WHERE project_id = ?1 AND kind = ?2').bind(projectId, kind).first()) !== null) return null;
    if (kind === 'material' || kind === 'picture') {
      const pictureId = pictureIdOf(refKey);
      if (kind === 'picture' && pictureId === null) return badRequest();
      const held =
        kind === 'material'
          ? await db.prepare('SELECT id FROM project_materials WHERE project_id = ?1 AND item_key = ?2').bind(projectId, refKey).first()
          : await db.prepare('SELECT id FROM pictures WHERE id = ?1 AND owner_id = ?2').bind(pictureId, session.accountId).first();
      if (held === null) return notFound();
      const placed = await db.prepare('SELECT id FROM project_panels WHERE project_id = ?1 AND kind = ?2 AND ref_key = ?3').bind(projectId, kind, refKey).first();
      if (placed !== null) return null;
    }
    const view = readView(body.view);
    if (view === null) return badRequest();
    const [width, height] = PANEL_SIZES[kind];
    const { results } = await db.prepare('SELECT col, row, width, height, x, y, w, h, z FROM project_panels WHERE project_id = ?1').bind(projectId).all<PanelRect & DeskPlace>();
    const spot = firstFree(results, width, height);
    const place = gridPlace(spot);
    const { x, y } = freeSpot(results, place.w, place.h, view ?? DEFAULT_VIEW);
    await db
      .prepare('INSERT INTO project_panels (project_id, kind, ref_key, title, body, col, row, width, height, x, y, w, h, z, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)')
      .bind(projectId, kind, refKey, title, content, spot.col, spot.row, width, height, x, y, place.w, place.h, Math.max(0, ...results.map((panel) => panel.z)) + 1, now)
      .run();
    return null;
  }
  if (collection === 'shopping') {
    const name = text(body.name, LIMITS.partnerField);
    const url = storeLink(body.url ?? '');
    const priceCents = body.priceCents === undefined || body.priceCents === null ? undefined : whole(body.priceCents, 0, LIMITS.priceCents);
    const quantity = body.quantity === undefined ? 1 : whole(body.quantity, 1, LIMITS.quantity);
    const note = text(body.note ?? '', LIMITS.note, 0);
    if (name === null || url === null || priceCents === null || quantity === null || note === null) return badRequest();
    await db
      .prepare('INSERT INTO project_shopping (project_id, name, url, price_cents, quantity, note, added_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)')
      .bind(projectId, name, url, priceCents ?? null, quantity, note, session.displayName, now)
      .run();
    return null;
  }
  if (collection === 'milestones') {
    const title = text(body.title, LIMITS.taskText);
    const onDate = typeof body.onDate === 'string' && isIsoDate(body.onDate) ? body.onDate : null;
    if (title === null || onDate === null) return badRequest();
    await db.prepare('INSERT INTO project_milestones (project_id, title, on_date, created_at) VALUES (?1, ?2, ?3, ?4)').bind(projectId, title, onDate, now).run();
    return null;
  }
  if (collection === 'costs') {
    const name = text(body.name, LIMITS.partnerField);
    const amountCents = whole(body.amountCents, 0, LIMITS.priceCents);
    const note = text(body.note ?? '', LIMITS.note, 0);
    if (name === null || amountCents === null || note === null) return badRequest();
    await db
      .prepare('INSERT INTO project_costs (project_id, name, amount_cents, note, added_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
      .bind(projectId, name, amountCents, note, session.displayName, now)
      .run();
    return null;
  }
  if (collection === 'ideas') {
    const idea = text(body.text, LIMITS.ideaText);
    if (idea === null) return badRequest();
    await db
      .prepare(`INSERT INTO project_ideas (project_id, text, status, created_by, created_at) VALUES (?1, ?2, 'open', ?3, ?4)`)
      .bind(projectId, idea, session.displayName, now)
      .run();
    return null;
  }
  if (collection === 'sections') {
    const heading = text(body.heading, LIMITS.sectionHeading);
    const content = text(body.body ?? '', LIMITS.sectionBody, 0);
    if (heading === null || content === null) return badRequest();
    await db
      .prepare(
        `INSERT INTO project_sections (project_id, position, heading, body, created_at)
         VALUES (?1, (SELECT COALESCE(MAX(position), 0) + 1 FROM project_sections WHERE project_id = ?1), ?2, ?3, ?4)`,
      )
      .bind(projectId, heading, content, now)
      .run();
    return null;
  }
  if (collection === 'tasks') {
    const task = text(body.text, LIMITS.taskText);
    const ownerName = text(body.ownerName ?? '', LIMITS.partnerField, 0);
    const dueOn = dateOrEmpty(body.dueOn ?? '');
    if (task === null || ownerName === null || dueOn === null) return badRequest();
    await db
      .prepare('INSERT INTO project_tasks (project_id, text, owner_name, due_on, created_at) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(projectId, task, ownerName, dueOn, now)
      .run();
    return null;
  }
  const name = text(body.name, LIMITS.partnerField);
  const fields = [body.organization, body.role, body.contact].map((value) => text(value ?? '', LIMITS.partnerField, 0));
  if (name === null || fields.includes(null)) return badRequest();
  await db
    .prepare('INSERT INTO project_partners (project_id, name, organization, role, contact, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(projectId, name, fields[0], fields[1], fields[2], now)
    .run();
  return null;
}

async function moveSection(db: D1Database, projectId: number, id: number, direction: 'up' | 'down'): Promise<void> {
  const { results } = await db.prepare('SELECT id, position FROM project_sections WHERE project_id = ?1 ORDER BY position, id').bind(projectId).all<{ id: number; position: number }>();
  const index = results.findIndex((row) => row.id === id);
  const other = results[direction === 'up' ? index - 1 : index + 1];
  if (index === -1 || other === undefined) return;
  await db.batch([
    db.prepare('UPDATE project_sections SET position = ?2 WHERE id = ?1').bind(id, other.position),
    db.prepare('UPDATE project_sections SET position = ?2 WHERE id = ?1').bind(other.id, results[index]!.position),
  ]);
}

async function updateChild(db: D1Database, projectId: number, collection: Collection, id: number, body: Body, now: number): Promise<Response | null> {
  const table = CHILD_TABLES[collection];
  const exists = await db.prepare(`SELECT id FROM ${table} WHERE id = ?1 AND project_id = ?2`).bind(id, projectId).first();
  if (exists === null) return notFound();
  const set = async (columns: Record<string, string | number | null | undefined>): Promise<Response | null> => {
    const entries = Object.entries(columns).filter(([, value]) => value !== undefined);
    if (entries.length === 0) return badRequest();
    await db
      .prepare(`UPDATE ${table} SET ${entries.map(([column], index) => `${column} = ?${index + 2}`).join(', ')} WHERE id = ?1`)
      .bind(id, ...entries.map(([, value]) => value))
      .run();
    return null;
  };
  if (collection === 'panels') {
    const title = optional(body, 'title', (value) => text(value, LIMITS.panelTitle, 0));
    const content = optional(body, 'body', (value) => text(value, LIMITS.panelBody, 0));
    if (title === null || content === null) return badRequest();
    return set({ title, body: content });
  }
  if (collection === 'shopping') {
    const name = optional(body, 'name', (value) => text(value, LIMITS.partnerField));
    const url = optional(body, 'url', storeLink);
    const priceCents = body.priceCents === undefined ? undefined : body.priceCents === null ? 'none' : whole(body.priceCents, 0, LIMITS.priceCents);
    const quantity = optional(body, 'quantity', (value) => whole(value, 1, LIMITS.quantity));
    const note = optional(body, 'note', (value) => text(value, LIMITS.note, 0));
    const bought = body.bought;
    if (name === null || url === null || priceCents === null || quantity === null || note === null || (bought !== undefined && typeof bought !== 'boolean')) return badRequest();
    return set({ name, url, price_cents: priceCents === 'none' ? null : priceCents, quantity, note, bought_at: bought === undefined ? undefined : bought ? now : null });
  }
  if (collection === 'milestones') {
    const title = optional(body, 'title', (value) => text(value, LIMITS.taskText));
    const onDate = optional(body, 'onDate', (value) => (typeof value === 'string' && isIsoDate(value) ? value : null));
    const done = body.done;
    if (title === null || onDate === null || (done !== undefined && typeof done !== 'boolean')) return badRequest();
    return set({ title, on_date: onDate, done_at: done === undefined ? undefined : done ? now : null });
  }
  if (collection === 'costs') {
    const name = optional(body, 'name', (value) => text(value, LIMITS.partnerField));
    const amountCents = optional(body, 'amountCents', (value) => whole(value, 0, LIMITS.priceCents));
    const note = optional(body, 'note', (value) => text(value, LIMITS.note, 0));
    const paid = body.paid;
    if (name === null || amountCents === null || note === null || (paid !== undefined && typeof paid !== 'boolean')) return badRequest();
    return set({ name, amount_cents: amountCents, note, paid_at: paid === undefined ? undefined : paid ? now : null });
  }
  if (collection === 'ideas') {
    const idea = optional(body, 'text', (value) => text(value, LIMITS.ideaText));
    const status = optional(body, 'status', (value) => oneOf(value, IDEA_STATUSES));
    if (idea === null || status === null) return badRequest();
    return set({ text: idea, status });
  }
  if (collection === 'materials') {
    const note = text(body.note, LIMITS.note, 0);
    return note === null ? badRequest() : set({ note });
  }
  if (collection === 'sections') {
    const move = optional(body, 'move', (value) => oneOf<'up' | 'down'>(value, ['up', 'down']));
    const heading = optional(body, 'heading', (value) => text(value, LIMITS.sectionHeading));
    const content = optional(body, 'body', (value) => text(value, LIMITS.sectionBody, 0));
    if (move === null || heading === null || content === null) return badRequest();
    if (move !== undefined) {
      await moveSection(db, projectId, id, move);
      if (heading === undefined && content === undefined) return null;
    }
    return set({ heading, body: content });
  }
  if (collection === 'tasks') {
    const task = optional(body, 'text', (value) => text(value, LIMITS.taskText));
    const ownerName = optional(body, 'ownerName', (value) => text(value, LIMITS.partnerField, 0));
    const dueOn = optional(body, 'dueOn', dateOrEmpty);
    const done = body.done;
    const status = optional(body, 'status', (value) => oneOf(value, [...TASK_STATUSES]));
    if (task === null || ownerName === null || dueOn === null || status === null || (done !== undefined && (typeof done !== 'boolean' || status !== undefined))) return badRequest();
    const finished = status === undefined ? done : status === 'done';
    return set({
      text: task,
      owner_name: ownerName,
      due_on: dueOn,
      state: status === undefined || status === 'done' ? undefined : status,
      done_at: finished === undefined ? undefined : finished ? now : null,
    });
  }
  const name = optional(body, 'name', (value) => text(value, LIMITS.partnerField));
  const [organization, role, contact] = ['organization', 'role', 'contact'].map((key) => optional(body, key, (value) => text(value, LIMITS.partnerField, 0)));
  if ([name, organization, role, contact].includes(null)) return badRequest();
  return set({ name, organization, role, contact });
}

async function changeMembers(db: D1Database, session: Session, project: SummaryRow, method: string, accountId: number | null, body: Body | null, now: number): Promise<Response | null> {
  if (method === 'POST') {
    const id = body?.accountId;
    if (typeof id !== 'number' || !Number.isInteger(id)) return badRequest();
    const account = await db.prepare('SELECT id FROM accounts WHERE id = ?1').bind(id).first();
    if (account === null) return notFound();
    await db.prepare('INSERT OR IGNORE INTO project_members (project_id, account_id, added_at) VALUES (?1, ?2, ?3)').bind(project.id, id, now).run();
    return null;
  }
  if (accountId === null) return badRequest();
  if (accountId === project.ownerId) return json({ error: 'forbidden' }, 403);
  if (accountId !== session.accountId && project.ownerId !== session.accountId) return json({ error: 'forbidden' }, 403);
  const result = await db.prepare('DELETE FROM project_members WHERE project_id = ?1 AND account_id = ?2').bind(project.id, accountId).run();
  return result.meta.changes === 1 ? null : notFound();
}

export async function projectsRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const method = request.method;
  const projectId = match[1] === undefined ? null : Number(match[1]);
  const collection = match[2] as Collection | 'members' | 'send' | 'copy' | 'layout' | 'seen' | 'shape' | 'spots' | 'things' | undefined;
  const itemId = match[3] === undefined ? null : Number(match[3]);
  const reading = method === 'GET' || method === 'HEAD';

  if (projectId === null) {
    if (reading) return listProjects(db, session);
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    return body === null ? badRequest() : createProject(db, session, body, now);
  }

  const project = await findSummary(db, session, projectId);
  if (project === null) return notFound();
  if (reading) return collection === undefined ? readProject(db, session, projectId) : notFound();
  if ((collection === 'send' || collection === 'copy' || collection === 'layout' || collection === 'seen' || collection === 'shape') && itemId !== null) return notFound();

  const allowed = collection === undefined ? ['PATCH', 'DELETE'] : itemId === null ? ['POST'] : collection === 'members' ? ['DELETE'] : ['PATCH', 'DELETE'];
  if (!allowed.includes(method)) return json({ error: 'method_not_allowed' }, 405, { Allow: allowed.join(', ') });
  const body = method === 'DELETE' ? null : await readJsonObject(request, MAX_BODY_CHARACTERS);
  if (method !== 'DELETE' && body === null) return badRequest();

  if (collection === 'send') {
    const recipient = await findRecipient(db, session.accountId, body!.accountId);
    if (recipient === null) return badRequest();
    return (await copyProject(db, projectId, recipient.id, session.displayName, '', now)) === null ? limitReached() : json({ to: recipient.name }, 201);
  }
  if (collection === 'copy') {
    const copy = await copyProject(db, projectId, session.accountId, '', 'Copy of ', now);
    return copy === null ? limitReached() : readProject(db, session, copy, 201);
  }
  if (collection === 'seen') {
    await db.prepare('UPDATE projects SET copy_seen_at = ?3 WHERE id = ?1 AND owner_id = ?2 AND copy_seen_at IS NULL').bind(projectId, session.accountId, now).run();
    return readProject(db, session, projectId);
  }
  if (collection === 'shape') {
    const shape = readShape(body);
    if (shape === null) return badRequest();
    const statements = await shapeStatements(db, session, projectId, shape, now);
    if (statements.length > 0) await db.batch([...statements, db.prepare('UPDATE projects SET updated_at = ?2 WHERE id = ?1').bind(projectId, now)]);
    return readProject(db, session, projectId);
  }
  if (collection === 'layout') {
    const refused = await arrange(db, 'project_panels', 'project_id', projectId, body!);
    return refused ?? readProject(db, session, projectId);
  }
  if (collection === undefined && method === 'DELETE') {
    if (project.ownerId !== session.accountId) return json({ error: 'forbidden' }, 403);
    await db.prepare('DELETE FROM projects WHERE id = ?1').bind(projectId).run();
    return json({ left: true });
  }
  if (collection === undefined) return updateProject(db, session, project, body!, now);

  let refused: Response | null;
  if (collection === 'spots' || collection === 'things') refused = await changeSpace(db, session, projectId, collection, method, itemId, body ?? {}, now);
  else if (collection === 'members') refused = await changeMembers(db, session, project, method, itemId, body, now);
  else if (method === 'POST') refused = await addChild(db, session, projectId, collection, body!, now);
  else if (method === 'PATCH') refused = await updateChild(db, projectId, collection, itemId!, body!, now);
  else {
    if (collection === 'materials') {
      const material = await db.prepare('SELECT item_key AS itemKey FROM project_materials WHERE id = ?1 AND project_id = ?2').bind(itemId, projectId).first<{ itemKey: string }>();
      if (material !== null) await forgetThing(db, 'material', material.itemKey, projectId).run();
    }
    const result = await db.prepare(`DELETE FROM ${CHILD_TABLES[collection]} WHERE id = ?1 AND project_id = ?2`).bind(itemId, projectId).run();
    refused = result.meta.changes === 1 ? null : notFound();
  }
  if (refused !== null) return refused;
  await db.prepare('UPDATE projects SET updated_at = ?2 WHERE id = ?1').bind(projectId, now).run();
  const stillMember = await findSummary(db, session, projectId);
  return stillMember === null ? json({ left: true }) : readProject(db, session, projectId);
}
