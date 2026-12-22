import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { LIMITS, type AccountName, type Project, type SearchResult } from '../src/shared/api';
import { excerpt, likePattern } from '../src/worker/search';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

describe('search on the server', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let gm: string;
  let owner: string;
  let accounts: AccountName[];
  let project: Project;
  const idOf = (name: string): number => accounts.find((account) => account.name === name)!.id;
  const send = (token: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> => site.signedIn(token, path, write(method, body));
  const search = async (token: string, q: string): Promise<SearchResult> => (await site.signedIn(token, `/api/search?q=${encodeURIComponent(q)}`)).json();

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
    for (const name of ['gm', 'owner']) await addAccount(database.db, name, 'correct-horse-battery');
    gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    owner = sessionToken(await site.signIn('owner', 'correct-horse-battery'));
    accounts = await (await site.signedIn(gm, '/api/accounts')).json();
    project = (await (await send(gm, 'POST', '/api/projects', { kind: 'event', title: 'Patio party', goal: 'A spring lantern night', eventDate: '2027-04-17' })).json()) as Project;
    const at = (path: string): string => `/api/projects/${project.id}${path}`;
    await send(gm, 'POST', at('/tasks'), { text: 'Hang the lanterns', ownerName: 'Sam' });
    await send(gm, 'POST', at('/ideas'), { text: 'Paper lantern giveaway' });
    await send(gm, 'POST', at('/sections'), { heading: 'Setup', body: `${'Long setup text. '.repeat(20)}The lanterns go on the fence line. ${'More text after. '.repeat(20)}` });
    await send(gm, 'POST', at('/milestones'), { title: 'Lanterns delivered', onDate: '2027-04-01' });
    await send(gm, 'POST', at('/shopping'), { name: 'String lanterns', priceCents: 2500 });
    await send(gm, 'POST', at('/costs'), { name: 'Lantern rental', amountCents: 9000 });
    await send(gm, 'POST', at('/partners'), { name: 'Lantern Lady LLC', role: 'Supplier' });
    await send(gm, 'POST', '/api/pins', { itemKey: 'link:abc', title: 'Lantern supplier, example.com', detail: 'example.com', path: 'https://example.com/lanterns' });
    await send(gm, 'POST', '/api/todos', { text: 'Call about lanterns' });
    await send(gm, 'POST', '/api/calendar', { kind: 'reminder', title: 'Lantern order', onDate: '2027-03-01', atTime: null, note: '' });
    await send(gm, 'POST', '/api/calendar', { kind: 'event', title: 'Walk-through', onDate: '2027-04-10', atTime: null, note: 'bring the lantern samples' });
    await send(gm, 'POST', '/api/journal', { entryDate: '2026-12-21', text: 'Thought about lanterns for the patio today.' });
    await send(gm, 'POST', '/api/contacts', { name: 'Rosa Diaz', organization: 'Lantern Works', kinds: ['Vendor'] });
    await send(owner, 'POST', '/api/todos', { text: 'Owner lantern secret' });
    await send(owner, 'POST', '/api/lists', { kind: 'events', title: 'Owner events' });
    const lists: Array<{ id: number }> = await (await site.signedIn(owner, '/api/lists')).json();
    await send(owner, 'POST', `/api/lists/${lists[0]!.id}/items`, { name: 'Owner lantern walk', about: '', contact: '', place: '', held: '', attendance: '', audience: '', link: '', note: '' });
  });

  afterAll(async () => {
    await database.close();
  });

  it('finds a word in every part of the workspace a person can see, and says where each hit is', async () => {
    const found = await search(gm, 'lantern');
    const by = (kind: string): string[] => found.hits.filter((hit) => hit.kind === kind).map((hit) => `${hit.title} | ${hit.where} | ${hit.open}`);
    const open = `/workspace/projects/${project.id}`;
    expect(by('project').sort()).toEqual(
      [
        `Patio party | Event | ${open}`,
        `Hang the lanterns | Task in Patio party | ${open}`,
        `Paper lantern giveaway | Idea in Patio party | ${open}`,
        `Setup | Section in Patio party | ${open}`,
        `Lanterns delivered | Milestone in Patio party | ${open}`,
        `String lanterns | Shopping in Patio party | ${open}`,
        `Lantern rental | Cost in Patio party | ${open}`,
        `Lantern Lady LLC | Partner in Patio party | ${open}`,
      ].sort(),
    );
    expect(by('pin')).toEqual(['Lantern supplier, example.com |  | https://example.com/lanterns']);
    expect(by('todo')).toEqual(['Call about lanterns |  | #workspace-todos']);
    expect(by('reminder')).toEqual(['Lantern order | 2027-03-01 | #workspace-reminders']);
    expect(by('event')).toEqual(['Walk-through | 2027-04-10 | #workspace-schedule']);
    expect(by('journal')).toEqual(['Thought about lanterns for the patio today. | 2026-12-21 | #workspace-journal']);
    expect(by('contact')).toEqual(['Rosa Diaz |  | #workspace-contacts']);
    expect(found.hits.find((hit) => hit.kind === 'event')!.detail).toBe('bring the lantern samples');
    expect(found.hits.find((hit) => hit.kind === 'contact')!.detail).toBe('Lantern Works');
    expect(found.hits.some((hit) => hit.title.includes('secret'))).toBe(false);
    expect(by('list')).toEqual([]);
    expect(found.capped).toEqual([]);
  });

  it('shows the words around a match deep inside long text', async () => {
    const setup = (await search(gm, 'fence line')).hits.find((hit) => hit.title === 'Setup')!;
    expect(setup.detail).toContain('The lanterns go on the fence line.');
    expect(setup.detail.startsWith('…')).toBe(true);
    expect(setup.detail.endsWith('…')).toBe(true);
    expect(setup.detail.length).toBeLessThanOrEqual(LIMITS.searchDetail + 2);
  });

  it('matches without regard to capital letters, and treats % and _ as plain characters', async () => {
    expect((await search(gm, 'LANTERN')).hits.length).toBe((await search(gm, 'lantern')).hits.length);
    expect((await search(gm, '%%')).hits).toEqual([]);
    expect((await search(gm, 'a_b')).hits).toEqual([]);
    await send(gm, 'POST', '/api/todos', { text: 'Raise prices 10%_off' });
    expect((await search(gm, '10%_')).hits.map((hit) => hit.title)).toEqual(['Raise prices 10%_off']);
    expect([likePattern('a%b_c\\d'), likePattern('x')]).toEqual(['%a\\%b\\_c\\\\d%', '%x%']);
  });

  it('shows a project to the people on it, and only them', async () => {
    expect((await search(owner, 'lantern')).hits.map((hit) => hit.title)).toEqual(['Owner lantern walk', 'Owner lantern secret']);
    await send(gm, 'POST', `/api/projects/${project.id}/members`, { accountId: idOf('Name of owner') });
    expect((await search(owner, 'lantern')).hits.filter((hit) => hit.kind === 'project')).toHaveLength(8);
  });

  it('marks what is done, and lists it after what is not', async () => {
    const tasks = (await (await site.signedIn(gm, `/api/projects/${project.id}`)).json() as Project).tasks;
    await send(gm, 'PATCH', `/api/projects/${project.id}/tasks/${tasks[0]!.id}`, { status: 'done' });
    const hits = (await search(gm, 'lantern')).hits.filter((hit) => hit.kind === 'project');
    expect(hits.find((hit) => hit.title === 'Hang the lanterns')!.done).toBe(true);
    expect(hits.at(-1)!.title).toBe('Hang the lanterns');
  });

  it('refuses a search that is too short or too long, and says when a kind has more hits than shown', async () => {
    for (const q of ['', ' ', 'a', ' a ', 'x'.repeat(LIMITS.searchText + 1)]) expect((await site.signedIn(gm, `/api/search?q=${encodeURIComponent(q)}`)).status, q.slice(0, 5)).toBe(400);
    expect((await site.signedIn(gm, '/api/search')).status).toBe(400);
    const rows = Array.from({ length: LIMITS.searchHitsPerKind + 1 }, (_, index) => `(${idOf('Name of gm')}, 'Zebra task ${index}', 1)`);
    await database.db.prepare(`INSERT INTO todos (account_id, text, created_at) VALUES ${rows.join(', ')}`).run();
    const found = await search(gm, 'zebra');
    expect(found.hits).toHaveLength(LIMITS.searchHitsPerKind);
    expect(found.capped).toEqual(['todo']);
    expect(found.query).toBe('zebra');
    expect((await search(gm, '  zebra   task  ')).query).toBe('zebra task');
  });
});

