import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { DESK, LIMITS, type AccountName, type Project, type ProjectPanel, type ProjectSummary } from '../src/shared/api';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let gm: string;
let owner: string;
let outsider: string;
let accounts: AccountName[];
let project: Project;

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const idOf = (name: string): number => accounts.find((account) => account.name === name)!.id;
const spot = (panel: ProjectPanel): number[] => [panel.x, panel.y, panel.w, panel.h];

async function send(token: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> {
  return site.signedIn(token, path, write(method, body));
}

async function change(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Project> {
  const response = await send(gm, method, `/api/projects/${project.id}${path}`, body);
  expect([method, path, response.status]).toEqual([method, path, 200]);
  project = await response.json();
  return project;
}

const status = async (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, token = gm): Promise<number> =>
  (await send(token, method, `/api/projects/${project.id}${path}`, body)).status;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  for (const name of ['gm', 'owner', 'outsider']) await addAccount(database.db, name, 'correct-horse-battery');
  gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  owner = sessionToken(await site.signIn('owner', 'correct-horse-battery'));
  outsider = sessionToken(await site.signIn('outsider', 'correct-horse-battery'));
  accounts = await (await site.signedIn(gm, '/api/accounts')).json();
  const created = await send(gm, 'POST', '/api/projects', { kind: 'project', title: 'Board test', goal: '', eventDate: '' });
  project = await created.json();
});

afterAll(async () => {
  await database.close();
});

