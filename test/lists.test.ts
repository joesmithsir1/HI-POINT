import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accountRemovalStatements } from '../src/shared/account-removal';
import { ROOT } from '../scripts/tools';
import { LIMITS, type AccountName, type Project, type ProjectSummary, type WorkList, type Workspace, type WorkspaceCopy } from '../src/shared/api';
import { entryCount, filledFields, kindText, libraryShelves, LIST_KINDS, sentText, WORKSPACE_EXTRAS } from '../web/app/lists';
import { matchRoute } from '../web/app/sections';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let gm: string;
let owner: string;
let accounts: AccountName[];

const idOf = (name: string): number => accounts.find((account) => account.name === name)!.id;

function send(token: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> {
  return site.signedIn(token, path, write(method, body));
}

async function lists(token: string): Promise<WorkList[]> {
  return (await site.signedIn(token, '/api/lists')).json();
}

async function projects(token: string): Promise<ProjectSummary[]> {
  return (await site.signedIn(token, '/api/projects')).json();
}

async function changed(token: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body: unknown, status: number): Promise<WorkList[]> {
  const response = await send(token, method, `/api/lists${path}`, body);
  expect([method, path, response.status]).toEqual([method, path, status]);
  return response.json();
}

const ENTRY = {
  name: 'Entry one',
  about: 'About text',
  contact: 'Contact text',
  place: 'Place text',
  held: 'Held text',
  attendance: 'Attendance text',
  audience: 'Audience text',
  link: 'https://example.test/page',
  note: 'Note text',
};

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  for (const name of ['gm', 'owner']) await addAccount(database.db, name, 'correct-horse-battery');
  gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  owner = sessionToken(await site.signIn('owner', 'correct-horse-battery'));
  accounts = await (await site.signedIn(gm, '/api/accounts')).json();
});

afterAll(async () => {
  await database.close();
});

describe('the account list', () => {
  it('marks the signed-in account so it is never offered as the receiver of a copy', async () => {
    expect(accounts.map((account) => [account.name, account.isSelf])).toEqual([
      ['Name of gm', true],
      ['Name of owner', false],
    ]);
  });
});

