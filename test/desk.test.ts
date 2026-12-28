import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { DESK, LIMITS, type Desk, type DeskPiece, type DeskPlace } from '../src/shared/api';
import { DEFAULT_VIEW, freeSpot } from '../src/shared/board';
import { changedPlaces, clampPlace, deskExtent, dragged, inColumn, keyed, raised, swapped, type Placed } from '../web/app/desk';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let gm: string;
let other: string;
let gmId: number;
let otherId: number;
const ids: Record<string, number> = {};

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const at = (id: number, x: number, y: number, w = 300, h = 200, z = 1): Placed => ({ id, x, y, w, h, z });
const box = (piece: DeskPlace): number[] => [piece.x, piece.y, piece.w, piece.h];

async function send(token: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> {
  return site.signedIn(token, path, write(method, body));
}

async function desk(token = gm): Promise<DeskPiece[]> {
  return ((await (await site.signedIn(token, '/api/desk')).json()) as Desk).pieces;
}

async function put(body: unknown, token = gm): Promise<Response> {
  return send(token, 'POST', '/api/desk', body);
}

async function insert(sql: string, ...values: unknown[]): Promise<number> {
  const result = await database.db.prepare(sql).bind(...values).run();
  return Number(result.meta.last_row_id);
}

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  await database.db.prepare('DELETE FROM desk_pieces').run();
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  await addAccount(database.db, 'other', 'correct-horse-battery');
  gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  other = sessionToken(await site.signIn('other', 'correct-horse-battery'));
  gmId = (await database.db.prepare("SELECT id FROM accounts WHERE username = 'gm'").first<{ id: number }>())!.id;
  otherId = (await database.db.prepare("SELECT id FROM accounts WHERE username = 'other'").first<{ id: number }>())!.id;
  ids.pin = await insert("INSERT INTO pins (account_id, item_key, title, detail, path, note, created_at) VALUES (?1, 'fact:1', 'A pinned fact', '', '/missouri-market-data', '', 1)", gmId);
  ids.contact = await insert("INSERT INTO contacts (owner_id, name, created_at, updated_at) VALUES (?1, 'A contact', 1, 1)", gmId);
  ids.othersContact = await insert("INSERT INTO contacts (owner_id, name, created_at, updated_at) VALUES (?1, 'Not yours', 1, 1)", otherId);
  ids.list = await insert("INSERT INTO lists (owner_id, kind, title, created_at, updated_at) VALUES (?1, 'events', 'A list', 1, 1)", gmId);
  ids.scenario = await insert("INSERT INTO scenarios (owner_id, title, category, situation, factors, notes, created_at, updated_at) VALUES (?1, 'A scenario', '', '', '[]', '', 1, 1)", gmId);
  ids.picture = await insert("INSERT INTO pictures (owner_id, title, width, height, size, data, created_at) VALUES (?1, 'A picture', 1, 1, 1, X'00', 1)", gmId);
  ids.idea = (await database.db.prepare('SELECT MIN(id) AS id FROM idea_cards').first<{ id: number }>())!.id;
  ids.promotion = (await database.db.prepare('SELECT MIN(id) AS id FROM house_promotions WHERE removed_at IS NULL').first<{ id: number }>())!.id;
  const project = (await (await send(gm, 'POST', '/api/projects', { kind: 'project', title: 'Desk test', goal: '', eventDate: '' })).json()) as { id: number };
  ids.project = project.id;
});

afterAll(async () => {
  await database.close();
});