describe('the panels of a project', () => {
  it('start empty: a new project has a blank board', () => {
    expect(project.panels).toEqual([]);
    expect(project.copyUnseen).toBe(false);
  });

  it('adds each new panel in the first free spot of the desk in view, left to right then down, at the size for its kind', async () => {
    await change('POST', '/panels', { kind: 'note', title: 'First note', body: 'Text.' });
    await change('POST', '/panels', { kind: 'tasks' });
    await change('POST', '/panels', { kind: 'ideas' });
    expect(project.panels.map((panel) => [panel.kind, panel.title, panel.body, panel.refKey, ...spot(panel)])).toEqual([
      ['note', 'First note', 'Text.', '', 24, 24, 348, 180],
      ['tasks', '', '', '', 408, 24, 348, 276],
      ['ideas', '', '', '', 792, 24, 348, 276],
    ]);
  });

  it('puts one saved item on the board only when the project holds that item', async () => {
    expect(await status('POST', '/panels', { kind: 'material', refKey: 'nothing:1', title: 'Missing' })).toBe(404);
    expect(await status('POST', '/panels', { kind: 'material' })).toBe(400);
    expect(await status('POST', '/panels', { kind: 'note', refKey: 'review:1' })).toBe(400);
    await change('POST', '/materials', { itemKey: 'review:1', title: 'A review', detail: 'Detail.', path: '/competitors/reviews' });
    await change('POST', '/panels', { kind: 'material', refKey: 'review:1', title: 'A review' });
    const panel = project.panels.find((candidate) => candidate.kind === 'material')!;
    expect([panel.refKey, panel.title, ...spot(panel)]).toEqual(['review:1', 'A review', 24, 240, 348, 180]);
  });

  it.each<[string, unknown]>([
    ['a kind that does not exist', { kind: 'chart' }],
    ['no kind', {}],
    ['a title that is too long', { kind: 'note', title: 'x'.repeat(LIMITS.panelTitle + 1) }],
    ['a body that is too long', { kind: 'note', body: 'x'.repeat(LIMITS.panelBody + 1) }],
    ['a body that is not text', { kind: 'note', body: 4 }],
  ])('refuses a panel with %s', async (_label, body) => {
    expect(await status('POST', '/panels', body)).toBe(400);
  });

  it('changes the title and the text of a note', async () => {
    const note = project.panels.find((panel) => panel.kind === 'note')!;
    await change('PATCH', `/panels/${note.id}`, { body: 'New text.' });
    await change('PATCH', `/panels/${note.id}`, { title: 'Renamed' });
    const after = project.panels.find((panel) => panel.id === note.id)!;
    expect([after.title, after.body, ...spot(after)]).toEqual(['Renamed', 'New text.', 24, 24, 348, 180]);
    expect(await status('PATCH', `/panels/${note.id}`, {})).toBe(400);
    expect(await status('PATCH', `/panels/${note.id}`, { title: 5 })).toBe(400);
    expect(await status('PATCH', '/panels/999999', { title: 'x' })).toBe(404);
  });

  it('saves a new arrangement for several panels in one request', async () => {
    const [note, tasks] = project.panels;
    await change('POST', '/layout', { pieces: [{ id: note!.id, x: 500, y: 30, w: 700, h: 160, z: 9 }, { id: tasks!.id, x: 0, y: 0, w: 360, h: 400, z: 8 }] });
    const place = (id: number): number[] => spot(project.panels.find((panel) => panel.id === id)!);
    expect(place(note!.id)).toEqual([500, 30, 700, 160]);
    expect(place(tasks!.id)).toEqual([0, 0, 360, 400]);
    expect(project.panels.map((panel) => panel.kind)).toEqual(['ideas', 'material', 'tasks', 'note']);
    expect(place(project.panels.find((panel) => panel.kind === 'material')!.id)).toEqual([24, 240, 348, 180]);
  });

  it.each<[string, (id: number) => unknown]>([
    ['no panels', () => ({ pieces: [] })],
    ['a panel that hangs over the right edge', (id) => ({ pieces: [{ id, x: DESK.width - 100, y: 0, w: 300, h: 200, z: 1 }] })],
    ['a panel narrower than the smallest size', (id) => ({ pieces: [{ id, x: 0, y: 0, w: 10, h: 200, z: 1 }] })],
    ['a panel taller than the largest size', (id) => ({ pieces: [{ id, x: 0, y: 0, w: 300, h: DESK.maxHeight + 1, z: 1 }] })],
    ['a place above the desk', (id) => ({ pieces: [{ id, x: 0, y: -1, w: 300, h: 200, z: 1 }] })],
    ['a place that is not a whole number', (id) => ({ pieces: [{ id, x: 1.5, y: 0, w: 300, h: 200, z: 1 }] })],
    ['the same panel twice', (id) => ({ pieces: [{ id, x: 0, y: 0, w: 300, h: 200, z: 1 }, { id, x: 10, y: 0, w: 300, h: 200, z: 1 }] })],
    ['something that is not a list', () => ({ pieces: 'all' })],
    ['the old grid places', (id) => ({ panels: [{ id, col: 1, row: 1, width: 4, height: 4 }] })],
  ])('refuses an arrangement with %s and changes nothing', async (_label, body) => {
    const before = project.panels.map(spot);
    expect(await status('POST', '/layout', body(project.panels[0]!.id))).toBe(400);
    expect((await change('PATCH', `/panels/${project.panels[1]!.id}`, { title: 'Renamed' })).panels.map(spot)).toEqual(before);
  });

  it('refuses an arrangement that names a panel of another project', async () => {
    const other: Project = await (await send(gm, 'POST', '/api/projects', { kind: 'project', title: 'Other', goal: '', eventDate: '' })).json();
    const added: Project = await (await send(gm, 'POST', `/api/projects/${other.id}/panels`, { kind: 'note' })).json();
    expect(await status('POST', '/layout', { pieces: [{ id: added.panels[0]!.id, x: 0, y: 0, w: 300, h: 200, z: 1 }] })).toBe(404);
    expect(await status('PATCH', `/panels/${added.panels[0]!.id}`, { title: 'x' })).toBe(404);
    expect(await status('DELETE', `/panels/${added.panels[0]!.id}`)).toBe(404);
  });

  it('is closed to an account that is not in the project, and to no account at all', async () => {
    expect(await status('POST', '/panels', { kind: 'note' }, outsider)).toBe(404);
    expect(await status('POST', '/layout', { pieces: [{ id: project.panels[0]!.id, x: 0, y: 0, w: 300, h: 200, z: 1 }] }, outsider)).toBe(404);
    expect((await site.request(`/api/projects/${project.id}/panels`, write('POST', { kind: 'note' }))).status).toBe(401);
  });

  it('removes a panel and leaves what it showed in the project', async () => {
    const tasks = project.panels.find((panel) => panel.kind === 'tasks')!;
    await change('POST', '/tasks', { text: 'A task' });
    await change('DELETE', `/panels/${tasks.id}`);
    expect(project.panels.some((panel) => panel.id === tasks.id)).toBe(false);
    expect(project.tasks.map((task) => task.text)).toEqual(['A task']);
  });

  it('stops at the limit on panels in one project', async () => {
    const rows = Array.from({ length: LIMITS.panelsPerProject - project.panels.length }, (_unused, index) =>
      database.db.prepare("INSERT INTO project_panels (project_id, kind, ref_key, title, body, col, row, width, height, created_at) VALUES (?1, 'note', '', '', '', 1, ?2, 4, 4, 1)").bind(project.id, 100 + index * 4),
    );
    await database.db.batch(rows);
    expect(await status('POST', '/panels', { kind: 'note' })).toBe(409);
    await database.db.prepare('DELETE FROM project_panels WHERE project_id = ?1 AND row >= 100').bind(project.id).run();
  });
});