describe('workspace lists', () => {
  it('require signing in', async () => {
    expect((await site.request('/api/lists')).status).toBe(401);
  });

  it('start empty, and a new list belongs only to the account that started it', async () => {
    expect(await lists(gm)).toEqual([]);
    const made = await changed(gm, 'POST', '', { kind: 'events', title: ' Events list ' }, 201);
    expect(made).toEqual([{ id: made[0]!.id, kind: 'events', title: 'Events list', copiedFrom: '', createdAt: site.now, updatedAt: site.now, items: [] }]);
    await changed(gm, 'POST', '', { kind: 'collaborators', title: 'Collaborators list' }, 201);
    expect((await lists(gm)).map((list) => [list.kind, list.title])).toEqual([
      ['collaborators', 'Collaborators list'],
      ['events', 'Events list'],
    ]);
    expect(await lists(owner)).toEqual([]);
  });

  it.each([
    ['an unknown kind', { kind: 'venues', title: 'List' }],
    ['no title', { kind: 'events', title: ' ' }],
    ['a title that is too long', { kind: 'events', title: 'x'.repeat(LIMITS.listTitle + 1) }],
  ])('refuse a new list with %s', async (_name, body) => {
    expect((await send(gm, 'POST', '/api/lists', body)).status).toBe(400);
  });

  it('keep every field of an entry, and change only the fields that are sent', async () => {
    const list = (await lists(gm)).find((candidate) => candidate.kind === 'events')!;
    const added = await changed(gm, 'POST', `/${list.id}/items`, ENTRY, 201);
    const item = added.find((candidate) => candidate.id === list.id)!.items[0]!;
    expect(item).toEqual({ id: item.id, ...ENTRY, doneAt: null });
    const edited = await changed(gm, 'PATCH', `/${list.id}/items/${item.id}`, { attendance: 'Changed', link: '' }, 200);
    expect(edited.find((candidate) => candidate.id === list.id)!.items[0]).toEqual({ id: item.id, ...ENTRY, attendance: 'Changed', link: '', doneAt: null });
    await changed(gm, 'PATCH', `/${list.id}/items/${item.id}`, { attendance: ENTRY.attendance, link: ENTRY.link }, 200);
  });

  it('mark an entry done with the time, keep that time when marked again, and clear it', async () => {
    const list = (await lists(gm)).find((candidate) => candidate.kind === 'events')!;
    const path = `/${list.id}/items/${list.items[0]!.id}`;
    const entry = (all: WorkList[]) => all.find((candidate) => candidate.id === list.id)!.items[0]!;
    expect(entry(await changed(gm, 'PATCH', path, { done: true }, 200)).doneAt).toBe(site.now);
    site.now += 60;
    expect(entry(await changed(gm, 'PATCH', path, { done: true }, 200)).doneAt).toBe(site.now - 60);
    expect(entry(await changed(gm, 'PATCH', path, { done: false }, 200)).doneAt).toBeNull();
  });

  it.each([
    ['no name', { ...ENTRY, name: ' ' }],
    ['a link that is not https', { ...ENTRY, link: 'http://example.test' }],
    ['a script link', { ...ENTRY, link: 'javascript:alert(1)' }],
    ['a link to a path in the site', { ...ENTRY, link: '/workspace' }],
    ['a field that is too long', { ...ENTRY, place: 'x'.repeat(LIMITS.listText + 1) }],
    ['a field that is not text', { ...ENTRY, audience: 7 }],
  ])('refuse an entry with %s', async (_name, body) => {
    const list = (await lists(gm)).find((candidate) => candidate.kind === 'events')!;
    expect((await send(gm, 'POST', `/api/lists/${list.id}/items`, body)).status).toBe(400);
    expect((await send(gm, 'PATCH', `/api/lists/${list.id}/items/${list.items[0]!.id}`, body)).status).toBe(400);
    expect((await lists(gm)).find((candidate) => candidate.id === list.id)!.items).toHaveLength(1);
  });

  it('cannot be read, changed, sent or deleted by another account', async () => {
    const list = (await lists(gm)).find((candidate) => candidate.kind === 'events')!;
    const item = list.items[0]!;
    const attempts: Array<['POST' | 'PATCH' | 'DELETE', string, unknown]> = [
      ['PATCH', `/api/lists/${list.id}`, { title: 'Taken' }],
      ['DELETE', `/api/lists/${list.id}`, undefined],
      ['POST', `/api/lists/${list.id}/items`, ENTRY],
      ['PATCH', `/api/lists/${list.id}/items/${item.id}`, { name: 'Taken' }],
      ['DELETE', `/api/lists/${list.id}/items/${item.id}`, undefined],
      ['POST', `/api/lists/${list.id}/send`, { accountId: idOf('Name of owner') }],
    ];
    for (const [method, path, body] of attempts) expect([path, (await send(owner, method, path, body)).status]).toEqual([path, 404]);
    expect(await lists(owner)).toEqual([]);
    expect((await lists(gm)).find((candidate) => candidate.id === list.id)).toEqual(list);
  });

  it('are renamed, and an entry in one list cannot be reached through another list', async () => {
    const [collaborators, events] = await lists(gm);
    const renamed = await changed(gm, 'PATCH', `/${collaborators!.id}`, { title: 'Renamed list' }, 200);
    expect(renamed[0]!.title).toBe('Renamed list');
    expect((await send(gm, 'PATCH', `/api/lists/${collaborators!.id}`, { title: '' })).status).toBe(400);
    const item = events!.items[0]!;
    expect((await send(gm, 'PATCH', `/api/lists/${collaborators!.id}/items/${item.id}`, { name: 'Moved' })).status).toBe(404);
    expect((await send(gm, 'DELETE', `/api/lists/${collaborators!.id}/items/${item.id}`)).status).toBe(404);
    expect((await lists(gm))[1]!.items[0]!.name).toBe(ENTRY.name);
  });
});