describe('excerpts', () => {
  it('uses the first field with the match that is not the title, or the first other field', () => {
    const fields = ['Title here', 'first other', 'has the Word in it'].join('\u001f');
    expect(excerpt(fields, 'word', 'Title here')).toBe('has the Word in it');
    expect(excerpt(fields, 'title', 'Title here')).toBe('first other');
    expect(excerpt('Only title', 'only', 'Only title')).toBe('');
    expect(excerpt(`a\u001f  spaced \n out  `, 'out', 'a')).toBe('spaced out');
    const long = `${'x'.repeat(300)} target ${'y'.repeat(300)}`;
    const cut = excerpt(long, 'target', '');
    expect(cut).toMatch(/^….*target.*…$/);
    expect(excerpt(`target ${'y'.repeat(300)}`, 'target', '')).toMatch(/^target y+…$/);
    expect(excerpt(`${'y'.repeat(300)} target`, 'target', '')).toMatch(/^…y+ target$/);
  });
});

describe('where search shows', () => {
  it('is the first tool at the edge of the desk, and each section it can point to has its name', () => {
    const page = readFileSync(join(ROOT, 'web/app/pages/DeskPage.tsx'), 'utf8');
    expect(page).toContain("{ id: 'search', label: 'Search', hint: 'Searches everything in the workspace', sections: ['workspace-search'] },");
    const all = ['../parts/WorkspaceDrawers.tsx', '../parts/ProjectList.tsx', '../parts/WorkLists.tsx', '../parts/Contacts.tsx', '../parts/IdeaRolodex.tsx', '../parts/Pictures.tsx'].map((file) => readFileSync(join(ROOT, 'web/app/pages', file), 'utf8')).join('');
    for (const id of ['workspace-pins', 'workspace-lists', 'workspace-contacts', 'workspace-ideas', 'workspace-pictures', 'workspace-todos', 'workspace-reminders', 'workspace-schedule', 'workspace-journal', 'workspace-projects']) expect(all, id).toContain(`id="${id}"`);
  });
});