describe('a copy of a project that has a board', () => {
  let copyId: number;

  it('carries the panels, in the same places, to the person it is sent to', async () => {
    const sent = await send(gm, 'POST', `/api/projects/${project.id}/send`, { accountId: idOf('Name of owner') });
    expect(sent.status).toBe(201);
    const received: ProjectSummary[] = await (await site.signedIn(owner, '/api/projects')).json();
    copyId = received.find((entry) => entry.title === 'Board test')!.id;
    const copy: Project = await (await site.signedIn(owner, `/api/projects/${copyId}`)).json();
    expect(copy.panels.map((panel) => [panel.kind, panel.title, panel.body, panel.refKey, ...spot(panel)])).toEqual(
      project.panels.map((panel) => [panel.kind, panel.title, panel.body, panel.refKey, ...spot(panel)]),
    );
    expect(copy.panels.every((panel) => !project.panels.some((original) => original.id === panel.id))).toBe(true);
    expect(copy.materialList.map((item) => item.itemKey)).toEqual(['review:1']);
  });

  it('is marked as not yet seen for the person who received it, and for nobody else', async () => {
    const received: ProjectSummary[] = await (await site.signedIn(owner, '/api/projects')).json();
    expect(received.find((entry) => entry.id === copyId)).toMatchObject({ copiedFrom: 'Name of gm', copyUnseen: true, isOwner: true });
    const mine: ProjectSummary[] = await (await site.signedIn(gm, '/api/projects')).json();
    expect(mine.every((entry) => !entry.copyUnseen)).toBe(true);
  });

  it('can be worked on by the person who received it without changing the original', async () => {
    const changedCopy = await send(owner, 'POST', `/api/projects/${copyId}/panels`, { kind: 'note', title: 'Added by the receiver' });
    expect(changedCopy.status).toBe(200);
    expect((await (changedCopy.json() as Promise<Project>)).panels.some((panel) => panel.title === 'Added by the receiver')).toBe(true);
    const original: Project = await (await site.signedIn(gm, `/api/projects/${project.id}`)).json();
    expect(original.panels.some((panel) => panel.title === 'Added by the receiver')).toBe(false);
    expect((await send(gm, 'POST', `/api/projects/${copyId}/panels`, { kind: 'note' })).status).toBe(404);
  });

  it('stops being marked once the person who received it has opened it', async () => {
    const seen = await send(owner, 'POST', `/api/projects/${copyId}/seen`, {});
    expect(seen.status).toBe(200);
    expect(((await seen.json()) as Project).copyUnseen).toBe(false);
    const received: ProjectSummary[] = await (await site.signedIn(owner, '/api/projects')).json();
    expect(received.find((entry) => entry.id === copyId)!.copyUnseen).toBe(false);
    const row = await database.db.prepare('SELECT copy_seen_at AS seenAt FROM projects WHERE id = ?1').bind(copyId).first<{ seenAt: number }>();
    expect(row!.seenAt).toBe(site.now);
  });

  it('does not mark a copy a person makes of their own project', async () => {
    const own: Project = await (await send(gm, 'POST', `/api/projects/${project.id}/copy`, {})).json();
    expect([own.title, own.copiedFrom, own.copyUnseen, own.panels.length]).toEqual(['Copy of Board test', '', false, project.panels.length]);
  });

  it('treats copies made before boards existed as already seen', () => {
    expect(read('migrations/0049_project_panels.sql')).toContain("UPDATE projects SET copy_seen_at = created_at WHERE copied_from <> '';");
  });
});