describe('sending a copy of a list', () => {
  it('gives the other account its own list, marked with the sender, and leaves the original alone', async () => {
    const original = (await lists(gm)).find((candidate) => candidate.kind === 'events')!;
    site.now += 3600;
    const sent = await send(gm, 'POST', `/api/lists/${original.id}/send`, { accountId: idOf('Name of owner') });
    expect([sent.status, await sent.json()]).toEqual([201, { to: 'Name of owner' }]);
    const received = await lists(owner);
    expect(received).toHaveLength(1);
    const copy = received[0]!;
    expect(copy.id).not.toBe(original.id);
    expect([copy.kind, copy.title, copy.copiedFrom, copy.createdAt]).toEqual(['events', 'Events list', 'Name of gm', site.now]);
    expect(copy.items.map(({ id: _, ...rest }) => rest)).toEqual(original.items.map(({ id: _, ...rest }) => rest));
    expect(copy.items[0]!.id).not.toBe(original.items[0]!.id);
    expect((await lists(gm)).find((candidate) => candidate.id === original.id)).toEqual(original);
  });

  it('keeps the two lists separate after the copy is made', async () => {
    const original = (await lists(gm)).find((candidate) => candidate.kind === 'events')!;
    const copy = (await lists(owner))[0]!;
    await changed(owner, 'PATCH', `/${copy.id}/items/${copy.items[0]!.id}`, { name: 'Changed in the copy' }, 200);
    await changed(owner, 'POST', `/${copy.id}/items`, { name: 'Added in the copy' }, 201);
    await changed(gm, 'PATCH', `/${original.id}/items/${original.items[0]!.id}`, { note: 'Changed in the original' }, 200);
    expect((await lists(gm)).find((candidate) => candidate.id === original.id)!.items.map((item) => [item.name, item.note])).toEqual([[ENTRY.name, 'Changed in the original']]);
    expect((await lists(owner))[0]!.items.map((item) => [item.name, item.note])).toEqual([
      ['Changed in the copy', ENTRY.note],
      ['Added in the copy', ''],
    ]);
    await changed(owner, 'DELETE', `/${copy.id}`, undefined, 200);
    expect((await lists(gm)).find((candidate) => candidate.id === original.id)!.items).toHaveLength(1);
  });

  it.each([
    ['the sender', () => idOf('Name of gm')],
    ['an account that does not exist', () => 999999],
    ['something that is not an account number', () => '2'],
  ])('is refused when the receiver is %s', async (_name, receiver) => {
    const original = (await lists(gm)).find((candidate) => candidate.kind === 'events')!;
    expect((await send(gm, 'POST', `/api/lists/${original.id}/send`, { accountId: receiver() })).status).toBe(400);
    expect(await lists(owner)).toEqual([]);
  });
});

