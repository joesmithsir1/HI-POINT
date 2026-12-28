import { LIMITS, type ProjectShape } from '../shared/api';
import { blankSection, EMPTY_SHAPE, EVENT_TYPE, partOf, shapeChanges } from '../shared/project-shape';
import { text } from './input';
import { followParts } from './project-space';
import type { Session } from './sessions';

interface ShapeRow {
  type: string;
  scale: string;
  reach: string;
  purposes: string;
  parts: string;
}

export const SHAPE_COLUMNS = 'type, scale, reach, purposes, parts';

export const shapeOf = (row: ShapeRow | null | undefined): ProjectShape | null => (row == null ? null : { type: row.type, scale: row.scale, reach: row.reach, purposes: JSON.parse(row.purposes) as string[], parts: JSON.parse(row.parts) as string[] });

function labels(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > LIMITS.shapeChoices) return null;
  const read = value.map((entry) => text(entry, LIMITS.shapeLabel));
  return read.includes(null) ? null : [...new Set(read as string[])];
}

export function readShape(value: unknown): ProjectShape | null {
  if (typeof value !== 'object' || value === null) return null;
  const body = value as Record<string, unknown>;
  const [type, scale, reach] = [body.type, body.scale, body.reach].map((entry) => text(entry, LIMITS.shapeLabel, 0));
  const purposes = labels(body.purposes);
  const parts = labels(body.parts);
  if (type == null || scale == null || reach == null || purposes === null || parts === null) return null;
  return { type, scale, reach, purposes, parts };
}

export async function shapeStatements(db: D1Database, session: Session, projectId: number, shape: ProjectShape, now: number): Promise<D1PreparedStatement[]> {
  const before = shapeOf(await db.prepare(`SELECT ${SHAPE_COLUMNS} FROM project_shapes WHERE project_id = ?1`).bind(projectId).first<ShapeRow>());
  const from = before ?? EMPTY_SHAPE;
  const changes = shapeChanges(from, shape);
  if (changes.length === 0) return [];
  const added = shape.parts.filter((part) => !from.parts.includes(part));
  const gone = from.parts.filter((part) => !shape.parts.includes(part));
  return [
    db
      .prepare(
        `INSERT INTO project_shapes (project_id, type, scale, reach, purposes, parts) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT (project_id) DO UPDATE SET type = excluded.type, scale = excluded.scale, reach = excluded.reach, purposes = excluded.purposes, parts = excluded.parts`,
      )
      .bind(projectId, shape.type, shape.scale, shape.reach, JSON.stringify(shape.purposes), JSON.stringify(shape.parts)),
    db
      .prepare('INSERT INTO project_shape_changes (project_id, text, changed_by, changed_at) VALUES (?1, ?2, ?3, ?4)')
      .bind(projectId, before === null ? 'Started' : changes.join('\n'), session.displayName, now),
    ...(shape.type !== from.type && shape.type !== '' ? [db.prepare('UPDATE projects SET kind = ?2 WHERE id = ?1').bind(projectId, shape.type === EVENT_TYPE ? 'event' : 'project')] : []),
    db
      .prepare(
        `INSERT INTO project_sections (project_id, position, heading, body, created_at)
         SELECT ?1, (SELECT COALESCE(MAX(position), 0) FROM project_sections WHERE project_id = ?1) + part.key + 1, part.value ->> 'heading', part.value ->> 'body', ?3
         FROM json_each(?2) AS part WHERE part.value ->> 'heading' NOT IN (SELECT heading FROM project_sections WHERE project_id = ?1)`,
      )
      .bind(projectId, JSON.stringify(added.map((part) => ({ heading: part, body: blankSection(part) }))), now),
    ...followParts(db, projectId, added, gone),
    db
      .prepare(
        `INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
         SELECT ?1, item.value ->> 'itemKey', item.value ->> 'title', item.value ->> 'detail', item.value ->> 'path', '', ?3, ?4 FROM json_each(?2) AS item WHERE true ON CONFLICT (project_id, item_key) DO NOTHING`,
      )
      .bind(projectId, JSON.stringify(added.flatMap((part) => partOf(part)?.material ?? [])), session.displayName, now),
    db
      .prepare(
        `DELETE FROM project_sections WHERE project_id = ?1 AND EXISTS
           (SELECT 1 FROM json_each(?2) AS part WHERE part.value ->> 'heading' = project_sections.heading AND part.value ->> 'body' = project_sections.body)`,
      )
      .bind(projectId, JSON.stringify(gone.map((part) => ({ heading: part, body: blankSection(part) })))),
  ];
}
