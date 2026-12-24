import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Project } from '../src/shared/api';
import { projectParts } from '../web/app/board';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

const TABLES = ['projects', 'project_members', 'project_sections', 'project_tasks', 'project_milestones', 'project_ideas', 'project_partners', 'project_materials'];
const PATHS = ['/missouri-regulations', '/local-demographics'];

const statementsOf = (file: string): string[] =>
  readFileSync(join(ROOT, 'migrations', file), 'utf8')
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');

const layOut = async (database: LocalDatabase) => {
  const statement = statementsOf('0096_project_desks.sql').at(-1)!;
  expect(statement).toMatch(/^INSERT INTO project_panels /);
  await database.db.prepare(statement).run();
};

describe.each([
  { files: ['0093_paint_louis_project.sql'], title: 'Paint Louis and the artist sneaker show', sizes: [10, 25, 8, 20, 13, 14], last: '2027-12-10' },
  { files: ['0094_benchmark_project.sql', '0095_benchmark_project_second_plan.sql'], title: 'Benchmark: one disposable and one edible, made as well as they can be made', sizes: [13, 30, 10, 20, 12, 13], last: '2027-12-10' },
])('$title', ({ files, title, sizes, last }) => {
  let database: LocalDatabase;
  let site: TestSite;
  const seed = async () => database.db.batch(files.flatMap(statementsOf).map((statement) => database.db.prepare(statement)));

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
    await addAccount(database.db, 'gm', 'correct-horse-battery');
  });

  afterAll(async () => {
    await database.close();
  });

  it('adds nothing where the account does not exist', async () => {
    await seed();
    for (const table of TABLES) expect((await database.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n, table).toBe(0);
  });

  it('is in one workspace only, whole', async () => {
    await addAccount(database.db, 'tim kosuge', 'correct-horse-battery');
    await seed();
    const own = sessionToken(await site.signIn('tim kosuge', 'correct-horse-battery'));
    const other = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    const { id } = (await database.db.prepare('SELECT id FROM projects').first<{ id: number }>())!;
    const project = (await (await site.signedIn(own, `/api/projects/${id}`)).json()) as Project;
    expect(project).toMatchObject({ kind: 'project', stage: 'plan', title });
    expect([project.sections, project.tasks, project.milestones, project.ideaList, project.partners, project.materialList].map((each) => each.length)).toEqual(sizes);
    expect(project.sections[0]!.heading).toBe('The plan in one page');
    expect(project.panels).toEqual([]);
    await layOut(database);
    const laid = ((await (await site.signedIn(own, `/api/projects/${id}`)).json()) as Project).panels;
    expect(laid.map((panel) => panel.kind)).toEqual(['plan', 'timeline', 'tasks', 'ideas', 'materials', 'partners']);
    await layOut(database);
    expect(((await (await site.signedIn(own, `/api/projects/${id}`)).json()) as Project).panels).toEqual(laid);
    expect(projectParts(project).map((part) => part.kind)).toEqual(['plan', 'timeline', 'tasks', 'ideas', 'partners', 'materials']);
    expect(projectParts(project)[2]!.detail).toBe(`0 of ${sizes[1]} done`);
    expect(project.tasks.every((task) => /^2027-\d\d-\d\d$/.test(task.dueOn) && task.dueOn <= last)).toBe(true);
    expect(project.materialList.every((material) => material.path.startsWith('https://') || PATHS.includes(material.path))).toBe(true);
    expect(project.ideaList.every((idea) => idea.createdBy === 'Name of tim kosuge')).toBe(true);
    expect((await site.signedIn(other, `/api/projects/${id}`)).status).toBe(404);
    expect(JSON.stringify(await (await site.signedIn(other, '/api/projects')).json())).not.toContain(title);
  });
});

describe('the second plan for Benchmark', () => {
  let database: LocalDatabase;
  const run = async (file: string) => database.db.batch(statementsOf(file).map((statement) => database.db.prepare(statement)));
  const texts = async (sql: string): Promise<string> => JSON.stringify((await database.db.prepare(sql).all()).results);

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    await addAccount(database.db, 'tim kosuge', 'correct-horse-battery');
    await run('0093_paint_louis_project.sql');
    await run('0094_benchmark_project.sql');
  });

  afterAll(async () => {
    await database.close();
  });

  it('replaces the first plan, keeps what was added by hand, and leaves the other project alone', async () => {
    const other = 'SELECT text, due_on FROM project_tasks WHERE project_id = (SELECT id FROM projects WHERE title LIKE \'Paint Louis%\') ORDER BY id';
    const before = await texts(other);
    await database.db.prepare("INSERT INTO project_ideas (project_id, text, status, created_by, created_at) SELECT id, 'My own idea', 'open', 'Tim', created_at + 60 FROM projects WHERE title LIKE 'Benchmark%'").run();
    await run('0095_benchmark_project_second_plan.sql');
    expect(await texts(other)).toBe(before);
    expect(await texts('SELECT text FROM project_ideas')).toContain('My own idea');
    const ours = "(SELECT id FROM projects WHERE title LIKE 'Benchmark%')";
    const plan = (await texts(`SELECT heading, body FROM project_sections WHERE project_id = ${ours}`)) + (await texts(`SELECT text FROM project_tasks WHERE project_id = ${ours}`)) + (await texts(`SELECT name, role FROM project_partners WHERE project_id = ${ours}`));
    expect(plan).toContain('1 gram is the smallest disposable.');
    expect(plan).toContain('No discounts on it, ever.');
    expect(plan).not.toMatch(/\bsalts?\b|0\.5 g|Chemdog/i);
  });
});
