import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accountRemovalStatements } from '../src/shared/account-removal';
import { LIMITS, type AccountName, type Project, type ProjectSummary } from '../src/shared/api';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let gm: string;
let owner: string;
let outsider: string;
let accounts: AccountName[];
let project: Project;

const idOf = (name: string): number => accounts.find((account) => account.name === name)!.id;

async function send(token: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> {
  return site.signedIn(token, path, write(method, body));
}

async function change(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, token = gm): Promise<Project> {
  const response = await send(token, method, `/api/projects/${project.id}${path}`, body);
  expect([method, path, response.status]).toEqual([method, path, 200]);
  project = await response.json();
  return project;
}

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  for (const name of ['gm', 'owner', 'outsider']) await addAccount(database.db, name, 'correct-horse-battery');
  gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  owner = sessionToken(await site.signIn('owner', 'correct-horse-battery'));
  outsider = sessionToken(await site.signIn('outsider', 'correct-horse-battery'));
  accounts = await (await site.signedIn(gm, '/api/accounts')).json();
  const created = await send(gm, 'POST', '/api/projects', { kind: 'event', title: 'Test event', goal: 'Goal text.', eventDate: '2027-04-17' });
  expect(created.status).toBe(201);
  project = await created.json();
});

afterAll(async () => {
  await database.close();
});

describe('a new project', () => {
  it('starts in brainstorming, owned by the account that made it, with that account as its only member', () => {
    expect(project).toMatchObject({
      kind: 'event',
      title: 'Test event',
      goal: 'Goal text.',
      stage: 'brainstorm',
      eventDate: '2027-04-17',
      ownerName: 'Name of gm',
      isOwner: true,
      archived: false,
      memberNames: ['Name of gm'],
      members: [{ accountId: idOf('Name of gm'), name: 'Name of gm', isOwner: true, isSelf: true }],
      partners: [],
      ideaList: [],
      materialList: [],
      sections: [],
      tasks: [],
    });
  });

  it.each([
    ['no title', { kind: 'event', title: ' ', goal: '' }],
    ['an unknown kind', { kind: 'party', title: 'Spring', goal: '' }],
    ['a date that does not exist', { kind: 'event', title: 'Spring', goal: '', eventDate: '2027-02-30' }],
    ['a title that is too long', { kind: 'project', title: 'x'.repeat(LIMITS.projectTitle + 1), goal: '' }],
  ])('is refused with %s', async (_name, body) => {
    expect((await send(gm, 'POST', '/api/projects', body)).status).toBe(400);
  });

  it('lists the names of every account, so a member can be chosen', () => {
    expect(accounts.map((account) => account.name)).toEqual(['Name of gm', 'Name of outsider', 'Name of owner']);
  });
});