describe('sending a copy of a project', () => {
  let project: Project;

  async function read(token: string, id: number): Promise<Project> {
    return (await site.signedIn(token, `/api/projects/${id}`)).json();
  }

  const parts = (value: Project) => ({
    kind: value.kind,
    title: value.title,
    goal: value.goal,
    stage: value.stage,
    eventDate: value.eventDate,
    partners: value.partners.map(({ id: _, ...rest }) => rest),
    ideas: value.ideaList.map(({ id: _, ...rest }) => rest),
    materials: value.materialList.map(({ id: _, ...rest }) => rest),
    sections: value.sections.map(({ id: _, ...rest }) => rest),
    tasks: value.tasks.map(({ id: _, ...rest }) => rest),
  });

  beforeAll(async () => {
    const created = await send(gm, 'POST', '/api/projects', { kind: 'event', title: 'Shared event', goal: 'Goal text.', eventDate: '2027-04-17' });
    project = await created.json();
    const path = `/api/projects/${project.id}`;
    await send(gm, 'POST', `${path}/ideas`, { text: 'First idea' });
    await send(gm, 'POST', `${path}/ideas`, { text: 'Second idea' });
    await send(gm, 'POST', `${path}/sections`, { heading: 'Section one', body: 'Body one' });
    await send(gm, 'POST', `${path}/sections`, { heading: 'Section two', body: 'Body two' });
    await send(gm, 'POST', `${path}/tasks`, { text: 'Task one', ownerName: 'Name of gm', dueOn: '2027-04-01' });
    await send(gm, 'POST', `${path}/partners`, { name: 'Partner one', organization: 'Organization', role: 'Role', contact: 'Contact' });
    await send(gm, 'POST', `${path}/materials`, { itemKey: 'fact:test', title: 'Material one', detail: 'Detail', path: '/hi-pointe' });
    await send(gm, 'PATCH', path, { stage: 'plan' });
    project = await read(gm, project.id);
    await send(gm, 'PATCH', `${path}/tasks/${project.tasks[0]!.id}`, { done: true });
    await send(gm, 'PATCH', `${path}/ideas/${project.ideaList[0]!.id}`, { status: 'kept' });
    project = await read(gm, project.id);
    expect(project.ideaList.map((idea) => idea.status)).toEqual(['kept', 'open']);
    expect([project.ideaList.length, project.sections.length, project.tasks.length, project.partners.length, project.materialList.length]).toEqual([2, 2, 1, 1, 1]);
  });

  it('gives the other account a full copy it owns alone, marked with the sender', async () => {
    site.now += 3600;
    const sent = await send(gm, 'POST', `/api/projects/${project.id}/send`, { accountId: idOf('Name of owner') });
    expect([sent.status, await sent.json()]).toEqual([201, { to: 'Name of owner' }]);
    const received = await projects(owner);
    expect(received.map((entry) => [entry.title, entry.copiedFrom, entry.createdAt, entry.ownerName, entry.isOwner, entry.memberNames])).toEqual([
      ['Shared event', 'Name of gm', site.now, 'Name of owner', true, ['Name of owner']],
    ]);
    const copy = await read(owner, received[0]!.id);
    expect(copy.id).not.toBe(project.id);
    expect(parts(copy)).toEqual(parts(project));
    expect(copy.tasks[0]!.doneAt).not.toBeNull();
  });

  it('leaves the original unchanged, with no new member, and unreadable by the receiver', async () => {
    expect(await read(gm, project.id)).toEqual(project);
    expect((await site.signedIn(owner, `/api/projects/${project.id}`)).status).toBe(404);
    expect((await projects(gm)).filter((entry) => entry.title === 'Shared event')).toHaveLength(1);
  });

  it('keeps the two projects separate after the copy is made', async () => {
    const copy = (await projects(owner))[0]!;
    await send(owner, 'POST', `/api/projects/${copy.id}/ideas`, { text: 'Idea in the copy' });
    await send(owner, 'PATCH', `/api/projects/${copy.id}`, { title: 'Renamed copy' });
    await send(gm, 'POST', `/api/projects/${project.id}/ideas`, { text: 'Idea in the original' });
    expect((await read(owner, copy.id)).ideaList.map((idea) => idea.text)).toEqual(['First idea', 'Second idea', 'Idea in the copy']);
    const original = await read(gm, project.id);
    expect([original.title, original.ideaList.map((idea) => idea.text)]).toEqual(['Shared event', ['First idea', 'Second idea', 'Idea in the original']]);
    expect((await send(owner, 'DELETE', `/api/projects/${copy.id}`)).status).toBe(200);
    expect((await read(gm, project.id)).ideaList).toHaveLength(3);
    project = await read(gm, project.id);
  });

  it('is refused for a project the sender cannot open, and for the sender as receiver', async () => {
    expect((await send(owner, 'POST', `/api/projects/${project.id}/send`, { accountId: idOf('Name of gm') })).status).toBe(404);
    expect((await send(gm, 'POST', `/api/projects/${project.id}/send`, { accountId: idOf('Name of gm') })).status).toBe(400);
    expect((await send(gm, 'POST', `/api/projects/${project.id}/send`, {})).status).toBe(400);
    expect(await projects(owner)).toEqual([]);
  });

  it('starts a new project from a saved one for the same account, named as a copy, and leaves the saved one in the library', async () => {
    await send(gm, 'PATCH', `/api/projects/${project.id}`, { archived: true });
    const made = await send(gm, 'POST', `/api/projects/${project.id}/copy`, {});
    expect(made.status).toBe(201);
    const copy = (await made.json()) as Project;
    expect([copy.title, copy.copiedFrom, copy.archived, copy.isOwner, copy.memberNames]).toEqual(['Copy of Shared event', '', false, true, ['Name of gm']]);
    expect({ ...parts(copy), title: '' }).toEqual({ ...parts(await read(gm, project.id)), title: '' });
    expect((await read(gm, project.id)).archived).toBe(true);
    expect((await send(owner, 'POST', `/api/projects/${project.id}/copy`, {})).status).toBe(404);
    await send(gm, 'DELETE', `/api/projects/${copy.id}`);
  });

  it('cuts a copied title to the title limit', async () => {
    const long = (await (await send(gm, 'POST', '/api/projects', { kind: 'project', title: 'x'.repeat(LIMITS.projectTitle), goal: '', eventDate: '' })).json()) as Project;
    const copy = (await (await send(gm, 'POST', `/api/projects/${long.id}/copy`, {})).json()) as Project;
    expect(copy.title).toBe(`Copy of ${'x'.repeat(LIMITS.projectTitle - 8)}`);
    await send(gm, 'DELETE', `/api/projects/${copy.id}`);
    await send(gm, 'DELETE', `/api/projects/${long.id}`);
  });
});