describe('moving and sizing pieces on the desk', () => {
  it('keeps a piece on the desk and within the smallest and largest sizes', () => {
    expect(clampPlace({ x: -40, y: -5, w: 20, h: 20, z: 3 })).toEqual({ x: 0, y: 0, w: DESK.minWidth, h: DESK.minHeight, z: 3 });
    expect(clampPlace({ x: DESK.width, y: DESK.height, w: 9000, h: 9000, z: 1 })).toEqual({ x: DESK.width - DESK.maxWidth, y: DESK.height - DESK.maxHeight, w: DESK.maxWidth, h: DESK.maxHeight, z: 1 });
    expect(clampPlace({ x: 10.4, y: 20.6, w: 300.5, h: 200.2, z: 1 })).toEqual({ x: 10, y: 21, w: 301, h: 200, z: 1 });
  });

  it('moves a piece by the distance dragged and sizes it from its corner', () => {
    const start: DeskPlace = { x: 100, y: 100, w: 300, h: 200, z: 1 };
    expect(dragged(start, 37, -20, 'move')).toEqual({ ...start, x: 137, y: 80 });
    expect(dragged(start, 40, 60, 'size')).toEqual({ ...start, w: 340, h: 260 });
    expect(dragged(start, -500, -500, 'size')).toEqual({ ...start, w: DESK.minWidth, h: DESK.minHeight });
    expect(dragged(start, -500, -500, 'move')).toEqual({ ...start, x: 0, y: 0 });
  });

  it('moves a piece with the arrow keys, farther with Shift, and sizes it with Alt', () => {
    const start: DeskPlace = { x: 100, y: 100, w: 300, h: 200, z: 1 };
    expect(keyed(start, 'ArrowRight', false, false)).toEqual({ ...start, x: 116 });
    expect(keyed(start, 'ArrowUp', true, false)).toEqual({ ...start, y: 36 });
    expect(keyed(start, 'ArrowDown', false, true)).toEqual({ ...start, h: 216 });
    expect(keyed(start, 'Enter', false, false)).toBeNull();
  });

  it('brings a piece to the front, and does nothing when it is already alone at the front', () => {
    const pieces = [at(1, 0, 0, 300, 200, 1), at(2, 50, 50, 300, 200, 4), at(3, 90, 90, 300, 200, 2)];
    expect(raised(pieces, 1)).toEqual({ ...pieces[0], z: 5 });
    expect(raised(pieces, 2)).toBeNull();
    expect(raised([at(1, 0, 0, 300, 200, 2), at(2, 0, 0, 300, 200, 2)], 1)).toEqual({ ...at(1, 0, 0, 300, 200, 2), z: 3 });
    expect(raised(pieces, 99)).toBeNull();
  });

  it('orders pieces top to bottom then left to right for a phone, and swaps places to move one up or down', () => {
    const pieces = [at(1, 400, 0), at(2, 0, 0), at(3, 0, 300)];
    expect(inColumn(pieces).map((piece) => piece.id)).toEqual([2, 1, 3]);
    expect(swapped(pieces, 3, -1).map((piece) => [piece.id, piece.x, piece.y])).toEqual([
      [3, 400, 0],
      [1, 0, 300],
    ]);
    expect(swapped(pieces, 2, -1)).toEqual([]);
    expect(swapped(pieces, 3, 1)).toEqual([]);
  });

  it('lists only the pieces whose place, size or layer changed', () => {
    const before = [at(1, 0, 0), at(2, 50, 50)];
    expect(changedPlaces(before, [at(1, 0, 0), { ...at(2, 50, 50), z: 9 }]).map((piece) => piece.id)).toEqual([2]);
    expect(changedPlaces(before, before)).toEqual([]);
  });

  it('sizes the desk from its pieces alone, never from a measurement of the window, which would make it shake', () => {
    expect(deskExtent([])).toEqual({ width: 40, height: 40 });
    expect(deskExtent([at(1, 1500, 900)])).toEqual({ width: 1840, height: 1140 });
    expect(deskExtent([at(1, 3800, 2900, 200, 100)])).toEqual({ width: DESK.width, height: DESK.height });
    expect(read('web/app/parts/DeskSurface.tsx')).not.toMatch(/ResizeObserver|clientWidth|clientHeight/);
    expect(read('web/app/styles/desk.css')).toMatch(/\.desk-surface \{[^}]*min-width: 100%;\s*min-height: 100%;/);
  });

  it('puts a new piece in the first free spot inside the part of the desk in view, clear of the others', () => {
    expect(freeSpot([], 300, 200, { x: 0, y: 0, w: 1200 })).toEqual({ x: 24, y: 24 });
    expect(freeSpot([at(1, 24, 24)], 300, 200, { x: 0, y: 0, w: 1200 })).toEqual({ x: 360, y: 24 });
    expect(freeSpot([], 300, 200, { x: 600, y: 400, w: 800 })).toEqual({ x: 624, y: 424 });
    const row = [at(1, 0, 0, 1200, 300)];
    expect(freeSpot(row, 300, 200, { x: 0, y: 0, w: 1200 })).toEqual({ x: 24, y: 336 });
    expect(DEFAULT_VIEW).toEqual({ x: 0, y: 0, w: 1200 });
  });
});

