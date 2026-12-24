import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Project } from '../src/shared/api';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

const TABLES = ['projects', 'project_members', 'project_sections', 'project_tasks', 'project_milestones', 'project_ideas', 'project_partners', 'project_materials'];
const PATHS = ['/missouri-regulations', '/local-demographics'];

const statementsOf = (file: string): string[] =>
  readFileSync(join(ROOT, 'migrations', file), 'utf8')
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');

describe.each([
  { file: '0093_paint_louis_project.sql', title: 'Paint Louis and the artist sneaker show', sizes: [10, 25, 8, 20, 13, 14], last: '2027-12-10' },
  { file: '0094_benchmark_project.sql', title: 'Benchmark: one disposable and one edible, made as well as they can be made', sizes: [11, 29, 10, 20, 14, 15], last: '2027-12-10' },
])('$title', ({ file, title, sizes, last }) => {
  let database: LocalDatabase;
  let site: TestSite;
  const seed = async () => database.db.batch(statementsOf(file).map((statement) => database.db.prepare(statement)));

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
    expect(project.tasks.every((task) => /^2027-\d\d-\d\d$/.test(task.dueOn) && task.dueOn <= last)).toBe(true);
    expect(project.materialList.every((material) => material.path.startsWith('https://') || PATHS.includes(material.path))).toBe(true);
    expect(project.ideaList.every((idea) => idea.createdBy === 'Name of tim kosuge')).toBe(true);
    expect((await site.signedIn(other, `/api/projects/${id}`)).status).toBe(404);
    expect(JSON.stringify(await (await site.signedIn(other, '/api/projects')).json())).not.toContain(title);
  });
});