describe('who can open a project', () => {
  it('is only its members: everyone else is told it does not exist', async () => {
    expect((await site.signedIn(owner, `/api/projects/${project.id}`)).status).toBe(404);
    expect((await send(owner, 'PATCH', `/api/projects/${project.id}`, { title: 'Taken over' })).status).toBe(404);
    expect((await send(owner, 'POST', `/api/projects/${project.id}/ideas`, { text: 'An idea' })).status).toBe(404);
    expect(await (await site.signedIn(owner, '/api/projects')).json()).toEqual([]);
    expect((await site.request(`/api/projects/${project.id}`)).status).toBe(401);
    expect((await site.request('/api/accounts')).status).toBe(401);
  });

  it('includes an account once a member adds it, and that account can then change the project', async () => {
    await change('POST', '/members', { accountId: idOf('Name of owner') });
    expect(project.memberNames).toEqual(['Name of gm', 'Name of owner']);
    const seen = (await (await site.signedIn(owner, `/api/projects/${project.id}`)).json()) as Project;
    expect(seen).toMatchObject({ title: 'Test event', isOwner: false, ownerName: 'Name of gm' });
    expect(seen.members.map((member) => [member.name, member.isOwner, member.isSelf])).toEqual([
      ['Name of gm', true, false],
      ['Name of owner', false, true],
    ]);
    await change('POST', '/ideas', { text: 'First idea' }, owner);
    expect(project.ideaList.at(-1)).toMatchObject({ text: 'First idea', status: 'open', createdBy: 'Name of owner' });
    expect((await send(gm, 'POST', `/api/projects/${project.id}/members`, { accountId: 999999 })).status).toBe(404);
  });

  it('lets a member leave, lets only the owner remove someone else, and never removes the owner', async () => {
    await change('POST', '/members', { accountId: idOf('Name of outsider') });
    expect((await send(owner, 'DELETE', `/api/projects/${project.id}/members/${idOf('Name of outsider')}`)).status).toBe(403);
    expect((await send(owner, 'DELETE', `/api/projects/${project.id}/members/${idOf('Name of gm')}`)).status).toBe(403);
    expect((await send(gm, 'DELETE', `/api/projects/${project.id}/members/${idOf('Name of gm')}`)).status).toBe(403);
    const left = await send(outsider, 'DELETE', `/api/projects/${project.id}/members/${idOf('Name of outsider')}`);
    expect([left.status, await left.json()]).toEqual([200, { left: true }]);
    expect((await site.signedIn(outsider, `/api/projects/${project.id}`)).status).toBe(404);
    await change('POST', '/members', { accountId: idOf('Name of outsider') });
    await change('DELETE', `/members/${idOf('Name of outsider')}`);
    expect(project.memberNames).toEqual(['Name of gm', 'Name of owner']);
  });

  it('cannot be changed from another site', async () => {
    const response = await site.signedIn(gm, `/api/projects/${project.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.test' },
      body: JSON.stringify({ title: 'Changed elsewhere' }),
    });
    expect(response.status).toBe(403);
  });
});

describe('the people on a project', () => {
  it('are listed with the owner first, then by name', async () => {
    const created = await send(outsider, 'POST', '/api/projects', { kind: 'project', title: 'Owned by the last name', goal: '', eventDate: '' });
    const theirs = (await created.json()) as Project;
    const withGm = (await (await send(outsider, 'POST', `/api/projects/${theirs.id}/members`, { accountId: idOf('Name of gm') })).json()) as Project;
    expect(withGm.memberNames).toEqual(['Name of outsider', 'Name of gm']);
    expect(withGm.members.map((member) => member.name)).toEqual(['Name of outsider', 'Name of gm']);
    const listed = (await (await site.signedIn(gm, '/api/projects')).json()) as ProjectSummary[];
    expect(listed.find((entry) => entry.id === theirs.id)!.memberNames).toEqual(['Name of outsider', 'Name of gm']);
    expect((await send(gm, 'DELETE', `/api/projects/${theirs.id}/members/${idOf('Name of gm')}`)).status).toBe(200);
  });
});

describe('brainstorming', () => {
  it('keeps ideas in the order they were added, and marks them kept or set aside without deleting them', async () => {
    await change('POST', '/ideas', { text: 'Second idea' });
    const [first, second] = project.ideaList.map((idea) => idea.id);
    await change('PATCH', `/ideas/${first}`, { status: 'kept' });
    await change('PATCH', `/ideas/${second}`, { status: 'set_aside', text: 'Second idea, reworded' });
    expect(project.ideaList.map((idea) => [idea.text, idea.status])).toEqual([
      ['First idea', 'kept'],
      ['Second idea, reworded', 'set_aside'],
    ]);
    expect(project.ideas).toBe(1);
    expect((await send(gm, 'PATCH', `/api/projects/${project.id}/ideas/${first}`, { status: 'lost' })).status).toBe(400);
    expect((await send(gm, 'PATCH', `/api/projects/${project.id}/ideas/${first}`, {})).status).toBe(400);
    expect((await send(gm, 'POST', `/api/projects/${project.id}/ideas`, { text: '' })).status).toBe(400);
  });
});

describe('material from the site', () => {
  const fact = { itemKey: 'fact:residents', title: 'Fact title', detail: 'Fact detail', path: '/local-demographics' };

  it('is copied into the project with who added it, once per item, and keeps its note when added again', async () => {
    await change('POST', '/materials', fact);
    await change('PATCH', `/materials/${project.materialList[0]!.id}`, { note: 'Note text.' });
    await change('POST', '/materials', { ...fact, detail: 'Fact detail, updated' }, owner);
    expect(project.materialList).toHaveLength(1);
    expect(project.materialList[0]).toMatchObject({
      itemKey: 'fact:residents',
      title: 'Fact title',
      detail: 'Fact detail, updated',
      path: '/local-demographics',
      note: 'Note text.',
      addedBy: 'Name of gm',
    });
    expect(project.materials).toBe(1);
  });

  it('refuses a link that is not a site path or an https address', async () => {
    expect((await send(gm, 'POST', `/api/projects/${project.id}/materials`, { ...fact, itemKey: 'bad', path: 'javascript:alert(1)' })).status).toBe(400);
    expect((await send(gm, 'POST', `/api/projects/${project.id}/materials`, { ...fact, itemKey: 'bad', path: '//elsewhere.test' })).status).toBe(400);
  });
});

describe('the plan', () => {
  it('holds sections in an order that can be changed', async () => {
    await change('POST', '/sections', { heading: 'First heading', body: 'Section text.' });
    await change('POST', '/sections', { heading: 'Second heading' });
    await change('POST', '/sections', { heading: 'Third heading', body: '' });
    const [what, budget, schedule] = project.sections.map((section) => section.id);
    await change('PATCH', `/sections/${schedule}`, { move: 'up' });
    await change('PATCH', `/sections/${what}`, { move: 'up' });
    await change('PATCH', `/sections/${what}`, { move: 'down', body: 'Section text, updated.' });
    expect(project.sections.map((section) => section.heading)).toEqual(['Third heading', 'First heading', 'Second heading']);
    expect(project.sections[1]!.body).toBe('Section text, updated.');
    await change('DELETE', `/sections/${budget}`);
    expect(project.sections.map((section) => section.heading)).toEqual(['Third heading', 'First heading']);
    expect((await send(gm, 'PATCH', `/api/projects/${project.id}/sections/${what}`, { move: 'sideways' })).status).toBe(400);
  });

  it('tracks tasks with an owner, a due date and whether they are done', async () => {
    await change('POST', '/tasks', { text: 'First task', ownerName: 'Name of owner', dueOn: '2027-03-01' });
    await change('POST', '/tasks', { text: 'Second task' });
    const [band] = project.tasks.map((task) => task.id);
    await change('PATCH', `/tasks/${band}`, { done: true });
    expect(project.tasks.map((task) => [task.text, task.ownerName, task.dueOn, task.doneAt])).toEqual([
      ['First task', 'Name of owner', '2027-03-01', site.now],
      ['Second task', '', '', null],
    ]);
    expect([project.tasksDone, project.tasksTotal]).toEqual([1, 2]);
    await change('PATCH', `/tasks/${band}`, { done: false, dueOn: '' });
    expect(project.tasks[0]).toMatchObject({ doneAt: null, dueOn: '' });
    expect((await send(gm, 'PATCH', `/api/projects/${project.id}/tasks/${band}`, { dueOn: 'soon' })).status).toBe(400);
    expect((await send(gm, 'PATCH', `/api/projects/${project.id}/tasks/${band}`, { done: 'yes' })).status).toBe(400);
  });
});

describe('outside partners', () => {
  it('are names on the project with no access to the site', async () => {
    await change('POST', '/partners', { name: 'Partner name', role: 'Partner role' });
    const partner = project.partners[0]!;
    expect(partner).toMatchObject({ name: 'Partner name', organization: '', role: 'Partner role', contact: '' });
    await change('PATCH', `/partners/${partner.id}`, { contact: 'partner@example.org' });
    expect(project.partners[0]!.contact).toBe('partner@example.org');
    expect(project.memberNames).toEqual(['Name of gm', 'Name of owner']);
    expect((await send(gm, 'POST', `/api/projects/${project.id}/partners`, { name: '' })).status).toBe(400);
    await change('DELETE', `/partners/${partner.id}`);
    expect(project.partners).toEqual([]);
  });
});

describe('moving a project along', () => {
  it('changes its stage, title, goal and date, and refuses values that are not allowed', async () => {
    site.now += 100;
    await change('PATCH', '', { stage: 'plan', title: 'Test event, renamed', eventDate: '' });
    expect(project).toMatchObject({ stage: 'plan', title: 'Test event, renamed', eventDate: '', goal: 'Goal text.', updatedAt: site.now });
    expect((await send(gm, 'PATCH', `/api/projects/${project.id}`, { stage: 'done' })).status).toBe(400);
    expect((await send(gm, 'PATCH', `/api/projects/${project.id}`, {})).status).toBe(400);
    expect((await send(gm, 'PATCH', `/api/projects/${project.id}`, { title: '' })).status).toBe(400);
  });

  it('can be archived and restored by its owner only, and stays in the list', async () => {
    expect((await send(owner, 'PATCH', `/api/projects/${project.id}`, { archived: true })).status).toBe(403);
    await change('PATCH', '', { archived: true });
    expect(project.archived).toBe(true);
    const list = (await (await site.signedIn(owner, '/api/projects')).json()) as ProjectSummary[];
    expect(list.map((entry) => [entry.title, entry.archived, entry.isOwner, entry.tasksDone, entry.tasksTotal, entry.memberNames])).toEqual([
      ['Test event, renamed', true, false, 0, 2, ['Name of gm', 'Name of owner']],
    ]);
    await change('PATCH', '', { archived: false });
    expect(project.archived).toBe(false);
  });

  it('lists archived projects after the ones still in use, however recently they changed', async () => {
    await send(gm, 'POST', '/api/projects', { kind: 'project', title: 'Still in use', goal: '', eventDate: '' });
    await change('PATCH', '', { archived: true });
    const list = (await (await site.signedIn(gm, '/api/projects')).json()) as ProjectSummary[];
    expect(list.map((entry) => [entry.title, entry.archived])).toEqual([
      ['Still in use', false],
      ['Test event, renamed', true],
    ]);
    await change('PATCH', '', { archived: false });
  });

  it('can be deleted for good by its owner only, with everything in it', async () => {
    const made = (await (await send(gm, 'POST', '/api/projects', { kind: 'project', title: 'To delete', goal: '', eventDate: '' })).json()) as Project;
    const path = `/api/projects/${made.id}`;
    expect((await send(gm, 'POST', `${path}/tasks`, { text: 'A task' })).status).toBe(200);
    expect((await send(gm, 'POST', `${path}/sections`, { heading: 'A section', body: '' })).status).toBe(200);
    expect((await send(gm, 'POST', `${path}/members`, { accountId: idOf('Name of owner') })).status).toBe(200);
    const count = async (table: string): Promise<number> =>
      (await database.db.prepare(`SELECT COUNT(*) AS total FROM ${table} WHERE project_id = ?1`).bind(made.id).first<{ total: number }>())!.total;
    expect([await count('project_tasks'), await count('project_sections'), await count('project_members')]).toEqual([1, 1, 2]);
    expect((await send(owner, 'DELETE', path)).status).toBe(403);
    expect((await send(outsider, 'DELETE', path)).status).toBe(404);
    expect((await site.signedIn(owner, path)).status).toBe(200);
    const deleted = await send(gm, 'DELETE', path);
    expect([deleted.status, await deleted.json()]).toEqual([200, { left: true }]);
    expect((await site.signedIn(gm, path)).status).toBe(404);
    for (const table of ['project_tasks', 'project_sections', 'project_members']) expect([table, await count(table)]).toEqual([table, 0]);
    const list = (await (await site.signedIn(gm, '/api/projects')).json()) as ProjectSummary[];
    expect(list.map((entry) => entry.title)).not.toContain('To delete');
    expect(list.map((entry) => entry.title)).toContain('Test event, renamed');
    expect((await send(gm, 'DELETE', path)).status).toBe(404);
  });
});

describe('items of one project', () => {
  it('cannot be reached through another project', async () => {
    const other = (await (await send(owner, 'POST', '/api/projects', { kind: 'project', title: 'Other', goal: '' })).json()) as Project;
    const task = project.tasks[0]!.id;
    expect((await send(owner, 'PATCH', `/api/projects/${other.id}/tasks/${task}`, { done: true })).status).toBe(404);
    expect((await send(owner, 'DELETE', `/api/projects/${other.id}/tasks/${task}`)).status).toBe(404);
    const unchanged = (await (await site.signedIn(gm, `/api/projects/${project.id}`)).json()) as Project;
    expect(unchanged.tasks[0]!.doneAt).toBeNull();
    expect((await site.signedIn(gm, `/api/projects/${project.id}/tasks`)).status).toBe(404);
    expect((await send(gm, 'POST', `/api/projects/${project.id}`, {})).status).toBe(405);
    expect((await site.signedIn(gm, '/api/projects/abc')).status).toBe(404);
  });
});

describe('removing an account', () => {
  it('passes its shared projects to another member, deletes the ones it had alone, and leaves other projects whole', async () => {
    await addAccount(database.db, 'leaver', 'correct-horse-battery');
    const leaver = sessionToken(await site.signIn('leaver', 'correct-horse-battery'));
    const everyone = (await (await site.signedIn(gm, '/api/accounts')).json()) as AccountName[];
    const leaverId = everyone.find((account) => account.name === 'Name of leaver')!.id;
    const start = async (title: string): Promise<Project> => (await (await send(leaver, 'POST', '/api/projects', { kind: 'project', title, goal: '', eventDate: '' })).json()) as Project;
    const shared = await start('Shared with the manager');
    const alone = await start('Only the leaver');
    await send(leaver, 'POST', `/api/projects/${shared.id}/members`, { accountId: idOf('Name of gm') });
    await send(leaver, 'POST', `/api/projects/${shared.id}/ideas`, { text: 'An idea that must survive' });
    await send(leaver, 'POST', `/api/projects/${alone.id}/tasks`, { text: 'A task that goes with its project' });
    await change('POST', '/members', { accountId: leaverId });
    const ideasBefore = project.ideaList.length;

    for (const statement of accountRemovalStatements(String(leaverId))) await database.db.prepare(statement).run();

    const kept = (await (await site.signedIn(gm, `/api/projects/${shared.id}`)).json()) as Project;
    expect([kept.ownerName, kept.isOwner, kept.memberNames, kept.ideaList.map((idea) => idea.text)]).toEqual([
      'Name of gm',
      true,
      ['Name of gm'],
      ['An idea that must survive'],
    ]);
    const counts = await database.db
      .prepare('SELECT (SELECT COUNT(*) FROM projects WHERE id = ?1) AS projects, (SELECT COUNT(*) FROM project_tasks WHERE project_id = ?1) AS tasks, (SELECT COUNT(*) FROM accounts WHERE id = ?2) AS accounts')
      .bind(alone.id, leaverId)
      .first();
    expect(counts).toEqual({ projects: 0, tasks: 0, accounts: 0 });
    const untouched = (await (await site.signedIn(gm, `/api/projects/${project.id}`)).json()) as Project;
    expect(untouched.memberNames).not.toContain('Name of leaver');
    expect(untouched.ideaList.length).toBe(ideasBefore);
    expect((await site.signedIn(leaver, '/api/projects')).status).toBe(401);
  });
});