describe('sending a copy of the workspace', () => {
  const PIN = { itemKey: 'fact:one', title: 'Pinned one', detail: 'Detail', path: '/hi-pointe' };

  it('copies projects in use, every list and pinned items, and nothing else', async () => {
    await send(gm, 'POST', '/api/projects', { kind: 'project', title: 'In use', goal: '', eventDate: '' });
    await send(gm, 'POST', '/api/pins', PIN);
    await send(gm, 'POST', '/api/pins', { ...PIN, itemKey: 'fact:two', title: 'Pinned two' });
    await send(owner, 'POST', '/api/pins', { ...PIN, title: 'Already pinned by the receiver' });
    await send(gm, 'POST', '/api/todos', { text: 'A to-do that is not sent' });
    await send(gm, 'POST', '/api/journal', { text: 'A journal entry that is not sent', entryDate: '2026-12-20' });
    const before = { projects: await projects(gm), lists: await lists(gm), workspace: (await (await site.signedIn(gm, '/api/workspace')).json()) as Workspace };
    expect([before.workspace.todos.length, before.workspace.journal.length]).toEqual([1, 1]);

    const sent = await send(gm, 'POST', '/api/workspace/send', { accountId: idOf('Name of owner') });
    expect(sent.status).toBe(201);
    const result = (await sent.json()) as WorkspaceCopy;
    expect(result).toEqual({ to: 'Name of owner', projects: 1, lists: 2, pins: 1, todos: 0, reminders: 0, events: 0, journal: 0, contacts: 0 });
    expect(sentText(result)).toBe('Name of owner received 1 project, 2 lists and 1 pinned item.');

    expect((await projects(owner)).map((entry) => [entry.title, entry.copiedFrom, entry.archived])).toEqual([['In use', 'Name of gm', false]]);
    expect((await lists(owner)).map((list) => [list.kind, list.title, list.copiedFrom, list.items.length])).toEqual([
      ['collaborators', 'Renamed list', 'Name of gm', 0],
      ['events', 'Events list', 'Name of gm', 1],
    ]);
    const received = (await (await site.signedIn(owner, '/api/workspace')).json()) as Workspace;
    expect(received.pins.map((pin) => [pin.title, pin.copiedFrom]).sort()).toEqual([
      ['Already pinned by the receiver', ''],
      ['Pinned two', 'Name of gm'],
    ]);
    expect([received.todos, received.calendar, received.journal]).toEqual([[], [], []]);

    expect({ projects: await projects(gm), lists: await lists(gm), workspace: await (await site.signedIn(gm, '/api/workspace')).json() }).toEqual(before);
  });

  it('also copies to-dos, reminders, the schedule and the journal when they are asked for, each marked with the sender', async () => {
    await send(gm, 'POST', '/api/todos', { text: 'A second to-do' });
    const todos = ((await (await site.signedIn(gm, '/api/workspace')).json()) as Workspace).todos;
    await send(gm, 'PATCH', `/api/todos/${todos[0]!.id}`, { done: true });
    await send(gm, 'POST', '/api/calendar', { kind: 'reminder', title: 'A reminder', onDate: '2027-01-05', atTime: null, note: 'Reminder note' });
    await send(gm, 'POST', '/api/calendar', { kind: 'event', title: 'A schedule event', onDate: '2027-02-06', atTime: '18:00', note: '' });
    const before = (await (await site.signedIn(gm, '/api/workspace')).json()) as Workspace;
    expect([before.todos.length, before.calendar.length, before.journal.length]).toEqual([2, 2, 1]);
    site.now += 3600;

    const only = (await (await send(gm, 'POST', '/api/workspace/send', { accountId: idOf('Name of owner'), include: ['reminders'] })).json()) as WorkspaceCopy;
    expect([only.todos, only.reminders, only.events, only.journal]).toEqual([0, 1, 0, 0]);
    let received = (await (await site.signedIn(owner, '/api/workspace')).json()) as Workspace;
    expect(received.calendar.map(({ id: _, ...rest }) => rest)).toEqual([
      { kind: 'reminder', title: 'A reminder', onDate: '2027-01-05', atTime: null, note: 'Reminder note', createdAt: site.now, doneAt: null, copiedFrom: 'Name of gm' },
    ]);
    expect([received.todos, received.journal]).toEqual([[], []]);

    const all = (await (await send(gm, 'POST', '/api/workspace/send', { accountId: idOf('Name of owner'), include: ['journal', 'events', 'todos'] })).json()) as WorkspaceCopy;
    expect([all.pins, all.todos, all.reminders, all.events, all.journal]).toEqual([0, 2, 0, 1, 1]);
    expect(sentText(all)).toBe(`Name of owner received ${all.projects} project, ${all.lists} lists, 0 pinned items, 2 to-dos, 1 schedule event and 1 journal entry.`);
    received = (await (await site.signedIn(owner, '/api/workspace')).json()) as Workspace;
    expect(received.todos.map((todo) => [todo.text, todo.doneAt !== null, todo.copiedFrom, todo.createdAt])).toEqual([
      ['A to-do that is not sent', true, 'Name of gm', site.now],
      ['A second to-do', false, 'Name of gm', site.now],
    ]);
    expect(received.calendar.map((item) => [item.kind, item.title, item.atTime, item.copiedFrom])).toEqual([
      ['reminder', 'A reminder', null, 'Name of gm'],
      ['event', 'A schedule event', '18:00', 'Name of gm'],
    ]);
    expect(received.journal.map((entry) => [entry.entryDate, entry.text, entry.copiedFrom])).toEqual([['2026-12-20', 'A journal entry that is not sent', 'Name of gm']]);
    expect((await (await site.signedIn(gm, '/api/workspace')).json()) as Workspace).toEqual(before);
  });

  it.each([
    ['a word that is not one of the four', ['todos', 'passwords']],
    ['something that is not a list', 'todos'],
  ])('is refused when the extra parts are %s', async (_name, include) => {
    expect((await send(gm, 'POST', '/api/workspace/send', { accountId: idOf('Name of owner'), include })).status).toBe(400);
  });

  it('is refused without a receiver, to the sender, and without signing in', async () => {
    expect((await send(gm, 'POST', '/api/workspace/send', {})).status).toBe(400);
    expect((await send(gm, 'POST', '/api/workspace/send', { accountId: idOf('Name of gm') })).status).toBe(400);
    expect((await site.request('/api/workspace/send', write('POST', { accountId: idOf('Name of owner') }))).status).toBe(401);
  });
});

