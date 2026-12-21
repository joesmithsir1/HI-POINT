import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { BOARD, LIMITS, type AccountName, type Project, type ProjectPanel, type ProjectSummary } from '../src/shared/api';
import { ADDABLE, BOARD_PATH, PANEL_TITLES, boardRows, canAdd, changed, clamp, dragged, nudge, overlaps, place, settle, stacked, type Placed } from '../web/app/board';
import { matchRoute } from '../web/app/sections';
import { firstFree } from '../src/shared/board';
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
const rect = (id: number, col: number, row: number, width: number, height: number): Placed => ({ id, col, row, width, height });
const spot = (panel: ProjectPanel): number[] => [panel.col, panel.row, panel.width, panel.height];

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

describe('arranging panels on a board', () => {
  it('knows when two panels overlap and when they only touch', () => {
    expect(overlaps(rect(1, 1, 1, 4, 4), rect(2, 4, 4, 4, 4))).toBe(true);
    expect(overlaps(rect(1, 1, 1, 4, 4), rect(2, 5, 1, 4, 4))).toBe(false);
    expect(overlaps(rect(1, 1, 1, 4, 4), rect(2, 1, 5, 4, 4))).toBe(false);
  });

  it('keeps a panel on the board and within the smallest and largest sizes', () => {
    expect(clamp({ col: 0, row: 0, width: 1, height: 1 })).toEqual({ col: 1, row: 1, width: BOARD.minWidth, height: BOARD.minHeight });
    expect(clamp({ col: 11, row: 3, width: 4, height: 3 })).toEqual({ col: 9, row: 3, width: 4, height: 3 });
    expect(clamp({ col: 1, row: 9999, width: 40, height: 99 })).toEqual({ col: 1, row: BOARD.maxRow, width: BOARD.columns, height: BOARD.maxHeight });
  });

  it('leaves the moved panel where it was put and pushes the panels under it down, never sideways', () => {
    const before = [rect(1, 1, 1, 4, 4), rect(2, 5, 1, 4, 4), rect(3, 1, 5, 4, 4)];
    const after = place(before, 2, { col: 2, row: 2, width: 4, height: 4 });
    expect(after).toEqual([rect(1, 1, 6, 4, 4), rect(2, 2, 2, 4, 4), rect(3, 1, 10, 4, 4)]);
    for (const a of after) for (const b of after) if (a.id < b.id) expect(overlaps(a, b), `${a.id} and ${b.id}`).toBe(false);
    expect(after.map((panel) => panel.id)).toEqual([1, 2, 3]);
  });

  it('moves nothing else when the moved panel lands on free space', () => {
    const before = [rect(1, 1, 1, 4, 4), rect(2, 5, 1, 4, 4)];
    expect(place(before, 2, { col: 9, row: 1, width: 4, height: 4 })).toEqual([rect(1, 1, 1, 4, 4), rect(2, 9, 1, 4, 4)]);
    expect(settle(before, 99)).toBe(before);
  });

  it('finds the first free space for a new panel, and the bottom when a row is full', () => {
    expect(firstFree([], 4, 4)).toEqual({ col: 1, row: 1, width: 4, height: 4 });
    expect(firstFree([rect(1, 1, 1, 4, 4)], 4, 6)).toEqual({ col: 5, row: 1, width: 4, height: 6 });
    expect(firstFree([rect(1, 1, 1, 4, 4), rect(2, 5, 1, 4, 6), rect(3, 9, 1, 4, 6)], 4, 6)).toEqual({ col: 1, row: 5, width: 4, height: 6 });
    expect(firstFree([rect(1, 1, 1, 12, 3)], 3, 3)).toEqual({ col: 1, row: 4, width: 3, height: 3 });
    expect(firstFree([rect(1, 1, 1, 10, 3)], 3, 3)).toEqual({ col: 1, row: 4, width: 3, height: 3 });
    expect(firstFree([rect(1, 1, 1, 9, 3)], 3, 3)).toEqual({ col: 10, row: 1, width: 3, height: 3 });
  });

  it('lists only the panels whose place or size changed', () => {
    const before = [rect(1, 1, 1, 4, 4), rect(2, 5, 1, 4, 4)];
    expect(changed(before, [rect(1, 1, 1, 4, 4), rect(2, 5, 1, 5, 4)])).toEqual([rect(2, 5, 1, 5, 4)]);
    expect(changed(before, before)).toEqual([]);
  });

  it('moves and sizes a panel one step at a time and stops at the edges', () => {
    const start = { col: 5, row: 3, width: 4, height: 4 };
    expect(nudge(start, 'left')).toEqual({ ...start, col: 4 });
    expect(nudge(start, 'right')).toEqual({ ...start, col: 6 });
    expect(nudge(start, 'up')).toEqual({ ...start, row: 2 });
    expect(nudge(start, 'down')).toEqual({ ...start, row: 4 });
    expect(nudge(start, 'wider')).toEqual({ ...start, width: 5 });
    expect(nudge(start, 'narrower')).toEqual({ ...start, width: 3 });
    expect(nudge(start, 'taller')).toEqual({ ...start, height: 5 });
    expect(nudge(start, 'shorter')).toEqual({ ...start, height: 3 });
    expect(nudge({ col: 1, row: 1, width: 2, height: 2 }, 'left')).toEqual({ col: 1, row: 1, width: 2, height: 2 });
    expect(nudge({ col: 1, row: 1, width: 2, height: 2 }, 'up')).toEqual({ col: 1, row: 1, width: 2, height: 2 });
    expect(nudge({ col: 1, row: 1, width: 2, height: 2 }, 'narrower')).toEqual({ col: 1, row: 1, width: 2, height: 2 });
    expect(nudge({ col: 9, row: 1, width: 4, height: 2 }, 'right')).toEqual({ col: 9, row: 1, width: 4, height: 2 });
    expect(nudge({ col: 9, row: 1, width: 4, height: 2 }, 'wider')).toEqual({ col: 9, row: 1, width: 4, height: 2 });
  });

  it('turns a drag in pixels into whole steps on the board', () => {
    const start = { col: 3, row: 2, width: 4, height: 4 };
    expect(dragged(start, 205, 125, 100, 60, 'move')).toEqual({ col: 5, row: 4, width: 4, height: 4 });
    expect(dragged(start, -900, -900, 100, 60, 'move')).toEqual({ col: 1, row: 1, width: 4, height: 4 });
    expect(dragged(start, 49, 29, 100, 60, 'move')).toEqual(start);
    expect(dragged(start, 210, 61, 100, 60, 'size')).toEqual({ col: 3, row: 2, width: 6, height: 5 });
    expect(dragged(start, 2000, 0, 100, 60, 'size')).toEqual({ col: 3, row: 2, width: 10, height: 4 });
    expect(dragged(start, -2000, -2000, 100, 60, 'size')).toEqual({ col: 3, row: 2, width: BOARD.minWidth, height: BOARD.minHeight });
  });

  it('orders panels top to bottom then left to right, the order used on a phone', () => {
    expect(stacked([rect(1, 5, 1, 4, 4), rect(2, 1, 5, 4, 4), rect(3, 1, 1, 4, 4)]).map((panel) => panel.id)).toEqual([3, 1, 2]);
    expect(boardRows([])).toBe(8);
    expect(boardRows([rect(1, 1, 10, 4, 6)])).toBe(16);
  });

  it('offers a note any number of times and each list once', () => {
    const panel = (kind: ProjectPanel['kind']): ProjectPanel => ({ id: 1, kind, refKey: '', title: '', body: '', col: 1, row: 1, width: 4, height: 4 });
    expect(ADDABLE).toEqual(['note', 'tasks', 'ideas', 'materials', 'partners', 'shopping', 'timeline', 'budget']);
    expect(canAdd('shopping', [panel('shopping')])).toBe(false);
    expect(canAdd('note', [panel('note')])).toBe(true);
    expect(canAdd('tasks', [panel('tasks')])).toBe(false);
    expect(canAdd('tasks', [panel('note')])).toBe(true);
    expect(Object.keys(PANEL_TITLES)).toHaveLength(10);
  });
});

