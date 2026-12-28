import type { AiDesk, DeskKind } from '../shared/api';

type Row = Record<string, unknown>;

export interface ProjectContents {
  id: number;
  title: string;
  [part: string]: unknown;
}

const PARTS: Array<[string, string]> = [
  ['people', 'SELECT part.project_id AS projectId, accounts.display_name AS name FROM project_members AS part JOIN accounts ON accounts.id = part.account_id'],
  ['shape', 'SELECT part.project_id AS projectId, part.type AS kind, part.scale AS length, part.reach, part.purposes, part.parts AS includes FROM project_shapes AS part'],
  ['spots', "SELECT part.project_id AS projectId, part.name AS spot, thing.kind, thing.title, thing.detail FROM project_spots AS part LEFT JOIN project_things AS thing ON thing.project_id = part.project_id AND thing.spot = part.spot"],
  ['partners', 'SELECT part.project_id AS projectId, part.name, part.organization, part.role, part.contact FROM project_partners AS part'],
  ['tasks', "SELECT part.project_id AS projectId, part.id, part.text, part.owner_name AS owner, part.due_on AS due, CASE WHEN part.done_at IS NULL THEN part.state ELSE 'done' END AS status FROM project_tasks AS part"],
  ['ideas', 'SELECT part.project_id AS projectId, part.text, part.status, part.created_by AS addedBy FROM project_ideas AS part'],
  ['sections', 'SELECT part.project_id AS projectId, part.heading, part.body FROM project_sections AS part'],
  ['milestones', 'SELECT part.project_id AS projectId, part.title, part.on_date AS date, part.done_at IS NOT NULL AS done FROM project_milestones AS part'],
  ['costs', 'SELECT part.project_id AS projectId, part.name, part.amount_cents / 100.0 AS dollars, part.note, part.paid_at IS NOT NULL AS paid FROM project_costs AS part'],
  ['shopping', 'SELECT part.project_id AS projectId, part.name, part.quantity, part.price_cents / 100.0 AS dollarsEach, part.note, part.bought_at IS NOT NULL AS bought FROM project_shopping AS part'],
  ['savedItems', 'SELECT part.project_id AS projectId, part.title, part.detail, part.note, part.path FROM project_materials AS part'],
  ['onTheDesk', 'SELECT part.project_id AS projectId, part.kind, part.title, part.body AS text FROM project_panels AS part'],
];

export async function projectContents(db: D1Database, accountId: number, projectId: number | null): Promise<ProjectContents[]> {
  const mine = (sql: string, table: string): string =>
    `${sql} JOIN project_members AS mine ON mine.project_id = ${table} AND mine.account_id = ?1 WHERE ?2 IS NULL OR ${table} = ?2`;
  const [projects, ...parts] = await db.batch<Row>([
    db
      .prepare(
        `${mine(
          `SELECT projects.id, projects.title, projects.kind, projects.goal, projects.stage, projects.event_date AS eventDate, projects.budget_cents / 100.0 AS budgetDollars,
                  projects.archived_at IS NOT NULL AS archived, projects.copied_from AS copiedFrom FROM projects`,
          'projects.id',
        )} ORDER BY projects.archived_at IS NOT NULL, projects.updated_at DESC, projects.id DESC`,
      )
      .bind(accountId, projectId),
    ...PARTS.map(([, sql]) => db.prepare(`${mine(sql, 'part.project_id')} ORDER BY part.rowid`).bind(accountId, projectId)),
  ]);
  const byProject = new Map<number, ProjectContents>(projects!.results.map((row) => [row.id as number, { ...row } as ProjectContents]));
  PARTS.forEach(([name], index) => {
    for (const { projectId: owner, ...row } of parts[index]!.results) {
      const project = byProject.get(owner as number);
      if (project === undefined) continue;
      const held = (project[name] ??= []) as unknown[];
      held.push(name === 'people' ? row.name : row);
    }
  });
  return [...byProject.values()];
}

export function projectsWithin(projects: ProjectContents[], budget: number): { projects: ProjectContents[]; projectsNotShownHere: string[] } {
  const shown: ProjectContents[] = [];
  const left: string[] = [];
  let spent = 0;
  for (const project of projects) {
    const size = JSON.stringify(project).length;
    if (spent + size > budget) left.push(project.title);
    else {
      spent += size;
      shown.push(project);
    }
  }
  return { projects: shown, projectsNotShownHere: left };
}

export async function readMyDesk(db: D1Database, accountId: number): Promise<Row[]> {
  const { results } = await db.prepare('SELECT kind, ref_key AS id, title, body AS text FROM desk_pieces WHERE owner_id = ?1 ORDER BY id').bind(accountId).all<Row>();
  return results;
}

export async function readJournal(db: D1Database, accountId: number, budget: number): Promise<{ entries: Row[]; olderEntriesNotShownHere: number }> {
  const { results } = await db.prepare('SELECT entry_date AS date, text FROM journal_entries WHERE account_id = ?1 ORDER BY entry_date DESC, id DESC').bind(accountId).all<{ date: string; text: string }>();
  const entries: Row[] = [];
  let spent = 0;
  for (const entry of results) {
    spent += entry.text.length;
    if (spent > budget) break;
    entries.push(entry);
  }
  return { entries, olderEntriesNotShownHere: results.length - entries.length };
}

const PIECE_DATA: Record<DeskKind, string | null> = {
  note: null,
  pin: 'my-workspace',
  contact: 'my-workspace',
  list: 'my-workspace',
  todos: 'my-workspace',
  schedule: 'my-workspace',
  idea: 'idea-cards',
  picture: 'my-pictures',
  scenario: 'my-scenarios',
  promotion: 'hi-pointe-promotions',
  project: 'my-projects',
};

export interface DeskFocus {
  desk: AiDesk;
  projectId: number | null;
  line: string;
  label: string;
  body: string;
  datasets: string[];
}

export async function readFocus(db: D1Database, accountId: number, desk: AiDesk, projectId: number | null): Promise<DeskFocus | null> {
  if (desk === 'project' && projectId !== null) {
    const [project] = await projectContents(db, accountId, projectId);
    if (project === undefined) return null;
    return {
      desk,
      projectId,
      label: `Project: ${project.title}`,
      line: `The person has the project "${project.title}" (project ${project.id}) laid out on their desk. "This", "here" and "the project" mean that project unless they say otherwise. Suggestions go into project ${project.id} unless they say otherwise. Everything in it is in the site data under "on-the-desk".`,
      body: JSON.stringify(project),
      datasets: [],
    };
  }
  if (desk === 'mine') {
    const pieces = await readMyDesk(db, accountId);
    return {
      desk,
      projectId: null,
      label: 'Your desk',
      line: 'The person is at their own desk. "This", "here" and "my desk" mean what is laid out on it, listed in the site data under "on-the-desk". An id there is the id of that thing in the other parts of the site data.',
      body: JSON.stringify(pieces),
      datasets: [...new Set(['my-workspace', ...pieces.flatMap((piece) => PIECE_DATA[piece.kind as DeskKind] ?? [])])],
    };
  }
  return null;
}