describe('removing an account', () => {
  it('removes its lists and their entries and leaves other accounts lists alone', async () => {
    const kept = await lists(gm);
    for (const statement of accountRemovalStatements(String(idOf('Name of owner')))) await database.db.prepare(statement).run();
    const counts = await database.db
      .prepare('SELECT (SELECT COUNT(*) FROM lists WHERE owner_id = ?1) AS lists, (SELECT COUNT(*) FROM list_items) AS items')
      .bind(idOf('Name of owner'))
      .first();
    expect(counts).toEqual({ lists: 0, items: kept.reduce((sum, list) => sum + list.items.length, 0) });
    expect(await lists(gm)).toEqual(kept);
  });
});

describe('list wording', () => {
  const item = { id: 1, ...ENTRY, contact: '', doneAt: null };

  it('shows only the fields that are filled in, in the order of the kind', () => {
    expect(filledFields(item, 'events').map(([key]) => key)).toEqual(['held', 'place', 'attendance', 'audience', 'about', 'link', 'note']);
    expect(filledFields(item, 'collaborators').map(([key, label]) => [key, label])).toEqual([
      ['about', 'What they do'],
      ['audience', 'Who they reach'],
      ['place', 'Where they are'],
      ['link', 'Link'],
      ['note', 'Note'],
    ]);
  });

  it('counts entries in the words of the kind', () => {
    expect([entryCount(0, 'events'), entryCount(1, 'events'), entryCount(2, 'collaborators'), entryCount(1, 'collaborators')]).toEqual([
      '0 events',
      '1 event',
      '2 collaborators',
      '1 collaborator',
    ]);
  });

  it('words what a workspace copy sent, leaving out extra parts that sent nothing', () => {
    const sent = { to: 'Name', projects: 2, lists: 1, pins: 0, todos: 0, reminders: 0, events: 0, journal: 0, contacts: 0 };
    expect(sentText(sent)).toBe('Name received 2 projects, 1 list and 0 pinned items.');
    expect(sentText({ ...sent, todos: 1, reminders: 2, events: 3, journal: 2 })).toBe(
      'Name received 2 projects, 1 list, 0 pinned items, 1 to-do, 2 reminders, 3 schedule events and 2 journal entries.',
    );
    expect(sentText({ ...sent, contacts: 1 })).toBe('Name received 2 projects, 1 list, 0 pinned items and 1 contact.');
  });

  it('has the two kinds the database accepts', () => {
    expect(LIST_KINDS.map((text) => text.kind)).toEqual(['collaborators', 'events']);
    expect(kindText('events').done).toBe('Looked into');
  });
});