describe('the panels of a project', () => {
  it('start empty: a new project has a blank board', () => {
    expect(project.panels).toEqual([]);
    expect(project.copyUnseen).toBe(false);
  });

  it('adds each new panel in the first free space, left to right then down, at the size for its kind', async () => {
    await change('POST', '/panels', { kind: 'note', title: 'First note', body: 'Text.' });
    await change('POST', '/panels', { kind: 'tasks' });
    await change('POST', '/panels', { kind: 'ideas' });
    expect(project.panels.map((panel) => [panel.kind, panel.title, panel.body, panel.refKey, ...spot(panel)])).toEqual([
      ['note', 'First note', 'Text.', '', 1, 1, 4, 4],
      ['tasks', '', '', '', 5, 1, 4, 6],
      ['ideas', '', '', '', 9, 1, 4, 6],
    ]);
  });

  it('puts one saved item on the board only when the project holds that item', async () => {
    expect(await status('POST', '/panels', { kind: 'material', refKey: 'nothing:1', title: 'Missing' })).toBe(404);
    expect(await status('POST', '/panels', { kind: 'material' })).toBe(400);
    expect(await status('POST', '/panels', { kind: 'note', refKey: 'review:1' })).toBe(400);
    await change('POST', '/materials', { itemKey: 'review:1', title: 'A review', detail: 'Detail.', path: '/competitors/reviews' });
    await change('POST', '/panels', { kind: 'material', refKey: 'review:1', title: 'A review' });
    const panel = project.panels.find((candidate) => candidate.kind === 'material')!;
    expect([panel.refKey, panel.title, ...spot(panel)]).toEqual(['review:1', 'A review', 1, 5, 4, 4]);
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
    expect([after.title, after.body, ...spot(after)]).toEqual(['Renamed', 'New text.', 1, 1, 4, 4]);
    expect(await status('PATCH', `/panels/${note.id}`, {})).toBe(400);
    expect(await status('PATCH', `/panels/${note.id}`, { title: 5 })).toBe(400);
    expect(await status('PATCH', '/panels/999999', { title: 'x' })).toBe(404);
  });

  it('saves a new arrangement for several panels in one request', async () => {
    const [note, tasks] = project.panels;
    await change('POST', '/layout', { panels: [{ id: note!.id, col: 5, row: 1, width: 8, height: 3 }, { id: tasks!.id, col: 1, row: 1, width: 4, height: 8 }] });
    const place = (id: number): number[] => spot(project.panels.find((panel) => panel.id === id)!);
    expect(place(note!.id)).toEqual([5, 1, 8, 3]);
    expect(place(tasks!.id)).toEqual([1, 1, 4, 8]);
    expect(project.panels.map((panel) => panel.kind)).toEqual(['tasks', 'note', 'ideas', 'material']);
    expect(place(project.panels.find((panel) => panel.kind === 'material')!.id)).toEqual([1, 5, 4, 4]);
  });

  it.each<[string, (id: number) => unknown]>([
    ['no panels', () => ({ panels: [] })],
    ['a panel that hangs over the right edge', (id) => ({ panels: [{ id, col: 10, row: 1, width: 4, height: 4 }] })],
    ['a panel narrower than the smallest size', (id) => ({ panels: [{ id, col: 1, row: 1, width: 1, height: 4 }] })],
    ['a panel taller than the largest size', (id) => ({ panels: [{ id, col: 1, row: 1, width: 4, height: BOARD.maxHeight + 1 }] })],
    ['a row of zero', (id) => ({ panels: [{ id, col: 1, row: 0, width: 4, height: 4 }] })],
    ['a place that is not a whole number', (id) => ({ panels: [{ id, col: 1.5, row: 1, width: 4, height: 4 }] })],
    ['the same panel twice', (id) => ({ panels: [{ id, col: 1, row: 1, width: 4, height: 4 }, { id, col: 5, row: 1, width: 4, height: 4 }] })],
    ['something that is not a list', () => ({ panels: 'all' })],
  ])('refuses an arrangement with %s and changes nothing', async (_label, body) => {
    const before = project.panels.map(spot);
    expect(await status('POST', '/layout', body(project.panels[0]!.id))).toBe(400);
    expect((await change('PATCH', `/panels/${project.panels[1]!.id}`, { title: 'Renamed' })).panels.map(spot)).toEqual(before);
  });

  it('refuses an arrangement that names a panel of another project', async () => {
    const other: Project = await (await send(gm, 'POST', '/api/projects', { kind: 'project', title: 'Other', goal: '', eventDate: '' })).json();
    const added: Project = await (await send(gm, 'POST', `/api/projects/${other.id}/panels`, { kind: 'note' })).json();
    expect(await status('POST', '/layout', { panels: [{ id: added.panels[0]!.id, col: 1, row: 1, width: 4, height: 4 }] })).toBe(404);
    expect(await status('PATCH', `/panels/${added.panels[0]!.id}`, { title: 'x' })).toBe(404);
    expect(await status('DELETE', `/panels/${added.panels[0]!.id}`)).toBe(404);
  });

  it('is closed to an account that is not in the project, and to no account at all', async () => {
    expect(await status('POST', '/panels', { kind: 'note' }, outsider)).toBe(404);
    expect(await status('POST', '/layout', { panels: [{ id: project.panels[0]!.id, col: 1, row: 1, width: 4, height: 4 }] }, outsider)).toBe(404);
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

describe('the board page', () => {
  const page = read('web/app/pages/BoardPage.tsx');
  const css = read('web/app/styles/board.css');

  it('has its own address under the project and opens in its own large window', () => {
    expect(BOARD_PATH(12)).toBe('/workspace/projects/12/board');
    expect(matchRoute('/workspace/projects/12/board')).toEqual({ kind: 'board', id: 12 });
    expect(matchRoute('/workspace/projects/12/board/extra')).toEqual({ kind: 'not-found' });
    expect(matchRoute('/workspace/projects/0/board')).toEqual({ kind: 'not-found' });
    expect(read('web/app/workspace-window.ts')).toContain("open(path, BOARD_WINDOW, 'popup=yes,width=1280,height=860')");
    expect(read('web/app/main.tsx')).toContain("if (route.kind === 'board') return <BoardPage key={route.id} id={route.id} />;");
    expect(read('web/app/pages/ProjectPage.tsx')).toMatch(/onClick=\{\(\) => openBoardWindow\(BOARD_PATH\(project\.id\)\)\}>\s*Open the board/);
  });

  it('says a new board is empty and how to fill it, with no panels put there for the person', () => {
    expect(page).toContain('{project.panels.length === 0 && <p class="empty board-empty">This board is empty.');
  });

  it('places each panel on a 12-column grid by its saved place and size', () => {
    expect(css).toMatch(/\.board-grid \{\s*display: grid;\s*grid-template-columns: repeat\(12, minmax\(0, 1fr\)\);\s*grid-auto-rows: var\(--board-row\);/);
    expect(page).toContain('style={{ gridColumn: `${panel.col} / span ${panel.width}`, gridRow: `${panel.row} / span ${panel.height}` }}');
    expect(BOARD.columns).toBe(12);
  });

  it('moves a panel by its top edge and sizes it by its corner, saving only when the pointer is let go', () => {
    expect(page).toMatch(/<header class="board-panel-head" onPointerDown=\{\(event\) => begin\(event, panel\.id, 'move'\)\} onPointerMove=\{during\} onPointerUp=\{finish\} onPointerCancel=\{finish\}>/);
    expect(page).toMatch(/<span class="board-size" aria-hidden="true" onPointerDown=\{\(event\) => begin\(event, panel\.id, 'size'\)\}/);
    expect(page).toContain("const ok = await change('POST', '/layout', { panels: moved });");
    expect(page).toContain("closest('input, button, a, details, summary') !== null) return;");
  });

  it('gives every panel the same moves as buttons, for a keyboard', () => {
    expect(page).toMatch(/\{NUDGES\.map\(\(\[action, label\]\) => \(\s*<button key=\{action\} class="button button-small" type="button" data-hint=\{`\$\{label\}, by one step`\} onClick=\{\(\) => step\(panel\.id, action\)\}>/);
  });

  it('stacks the panels in one column on a phone and takes away the moving and sizing there', () => {
    expect(css).toMatch(/@media \(max-width: 699px\) \{\s*\.board-grid \{\s*display: flex;\s*flex-direction: column;/);
    expect(css).toMatch(/\.board-arrange,\s*\.board-size \{\s*display: none;/);
    expect(page).toContain("!matchMedia('(min-width: 700px)').matches) return;");
  });

  it('saves a note when the person stops typing, and at once when they leave the box', () => {
    expect(page).toContain('pause.current = setTimeout(() => void save(written), NOTE_PAUSE_MS);');
    expect(page).toContain('const NOTE_PAUSE_MS = 1200;');
    expect(page).toContain('onBlur={(event) => void save(event.currentTarget.value)}');
    expect(page).toContain("await change('PATCH', `/panels/${panel.id}`, { body: written })");
  });

  it('loads its stylesheet', () => {
    expect(read('web/app/styles/index.css')).toContain("@import './board.css';");
  });
});

describe('the notice that a copy was sent', () => {
  const notices = read('web/app/parts/CopyNotices.tsx');

  it('names who sent it and what it is, and shows nothing when there is none', () => {
    expect(notices).toContain('const unseen = (projects ?? []).filter((project) => project.copyUnseen);');
    expect(notices).toContain('if (unseen.length === 0) return null;');
    expect(notices).toMatch(/\{project\.copiedFrom\} sent you a copy of <strong>\{project\.title\}<\/strong>\. It is yours to change\./);
  });

  it('is on the workspace page and on Home, and is cleared by opening the project or its board', () => {
    expect(read('web/app/pages/Workspace.tsx')).toContain('<CopyNotices onOpen={navigate} />');
    expect(read('web/app/parts/HomeWorkspace.tsx')).toContain('<CopyNotices onOpen={openWorkspaceWindow} />');
    for (const path of ['web/app/pages/ProjectPage.tsx', 'web/app/pages/BoardPage.tsx']) {
      expect(read(path), path).toContain("if (unseen) void changeProject(id, 'POST', '/seen', {});");
    }
  });
});