describe('the personal desk', () => {
  it('starts clear and is closed to anyone not signed in', async () => {
    expect(await desk()).toEqual([]);
    expect((await site.request('/api/desk')).status).toBe(401);
    expect((await site.request('/api/desk', write('POST', { kind: 'note' }))).status).toBe(401);
  });

  it('takes each kind of thing the person keeps, once each, in a free spot in view', async () => {
    for (const kind of ['pin', 'contact', 'list', 'scenario', 'picture', 'idea', 'promotion', 'project'] as const) {
      expect([kind, (await put({ kind, refKey: String(ids[kind]), title: `The ${kind}`, view: { x: 0, y: 0, w: 1400 } })).status]).toEqual([kind, 201]);
    }
    expect((await put({ kind: 'todos', view: { x: 0, y: 0, w: 1400 } })).status).toBe(201);
    expect((await put({ kind: 'schedule' })).status).toBe(201);
    const pieces = await desk();
    expect(pieces.map((piece) => piece.kind)).toEqual(['pin', 'contact', 'list', 'scenario', 'picture', 'idea', 'promotion', 'project', 'todos', 'schedule']);
    for (const [index, piece] of pieces.entries()) {
      for (const otherPiece of pieces.slice(index + 1)) {
        const apart = piece.x + piece.w <= otherPiece.x || otherPiece.x + otherPiece.w <= piece.x || piece.y + piece.h <= otherPiece.y || otherPiece.y + otherPiece.h <= piece.y;
        expect([piece.kind, otherPiece.kind, apart]).toEqual([piece.kind, otherPiece.kind, true]);
      }
    }
    expect(pieces.map((piece) => piece.z)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('does not put the same thing on twice, but takes any number of notes', async () => {
    const before = await desk();
    const again = await put({ kind: 'contact', refKey: String(ids.contact), title: 'Again' });
    expect(again.status).toBe(200);
    expect(((await again.json()) as Desk).pieces).toEqual(before);
    expect((await put({ kind: 'todos' })).status).toBe(200);
    expect((await put({ kind: 'note', title: 'One' })).status).toBe(201);
    expect((await put({ kind: 'note', title: 'Two', body: 'Text.' })).status).toBe(201);
    expect((await desk()).filter((piece) => piece.kind === 'note').map((piece) => [piece.title, piece.body])).toEqual([
      ['One', ''],
      ['Two', 'Text.'],
    ]);
  });

  it('refuses something that belongs to another person, or that does not exist', async () => {
    expect((await put({ kind: 'contact', refKey: String(ids.othersContact) })).status).toBe(404);
    expect((await put({ kind: 'list', refKey: '999999' })).status).toBe(404);
    expect((await put({ kind: 'contact', refKey: String(ids.contact) }, other)).status).toBe(404);
    expect((await put({ kind: 'project', refKey: String(ids.project) }, other)).status).toBe(404);
  });

  it.each<[string, unknown]>([
    ['a kind that does not exist', { kind: 'chart' }],
    ['no kind', {}],
    ['a contact with no number', { kind: 'contact' }],
    ['a note that names a thing', { kind: 'note', refKey: '4' }],
    ['a number that is not a number', { kind: 'pin', refKey: 'pin:4' }],
    ['a title that is too long', { kind: 'note', title: 'x'.repeat(LIMITS.panelTitle + 1) }],
    ['a view that is not a place', { kind: 'note', view: 'top' }],
    ['a view off the desk', { kind: 'note', view: { x: -1, y: 0, w: 100 } }],
  ])('refuses %s', async (_label, body) => {
    expect((await put(body)).status).toBe(400);
  });

  it('saves a new arrangement for several pieces in one request', async () => {
    const [first, second] = await desk();
    const response = await send(gm, 'POST', '/api/desk/arrange', { pieces: [{ id: first!.id, x: 900, y: 40, w: 400, h: 300, z: 40 }, { id: second!.id, x: 0, y: 0, w: 160, h: 100, z: 41 }] });
    expect(response.status).toBe(200);
    const pieces = ((await response.json()) as Desk).pieces;
    expect(box(pieces.find((piece) => piece.id === first!.id)!)).toEqual([900, 40, 400, 300]);
    expect(pieces.at(-1)!.id).toBe(second!.id);
  });

  it.each<[string, (id: number) => unknown]>([
    ['no pieces', () => ({ pieces: [] })],
    ['a piece over the right edge', (id) => ({ pieces: [{ id, x: DESK.width - 100, y: 0, w: 300, h: 200, z: 1 }] })],
    ['a piece smaller than the smallest size', (id) => ({ pieces: [{ id, x: 0, y: 0, w: 20, h: 200, z: 1 }] })],
    ['a place that is not a whole number', (id) => ({ pieces: [{ id, x: 1.5, y: 0, w: 300, h: 200, z: 1 }] })],
    ['the same piece twice', (id) => ({ pieces: [{ id, x: 0, y: 0, w: 300, h: 200, z: 1 }, { id, x: 10, y: 0, w: 300, h: 200, z: 1 }] })],
    ['something that is not a list', () => ({ pieces: 'all' })],
  ])('refuses an arrangement with %s and changes nothing', async (_label, body) => {
    const before = await desk();
    expect((await send(gm, 'POST', '/api/desk/arrange', body(before[0]!.id))).status).toBe(400);
    expect(await desk()).toEqual(before);
  });

  it('keeps another person away from these pieces', async () => {
    const [first] = await desk();
    expect((await send(other, 'POST', '/api/desk/arrange', { pieces: [{ id: first!.id, x: 0, y: 0, w: 300, h: 200, z: 1 }] })).status).toBe(404);
    expect((await send(other, 'PATCH', `/api/desk/${first!.id}`, { title: 'x' })).status).toBe(404);
    expect((await send(other, 'DELETE', `/api/desk/${first!.id}`)).status).toBe(404);
    expect(await desk(other)).toEqual([]);
  });

  it('changes the name and text of a note, and nothing else of any piece', async () => {
    const pieces = await desk();
    const note = pieces.find((piece) => piece.kind === 'note')!;
    expect((await send(gm, 'PATCH', `/api/desk/${note.id}`, { body: 'Changed.' })).status).toBe(200);
    expect((await send(gm, 'PATCH', `/api/desk/${note.id}`, { title: 'Renamed' })).status).toBe(200);
    expect((await desk()).find((piece) => piece.id === note.id)).toMatchObject({ title: 'Renamed', body: 'Changed.' });
    const contact = pieces.find((piece) => piece.kind === 'contact')!;
    expect((await send(gm, 'PATCH', `/api/desk/${contact.id}`, { title: 'x' })).status).toBe(400);
    expect((await send(gm, 'PATCH', `/api/desk/${note.id}`, {})).status).toBe(400);
    expect((await send(gm, 'PATCH', `/api/desk/${note.id}`, { x: 4 })).status).toBe(400);
  });

  it('takes a piece off the desk and leaves what it showed where it is kept', async () => {
    const list = (await desk()).find((piece) => piece.kind === 'list')!;
    expect((await send(gm, 'DELETE', `/api/desk/${list.id}`)).status).toBe(200);
    expect((await desk()).some((piece) => piece.id === list.id)).toBe(false);
    expect(await database.db.prepare('SELECT id FROM lists WHERE id = ?1').bind(ids.list).first()).not.toBeNull();
  });

  it('takes a piece off by itself when what it shows is removed, or the person leaves the project', async () => {
    expect((await send(gm, 'DELETE', `/api/contacts/${ids.contact}`)).status).toBe(200);
    await database.db.prepare('DELETE FROM pins WHERE id = ?1').bind(ids.pin).run();
    await database.db.prepare('DELETE FROM pictures WHERE id = ?1').bind(ids.picture).run();
    await database.db.prepare('DELETE FROM scenarios WHERE id = ?1').bind(ids.scenario).run();
    await database.db.prepare('UPDATE house_promotions SET removed_at = 5 WHERE id = ?1').bind(ids.promotion).run();
    await database.db.prepare('DELETE FROM project_members WHERE project_id = ?1 AND account_id = ?2').bind(ids.project, gmId).run();
    expect((await desk()).map((piece) => piece.kind).sort()).toEqual(['idea', 'note', 'note', 'schedule', 'todos']);
    await database.db.prepare('UPDATE house_promotions SET removed_at = NULL WHERE id = ?1').bind(ids.promotion).run();
  });

  it('stops at the limit on pieces', async () => {
    const count = (await desk()).length;
    const rows = Array.from({ length: LIMITS.deskPieces - count }, () => `(${gmId}, 'note', '', '', '', 0, 0, 160, 100, 0, 1)`);
    await database.db.prepare(`INSERT INTO desk_pieces (owner_id, kind, ref_key, title, body, x, y, w, h, z, created_at) VALUES ${rows.slice(0, 80).join(', ')}`).run();
    await database.db.prepare(`INSERT INTO desk_pieces (owner_id, kind, ref_key, title, body, x, y, w, h, z, created_at) VALUES ${rows.slice(80).join(', ')}`).run();
    expect((await put({ kind: 'note' })).status).toBe(409);
    await database.db.prepare("DELETE FROM desk_pieces WHERE owner_id = ?1 AND kind = 'note' AND title = ''").bind(gmId).run();
  });
});

describe('the desk page', () => {
  const page = read('web/app/pages/DeskPage.tsx');
  const surface = read('web/app/parts/DeskSurface.tsx');
  const css = read('web/app/styles/desk.css');

  it('is the workspace, and lays a project out on the desk at the project desk address', () => {
    expect(read('web/app/main.tsx')).toContain("if (route.kind === 'workspace') return <DeskPage name={name} />;");
    expect(read('web/app/main.tsx')).toContain("if (route.kind === 'board') return <DeskPage key={route.id} name={name} projectId={route.id} />;");
    expect(page).toContain("navigate(value === 'mine' ? '/workspace' : projectId === null ? `/workspace/projects/${value}` : `/workspace/projects/${value}/board`);");
  });

  it('keeps every tool at the edges, each opening a drawer that folds back', () => {
    for (const tool of ['search', 'pins', 'ideas', 'space', 'mine', 'contacts', 'promotions', 'scenarios', 'projects', 'lists', 'todos', 'calendar', 'journal', 'alerts', 'send']) {
      expect(page, tool).toContain(`id: '${tool}'`);
    }
    expect(page).toContain("if (event.key === 'Escape') close();");
    expect(page).toContain('aria-expanded={open === tool.id}');
  });

  it('opens the drawer that holds a section when a search result or an address points at it', () => {
    expect(page).toContain("sections: ['workspace-reminders', 'workspace-schedule']");
    expect(read('web/app/parts/WorkspaceSearch.tsx')).toContain('showWorkspaceSection(id);');
    expect(page).toContain("if (location.hash !== '') openSection(location.hash);");
  });

  it('shows the arrows logo faintly under everything on the desk, and the neon sign at the top', () => {
    expect(page).toMatch(/<span class="desk-ghost" aria-hidden="true" \/>\s*\{children\}/);
    expect(css).toMatch(/\.desk-ghost \{[^}]*opacity: 0\.\d+;\s*pointer-events: none;\s*mask: url\('\.\.\/\.\.\/shared\/art\/hp-stl-arrows\.webp'\) center \/ contain no-repeat;/);
    expect(/\.desk-piece \{([^}]*)\}/.exec(css)![1]).toContain('background: var(--surface);');
    expect(/\.desk-mat \{([^}]*)\}/.exec(css)![1]).not.toContain('background');
    expect(page).toMatch(/<a class="neon" href="\/" target=\{MAIN_WINDOW\} aria-label="Hi-Pointe Cannabis, Home"/);
    expect(page).not.toContain('hi-pointe-logo');
  });

  it('never scrolls the desk itself when something inside a drawer is brought into view', () => {
    expect(css).toMatch(/\.desk \{[^}]*height: 100dvh;\s*overflow: clip;/);
  });

  it('moves a piece by its top edge and sizes it by its corner, saving only when the pointer is let go', () => {
    expect(surface).toContain("onPointerDown={(event) => begin(event, item.id, 'move')} onPointerMove={during} onPointerUp={finish} onPointerCancel={finish}");
    expect(surface).toContain("onPointerDown={(event) => begin(event, item.id, 'size')}");
    expect(surface).toContain('const ok = await onArrange(moved);');
  });

  it('keeps the pieces in one order in the page when a piece comes to the front, so a note being typed in keeps the cursor', () => {
    expect(surface).toContain(': [...items].sort((a, b) => a.id - b.id);');
  });

  it('moves and sizes a piece from the keyboard', () => {
    expect(surface).toContain('onKeyDown={(event) => key(event, item.id)}');
    expect(surface).toContain('Arrow keys move it, Shift moves it farther, Alt with the arrow keys sizes it');
  });

  it('shows one column with up and down buttons on a phone, and the tools as a grid that opens each on its own screen', () => {
    expect(surface).toContain('const phone = usePhone();');
    expect(surface).toContain('onClick={() => step(item.id, -1)}');
    const page = readFileSync(join(ROOT, 'web/app/pages/DeskPage.tsx'), 'utf8');
    expect(page).toMatch(/\{tools\.map\(\(tool\) => \(\s*<button key=\{tool\.id\} class="front-app" type="button" onClick=\{\(\) => \(tool\.id === 'plans' \|\| tool\.id === 'space' \? toggle\(tool\.id\) : show\(tool\.id\)\)\}>/);
    expect(page).toMatch(/\{all\.filter\(\(tool\) => !\['plans', 'space', 'mine'\]\.includes\(tool\.id\)\)\.map\(\(tool\) => \(\s*<Screen key=\{tool\.id\} id=\{tool\.id\} title=\{TOOL_TITLES\[tool\.id\]\}>/);
  });

  it('loads its stylesheet and replaces the old board and long page', () => {
    expect(read('web/app/styles/index.css')).toContain("@import './desk.css';");
    expect(() => read('web/app/pages/Workspace.tsx')).toThrow();
    expect(() => read('web/app/pages/BoardPage.tsx')).toThrow();
  });
});
