import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Plans, Project } from '../src/shared/api';
import { projectParts } from '../web/app/board';
import { matchRoute } from '../web/app/sections';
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

describe('the charity project', () => {
  let database: LocalDatabase;
  let site: TestSite;

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
  });

  afterAll(async () => {
    await database.close();
  });

  const seed = async () => database.db.batch(statementsOf('0104_charity_project.sql').map((statement) => database.db.prepare(statement)));

  it('is in one workspace only, laid out, planning first and the homework in the last two sections', async () => {
    await seed();
    expect((await database.db.prepare('SELECT COUNT(*) AS n FROM projects').first<{ n: number }>())!.n).toBe(0);
    await addAccount(database.db, 'gm', 'correct-horse-battery');
    await addAccount(database.db, 'tim kosuge', 'correct-horse-battery');
    await seed();
    const own = sessionToken(await site.signIn('tim kosuge', 'correct-horse-battery'));
    const other = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    const { id } = (await database.db.prepare('SELECT id FROM projects').first<{ id: number }>())!;
    const project = (await (await site.signedIn(own, `/api/projects/${id}`)).json()) as Project;
    expect(project).toMatchObject({ kind: 'project', stage: 'plan', title: 'Our own charity: one gift to St. Louis' });
    expect([project.sections, project.tasks, project.milestones, project.ideaList, project.partners, project.materialList].map((each) => each.length)).toEqual([11, 31, 9, 18, 12, 14]);
    expect(project.sections.map((section) => section.heading.startsWith('Homework:'))).toEqual([...Array(9).fill(false), true, true]);
    expect(project.panels.map((panel) => panel.kind)).toEqual(['plan', 'timeline', 'tasks', 'ideas', 'materials', 'partners', 'budget']);
    expect(project.tasks.every((task) => /^2027-\d\d-\d\d$/.test(task.dueOn))).toBe(true);
    for (const material of project.materialList.filter((each) => !each.path.startsWith('https://'))) expect(matchRoute(material.path).kind, material.path).toBe('section');
    expect((await site.signedIn(other, `/api/projects/${id}`)).status).toBe(404);
  });

  it('holds figures that add up', () => {
    const text = readFileSync(join(ROOT, 'migrations/0104_charity_project.sql'), 'utf8');
    expect(3000 - 2384).toBe(616);
    expect(text).toContain('In St. Louis that was $616.');
    const [store, others] = [27_000, 12_400];
    expect(13_000 * 5).toBe(65_000);
    expect(text).toContain('At $5 each, 13,000 flowers is $65,000.');
    expect(2028 - 1904).toBe(124);
    expect(text).not.toMatch(/food drive|homeless|needy/i);
    expect(text).toContain('If the store gives $27,000, that is about $12,400.');
    expect((others + 0.02 * (store + others)) / (store + others)).toBeGreaterThanOrEqual(1 / 3);
    expect(225_000 * 0.01 * 12).toBe(store);
  });

  it('is cleared down to his ideas, blank worksheets, the facts and the homework, and keeps what was added or started', async () => {
    const { id } = (await database.db.prepare('SELECT id FROM projects').first<{ id: number }>())!;
    await database.db.batch([
      database.db.prepare("INSERT INTO project_ideas (project_id, text, status, created_by, created_at) SELECT id, 'My own idea', 'open', 'Tim', created_at + 60 FROM projects"),
      database.db.prepare("UPDATE project_tasks SET state = 'in_progress' WHERE text LIKE 'Neighbor crew: get prices%'"),
      database.db.prepare("UPDATE project_sections SET body = body || ' My words.' WHERE heading LIKE 'Other candidates%'"),
      database.db.prepare("UPDATE project_panels SET x = 900 WHERE kind = 'tasks'"),
    ]);
    await database.db.batch(statementsOf('0105_charity_project_ready_to_fill.sql').map((statement) => database.db.prepare(statement)));
    const own = sessionToken(await site.signIn('tim kosuge', 'correct-horse-battery'));
    const project = (await (await site.signedIn(own, `/api/projects/${id}`)).json()) as Project;
    expect(project.title).toBe('Our own charity');
    expect(project.sections.map((section) => section.heading)).toEqual(
      expect.arrayContaining(['Rules so far', 'Worksheet: copy this for each idea', 'Pianos anyone can play', 'What people are already doing', 'Who needs what', 'Snow', 'Homework: how to set it up', 'Other candidates, and how to judge them']),
    );
    expect(project.sections).toHaveLength(10);
    expect(project.ideaList).toHaveLength(9);
    expect(project.ideaList.map((idea) => idea.text)).toEqual(expect.arrayContaining(['My own idea', 'Pianos anyone can play.']));
    expect(project.tasks).toHaveLength(18);
    expect(project.tasks.filter((task) => task.dueOn !== '').length).toBe(2);
    expect([project.milestones, project.partners, project.materialList].map((each) => each.length)).toEqual([1, 14, 19]);
    const at = (kind: string) => project.panels.find((panel) => panel.kind === kind)!;
    expect([at('ideas').x, at('ideas').w, at('tasks').x]).toEqual([24, 480, 900]);
    const kept = project.sections.filter((section) => !section.heading.startsWith('Other candidates'));
    expect(JSON.stringify([kept, project.ideaList, project.materialList, project.partners])).not.toMatch(/clock|flower|Highlands/i);
  });

  it('gives his ideas back to stand on their own, with his edits, and leaves the charity its rules, worksheet and homework', async () => {
    const { id } = (await database.db.prepare("SELECT id FROM projects WHERE title = 'Our own charity'").first<{ id: number }>())!;
    await database.db.prepare("UPDATE project_sections SET body = body || ' My street.' WHERE heading = 'Snow'").run();
    await database.db.prepare("UPDATE project_tasks SET state = 'in_progress' WHERE text LIKE 'Pianos: call%'").run();
    await database.db.batch(statementsOf('0093_paint_louis_project.sql').map((statement) => database.db.prepare(statement)));
    await database.db.batch(statementsOf('0107_own_ideas_and_first_plan.sql').map((statement) => database.db.prepare(statement)));
    const own = sessionToken(await site.signIn('tim kosuge', 'correct-horse-battery'));
    const other = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    const project = (await (await site.signedIn(own, `/api/projects/${id}`)).json()) as Project;
    expect(project.sections.map((section) => section.heading).sort()).toEqual(['Homework: how to set it up', 'Homework: what it can and cannot do, and the taxes', 'Other candidates, and how to judge them', 'Rules so far', 'Worksheet: copy this for each idea']);
    expect(project.ideaList.map((idea) => idea.text).sort()).toEqual(['My own idea', 'Our own charity. We publicize how much came in, and our people and customers go out and do the work.']);
    expect(project.tasks.filter((task) => /^(Pianos|Snow|Make a list|Go through)/.test(task.text)).map((task) => task.status)).toEqual(['in_progress']);
    expect(project.partners.map((partner) => partner.name)).toEqual(['A nonprofit lawyer', 'An accountant who knows marijuana', 'An outside bookkeeper']);
    expect(project.materialList).toHaveLength(5);
    const plans = (await (await site.signedIn(own, '/api/plans')).json()) as Plans;
    expect(plans.ideas).toHaveLength(16);
    const note = (title: string) => plans.ideas.find((idea) => idea.title.startsWith(title))!.note;
    expect(note('Clear the snow')).toContain('My street.');
    expect(note('Pianos')).toContain('Joe Jackson and Morgan Cameron, Jackson Pianos, 4354 Olive Street, 314-371-4527');
    expect(note('Do what the newspaper')).toContain('About 6,000 children gave $2,384.');
    expect(plans.plans.map((plan) => plan.steps.map((step) => [step.title, step.items.length]))).toEqual([[['Get involved', 2], ['Get more involved', 2], ['The sneaker show', 1], ['Keep it going', 0]]]);
    expect(((await (await site.signedIn(other, '/api/plans')).json()) as Plans)).toEqual({ ideas: [], plans: [] });
  });

  it('leaves a date only on a real event or a legal deadline, and keeps a date he set himself', async () => {
    for (const name of ['0094_benchmark_project.sql', '0095_benchmark_project_second_plan.sql']) await database.db.batch(statementsOf(name).map((statement) => database.db.prepare(statement)));
    await database.db.prepare("UPDATE project_tasks SET due_on = '2027-02-02' WHERE text LIKE 'Phase 1: Call Cannvocate%'").run();
    await database.db.prepare("UPDATE project_milestones SET on_date = '2028-10-01' WHERE title = 'Sneaker show opens in the store'").run();
    await database.db.batch(statementsOf('0108_no_dates_without_an_event.sql').map((statement) => database.db.prepare(statement)));
    const { results: tasks } = await database.db.prepare("SELECT text, due_on AS due FROM project_tasks WHERE due_on <> ''").all<{ text: string; due: string }>();
    expect(tasks.map((task) => task.due)).toEqual(['2027-02-02']);
    const { results: milestones } = await database.db.prepare('SELECT title FROM project_milestones ORDER BY on_date').all<{ title: string }>();
    expect(milestones.map((milestone) => milestone.title)).toEqual([
      'Medical tax deadline',
      'Paint Louis artist applications close (May 31 in 2026)',
      'Paint Louis sponsor payment and logo due (July 1 in 2026)',
      'Paint Louis weekend, if it stays on Labor Day weekend',
      'Sneaker show opens in the store',
    ]);
    const words = JSON.stringify((await database.db.prepare("SELECT goal AS words FROM projects UNION ALL SELECT body FROM project_sections WHERE heading IN ('The plan in one page', 'How it is built up and revealed') OR heading LIKE 'Strains, growers%'").all()).results);
    expect(words).not.toMatch(/(January|February|March|April|June|July|August|September|October) (\d|to )|November (17|19|8|9)|2028|the 19th/);
    expect((await database.db.prepare("SELECT COUNT(*) AS n FROM plan_steps WHERE period <> ''").first<{ n: number }>())!.n).toBe(0);
  });
});