describe('the library', () => {
  const summary = (id: number, kind: 'event' | 'project', archived: boolean): ProjectSummary => ({
    id,
    kind,
    title: `Project ${id}`,
    goal: '',
    stage: 'final',
    eventDate: '',
    copiedFrom: '',
    copyUnseen: false,
    ownerName: 'Name of gm',
    isOwner: true,
    archived,
    createdAt: 1,
    updatedAt: 1,
    ideas: 0,
    materials: 0,
    tasksDone: 0,
    tasksTotal: 0,
    budgetCents: null,
    memberNames: ['Name of gm'],
  });

  it('holds only saved projects, events apart from projects', () => {
    const shelves = libraryShelves([summary(1, 'event', true), summary(2, 'project', false), summary(3, 'project', true), summary(4, 'event', false), summary(5, 'event', true)]);
    expect(shelves.map((shelf) => [shelf.title, shelf.projects.map((project) => project.id)])).toEqual([
      ['Events', [1, 5]],
      ['Projects', [3]],
    ]);
  });
});

describe('the workspace pages', () => {
  const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

  it('keep the lists and the workspace copy in their own drawers at the edge of the desk', () => {
    expect(read('web/app/pages/DeskPage.tsx')).toMatch(/case 'lists':\s*return <WorkLists \/>;[\s\S]*case 'send':\s*return <SendWorkspace \/>;/);
  });

  it('link the workspace to the library and open the library at its own address', () => {
    expect(read('web/app/parts/ProjectList.tsx')).toMatch(/href="\/workspace\/library"[^>]*>\s*Library: \{saved\} saved/);
    expect(matchRoute('/workspace/library')).toEqual({ kind: 'library' });
    expect(read('web/app/main.tsx')).toContain("const page = route.kind === 'library' ? <LibraryPage /> : route.kind === 'plans' ? <PlansPage /> : route.kind === 'start' ? <StartProjectPage /> : <ProjectPage key={route.id} id={route.id} />;");
  });

  it('offer a copy of a project on its People view and a copy of each list', () => {
    expect(read('web/app/pages/ProjectPage.tsx')).toMatch(/<h2>Send a copy<\/h2>[\s\S]*sendCopy\(`\/api\/projects\/\$\{project\.id\}\/send`, accountId\)/);
    expect(read('web/app/parts/WorkLists.tsx')).toContain('sendCopy(`/api/lists/${list.id}/send`, accountId)');
  });

  it('offer the five extra parts of a workspace copy, none ticked to start, and keep each tick when several change at once', () => {
    const part = read('web/app/parts/SendWorkspace.tsx');
    expect(WORKSPACE_EXTRAS).toEqual([
      ['todos', 'To-dos'],
      ['reminders', 'Reminders'],
      ['events', 'Schedule'],
      ['journal', 'Journal'],
      ['contacts', 'Contacts'],
    ]);
    expect(part).toContain('useState<WorkspaceExtra[]>([])');
    expect(part).toContain('setInclude((current) => (checked ? [...current.filter((entry) => entry !== extra), extra] : current.filter((entry) => entry !== extra)));');
    expect(part).toContain('sendWorkspace(accountId, include)');
  });

  it('mark a received pin, to-do, reminder, schedule event and journal entry with who sent it', () => {
    const page = read('web/app/parts/WorkspaceDrawers.tsx');
    for (const row of ['pin', 'todo', 'entry']) expect(page).toMatch(new RegExp(`\\{${row}\\.copiedFrom !== '' && [\\s\\S]{0,60}class="copy-mark copy-mark-row"`));
    expect(read('web/app/parts/CalendarItemRow.tsx')).toMatch(/\{item\.copiedFrom !== '' && [\s\S]{0,60}class="copy-mark copy-mark-row"/);
  });

  it('never offer the signed-in account as the receiver', () => {
    expect(read('web/app/parts/SendCopy.tsx')).toContain('useAccounts().filter((account) => !account.isSelf)');
  });

  it('mark a received project and a received list with who sent it', () => {
    for (const path of ['web/app/parts/ProjectList.tsx', 'web/app/pages/ProjectPage.tsx']) expect(read(path)).toMatch(/project\.copiedFrom !== '' && \([\s\S]{0,80}class="copy-mark"/);
    expect(read('web/app/parts/WorkLists.tsx')).toMatch(/list\.copiedFrom !== '' && \([\s\S]{0,80}class="copy-mark"/);
    expect(read('web/app/styles/lists.css')).toMatch(/\.copy-mark \{[^}]*border-left: 2px solid var\(--violet\);/);
  });
});