describe('the notice that a copy was sent', () => {
  const notices = read('web/app/parts/CopyNotices.tsx');

  it('names who sent it and what it is, and shows nothing when there is none', () => {
    expect(notices).toContain('const unseen = (projects ?? []).filter((project) => project.copyUnseen);');
    expect(notices).toContain('if (unseen.length === 0) return null;');
    expect(notices).toMatch(/\{project\.copiedFrom\} sent you a copy of <strong>\{project\.title\}<\/strong>\. It is yours to change\./);
  });

  it('is on the desk and on Home, and is cleared by opening the project or laying it on the desk', () => {
    expect(read('web/app/pages/DeskPage.tsx')).toContain('<CopyNotices onOpen={navigate} />');
    for (const page of ['Home', 'PhoneHome']) expect(read(`web/app/pages/${page}.tsx`)).toContain('<CopyNotices onOpen={openWorkspaceWindow} />');
    expect(read('web/app/pages/ProjectPage.tsx')).toContain("if (unseen) void changeProject(id, 'POST', '/seen', {});");
    expect(read('web/app/pages/DeskPage.tsx')).toContain("if (unseen) void changeProject(projectId, 'POST', '/seen', {});");
  });
});

describe('the desk of a project that starts with a plan', () => {
  const start = async (fields: object): Promise<Project> => (await send(gm, 'POST', '/api/projects', { kind: 'project', title: 'Started', goal: '', eventDate: '', ...fields })).json();

  it('is laid out from the start, with no piece over another and all of it in reach of a laptop', async () => {
    const started = await start({ sections: [{ heading: 'First', body: 'Text.' }], tasks: ['A task'] });
    expect(started.panels.map((panel) => panel.kind)).toEqual(['plan', 'timeline', 'tasks', 'ideas']);
    for (const one of started.panels) {
      expect(one.x + one.w).toBeLessThanOrEqual(1152);
      for (const other of started.panels.filter((each) => each.id !== one.id)) expect(one.x < other.x + other.w && other.x < one.x + one.w && one.y < other.y + other.h && other.y < one.y + one.h, `${one.kind} over ${other.kind}`).toBe(false);
    }
    expect((await start({ tasks: ['A task'] })).panels).toHaveLength(4);
    expect((await start({})).panels).toEqual([]);
  });

  it('can hold the written plan once', async () => {
    const started = await start({});
    for (let attempt = 0; attempt < 2; attempt += 1) await send(gm, 'POST', `/api/projects/${started.id}/panels`, { kind: 'plan' });
    const after: Project = await (await site.signedIn(gm, `/api/projects/${started.id}`)).json();
    expect(after.panels.map((panel) => panel.kind)).toEqual(['plan']);
  });

  it('shows the plan as it is written on the project page, and lists the parts first on a phone', () => {
    const panels = read('web/app/parts/ProjectPanels.tsx');
    expect(panels).toContain("if (panel.kind === 'plan') return <PlanPanel project={project} />;");
    expect(panels).toMatch(/project\.sections\.map\([\s\S]*<SectionText body=\{section\.body\} \/>/);
    const desk = read('web/app/pages/DeskPage.tsx');
    expect(desk.indexOf('aria-label="Parts of this project"')).toBeGreaterThan(-1);
    expect(desk.indexOf('aria-label="Parts of this project"')).toBeLessThan(desk.indexOf('class="today-tile phone-desk-open"'));
  });
});

describe('the name of a workspace', () => {
  it('changes on its own, and everything else in the project stays', async () => {
    const made = (await (await send(gm, 'POST', '/api/projects', { kind: 'event', title: 'First name', goal: 'Keep this', eventDate: '2027-04-20', tasks: ['One'] })).json()) as Project;
    const renamed = (await (await send(gm, 'PATCH', `/api/projects/${made.id}`, { title: 'Second name' })).json()) as Project;
    expect(renamed).toEqual({ ...made, title: 'Second name', updatedAt: renamed.updatedAt });
    expect((await send(outsider, 'PATCH', `/api/projects/${made.id}`, { title: 'Not theirs' })).status).toBe(404);
    expect((await send(outsider, 'DELETE', `/api/projects/${made.id}`)).status).toBe(404);
    expect((await send(gm, 'DELETE', `/api/projects/${made.id}`)).status).toBe(200);
    expect((await site.signedIn(gm, `/api/projects/${made.id}`)).status).toBe(404);
  });

  it('is changed and deleted from the bar beside it, on a laptop and a phone, and only its owner sees Delete', () => {
    const desk = read('web/app/pages/DeskPage.tsx');
    expect(desk).toMatch(/<\/select>\s*\{project !== null && <WorkspaceName key=\{project\.id\} project=\{project\} \/>\}/);
    expect(desk.match(/\{picker\}/g)).toHaveLength(2);
    expect(read('web/app/parts/WorkspaceName.tsx')).toMatch(/\{project\.isOwner && <ConfirmButton label="Delete"/);
  });
});
