import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Project, ReadyProject } from '../src/shared/api';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

describe('ready-made projects', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let gm: string;
  let owner: string;
  const list = async (token: string): Promise<ReadyProject[]> => (await (await site.signedIn(token, '/api/ready-projects')).json()) as ReadyProject[];

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    await database.db.prepare('DELETE FROM projects').run();
    site = createSite(database.db);
    for (const name of ['gm', 'owner']) await addAccount(database.db, name, 'correct-horse-battery');
    gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    owner = sessionToken(await site.signIn('owner', 'correct-horse-battery'));
  });

  afterAll(async () => {
    await database.close();
  });

  it('offers the Highway 40 and Skinker project, not yet added', async () => {
    expect(await list(gm)).toEqual([
      {
        id: 1,
        kind: 'project',
        title: 'Highway 40 and Skinker traffic jam',
        goal: 'Reach the drivers held in the weekday traffic jam on Highway 40 (I-64) at Skinker Boulevard and McCausland Avenue, next to the store.',
        sections: ['The idea', 'Vehicles a day at the interchange, 2025', 'The hours'],
        materials: [
          'Highway 40 (I-64) past the store: 167,766 vehicles a day',
          'Hi-Pointe Cannabis: Getting there',
          'Hi-Pointe Cannabis: Hours',
          'Hi-Pointe Cannabis: Parking',
          'Hi-Pointe Cannabis: Ordering',
        ],
        projectId: null,
      },
    ]);
  });

  it('holds only figures and facts that are on the site', async () => {
    const row = await database.db.prepare('SELECT sections, materials FROM ready_projects WHERE id = 1').first<{ sections: string; materials: string }>();
    const counts = (await database.db.prepare('SELECT road, stretch, vehicles_per_day AS total, first_count AS a, second_count AS b FROM traffic_counts').all<{ road: string; stretch: string; total: number; a: number; b: number | null }>()).results;
    const figures = (JSON.parse(row!.sections) as Array<{ body: string }>)[1]!.body.split('\n').filter((line) => line.includes(' a day'));
    expect(figures).toHaveLength(9);
    const known = new Set(counts.flatMap((count) => [count.total, count.a, count.b]).filter((value) => value !== null).map((value) => value!.toLocaleString('en-US')));
    for (const line of figures) for (const figure of line.match(/\d{1,3}(?:,\d{3})+|\d{4,}/g) ?? []) expect(known.has(figure), `${figure} in "${line}"`).toBe(true);
    for (const material of JSON.parse(row!.materials) as Array<{ itemKey: string; title: string; detail: string }>) {
      if (!material.itemKey.startsWith('company:')) continue;
      const item = await database.db.prepare('SELECT label, value FROM company_items WHERE id = ?1 AND removed_at IS NULL').bind(Number(material.itemKey.slice(8))).first<{ label: string; value: string }>();
      expect([`Hi-Pointe Cannabis: ${item?.label}`, item?.value]).toEqual([material.title, material.detail]);
    }
  });

  it('adds it once per person, with its sections and material, and opens the same copy after', async () => {
    site.now = 1_800_000_000;
    const added = await site.signedIn(gm, '/api/ready-projects/1', write('POST', {}));
    expect(added.status).toBe(201);
    const project = (await added.json()) as Project;
    expect(project).toMatchObject({ title: 'Highway 40 and Skinker traffic jam', kind: 'project', stage: 'brainstorm', eventDate: '' });
    expect(project.sections.map((section) => section.heading)).toEqual(['The idea', 'Vehicles a day at the interchange, 2025', 'The hours']);
    expect(project.materialList.map((material) => [material.itemKey, material.path])).toEqual([
      ['traffic:highway', '/local-demographics'],
      ['company:64', '/hi-pointe'],
      ['company:27', '/hi-pointe'],
      ['company:63', '/hi-pointe'],
      ['company:29', '/hi-pointe'],
    ]);
    expect(project.tasks).toEqual([]);
    const positions = await database.db.prepare('SELECT position FROM project_sections WHERE project_id = ?1 ORDER BY id').bind(project.id).all<{ position: number }>();
    expect(positions.results.map((row) => row.position)).toEqual([1, 2, 3]);
    expect((await list(gm))[0]!.projectId).toBe(project.id);
    const again = await site.signedIn(gm, '/api/ready-projects/1', write('POST', {}));
    expect(again.status).toBe(200);
    expect(((await again.json()) as Project).id).toBe(project.id);
    expect((await list(owner))[0]!.projectId).toBeNull();
    const theirs = (await (await site.signedIn(owner, '/api/ready-projects/1', write('POST', {}))).json()) as Project;
    expect(theirs.id).not.toBe(project.id);
    expect((await database.db.prepare('SELECT COUNT(*) AS total FROM projects').first<{ total: number }>())!.total).toBe(2);

    expect((await site.signedIn(gm, `/api/projects/${project.id}`, write('DELETE'))).status).toBeLessThan(300);
    expect((await list(gm))[0]!.projectId).toBeNull();
  });

  it('refuses what it does not offer', async () => {
    expect((await site.signedIn(gm, '/api/ready-projects/2', write('POST', {}))).status).toBe(404);
    expect((await site.signedIn(gm, '/api/ready-projects/1')).status).toBe(404);
    expect((await site.signedIn(gm, '/api/ready-projects', write('POST', {}))).status).toBe(405);
    expect((await site.signedIn(gm, '/api/ready-projects/1', write('PATCH', {}))).status).toBe(405);
    expect((await site.signedIn(gm, '/api/ready-projects/1/x', write('POST', {}))).status).toBe(404);
    expect((await site.request('/api/ready-projects/1', write('POST', {}))).status).toBe(401);
  });
});
