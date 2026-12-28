import { LIMITS, type ReadyProject } from '../shared/api';
import { json } from './http';
import { limitReached, notFound } from './input';
import { layOutDesk } from './project-desk';
import { laySpots } from './project-space';
import { readProject } from './projects';
import type { Session } from './sessions';

const PATH = /^\/api\/ready-projects(?:\/([1-9][0-9]{0,9}))?$/;

interface ReadyRow {
  id: number;
  kind: 'event' | 'project';
  title: string;
  goal: string;
  sections: string;
  materials: string;
  projectId: number | null;
}

interface Section {
  heading: string;
  body: string;
}

interface Material {
  itemKey: string;
  title: string;
  detail: string;
  path: string;
}

const COLUMNS = `ready_projects.id AS id, kind, title, goal, sections, materials,
  (SELECT project_id FROM ready_project_uses WHERE ready_id = ready_projects.id AND account_id = ?1) AS projectId`;

export async function readyProjectsRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const id = match[1] === undefined ? null : Number(match[1]);

  if (id === null) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD' });
    const rows = await db.prepare(`SELECT ${COLUMNS} FROM ready_projects ORDER BY position, id`).bind(session.accountId).all<ReadyRow>();
    const ready: ReadyProject[] = rows.results.map((row) => ({
      id: row.id,
      kind: row.kind,
      title: row.title,
      goal: row.goal,
      sections: (JSON.parse(row.sections) as Section[]).map((section) => section.heading),
      materials: (JSON.parse(row.materials) as Material[]).map((material) => material.title),
      projectId: row.projectId,
    }));
    return json(ready);
  }

  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  const row = await db.prepare(`SELECT ${COLUMNS} FROM ready_projects WHERE id = ?2`).bind(session.accountId, id).first<ReadyRow>();
  if (row === null) return notFound();
  if (row.projectId !== null) return readProject(db, session, row.projectId);
  const owned = await db.prepare('SELECT COUNT(*) AS total FROM projects WHERE owner_id = ?1').bind(session.accountId).first<{ total: number }>();
  if ((owned?.total ?? 0) >= LIMITS.projectsPerAccount) return limitReached();
  const created = await db
    .prepare(`INSERT INTO projects (owner_id, kind, title, goal, stage, event_date, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, 'brainstorm', '', ?5, ?5) RETURNING id`)
    .bind(session.accountId, row.kind, row.title, row.goal, now)
    .first<{ id: number }>();
  const projectId = created!.id;
  const sections = JSON.parse(row.sections) as Section[];
  const materials = JSON.parse(row.materials) as Material[];
  await db.batch([
    db.prepare('INSERT INTO project_members (project_id, account_id, added_at) VALUES (?1, ?2, ?3)').bind(projectId, session.accountId, now),
    db.prepare('INSERT INTO ready_project_uses (ready_id, account_id, project_id, added_at) VALUES (?1, ?2, ?3, ?4)').bind(row.id, session.accountId, projectId, now),
    ...sections.map((section, position) =>
      db.prepare('INSERT INTO project_sections (project_id, position, heading, body, created_at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(projectId, position + 1, section.heading, section.body, now),
    ),
    ...materials.map((material) =>
      db
        .prepare("INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5, '', ?6, ?7)")
        .bind(projectId, material.itemKey, material.title, material.detail, material.path, session.displayName, now),
    ),
    laySpots(db, projectId),
    layOutDesk(db, projectId, now),
  ]);
  return readProject(db, session, projectId, 201);
}
