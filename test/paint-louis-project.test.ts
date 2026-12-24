import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Project } from '../src/shared/api';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

const STATEMENTS = readFileSync(join(ROOT, 'migrations/0093_paint_louis_project.sql'), 'utf8')
  .split(/;\s*(?:\r?\n|$)/)
  .map((statement) => statement.trim())
  .filter((statement) => statement !== '');

describe('the Paint Louis and sneaker show project', () => {
  let database: LocalDatabase;
  let site: TestSite;
  const count = async (table: string) => (await database.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n;
  const seed = async () => database.db.batch(STATEMENTS.map((statement) => database.db.prepare(statement)));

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
    for (const table of ['projects', 'project_members', 'project_sections', 'project_tasks', 'project_milestones', 'project_ideas', 'project_partners', 'project_materials']) expect(await count(table), table).toBe(0);
  });

  it('is in one workspace only, whole', async () => {
    await addAccount(database.db, 'tim kosuge', 'correct-horse-battery');
    await seed();
    const own = sessionToken(await site.signIn('tim kosuge', 'correct-horse-battery'));
    const other = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    const { id } = (await database.db.prepare('SELECT id FROM projects').first<{ id: number }>())!;
    const project = (await (await site.signedIn(own, `/api/projects/${id}`)).json()) as Project;
    expect(project).toMatchObject({ kind: 'project', stage: 'plan', title: 'Paint Louis and the artist sneaker show' });
    expect(project.sections).toHaveLength(10);
    expect(project.sections[0]!.heading).toBe('The plan in one page');
    expect(project.tasks).toHaveLength(25);
    expect(project.milestones).toHaveLength(8);
    expect(project.ideaList).toHaveLength(20);
    expect(project.partners).toHaveLength(13);
    expect(project.materialList).toHaveLength(14);
    expect(project.materialList.every((material) => material.path.startsWith('https://') || material.path === '/missouri-regulations')).toBe(true);
    expect(project.ideaList.every((idea) => idea.createdBy === 'Name of tim kosuge')).toBe(true);
    expect((await site.signedIn(other, `/api/projects/${id}`)).status).toBe(404);
    const theirs = JSON.stringify(await (await site.signedIn(other, '/api/projects')).json());
    expect(theirs).not.toContain('Paint Louis');
  });
});
