import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { AI_SUGGESTION_KINDS, LIMITS, type AiChat, type AiChatSummary, type AiChats, type Contact, type Desk, type IdeaDeck, type Project, type ProjectSummary, type WorkList, type Workspace } from '../src/shared/api';
import { clockTime, longDate } from '../src/shared/dates';
import { asTables, DATA_BUDGET, DATASETS, readDataPack } from '../src/worker/ai-context';
import { newSecret } from '../src/worker/ai-keys';
import { splitAnswer } from '../src/worker/ai-suggestions';
import { projectContents, projectsWithin, readJournal } from '../src/worker/ai-workspace';
import type { Session } from '../src/worker/sessions';
import { CHANGED_BY } from '../web/app/ai-store';
import { onThisDesk } from '../web/app/desk-ai-store';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

let database: LocalDatabase;
let site: TestSite;
let gm: string;
let other: string;
let projectId: number;
let asked: string[];
let sentTurns: Array<Array<{ role: string; content: string }>>;

const send = (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, token = gm): Promise<Response> => site.signedIn(token, path, write(method, body));
const get = async <T>(path: string, token = gm): Promise<T> => (await site.signedIn(token, path)).json() as Promise<T>;
const project = (id = projectId): Promise<Project> => get(`/api/projects/${id}`);

function answers(choice: string, ...texts: string[]): void {
  const replies = [choice, ...texts];
  asked = [];
  sentTurns = [];
  site.env.FETCH = async (_url, init) => {
    const body = JSON.parse(init.body as string) as { instructions: string; input: Array<{ role: string; content: string }> };
    asked.push(body.instructions);
    sentTurns.push(body.input);
    return new Response(JSON.stringify({ output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: replies.shift() ?? 'none', annotations: [] }] }] }), { headers: { 'Content-Type': 'application/json' } });
  };
}

const withBlock = (list: unknown, words = 'Here is a plan.'): string => `${words}\n\n<suggestions>\n${JSON.stringify(list)}\n</suggestions>`;

async function ask(body: Record<string, unknown>, path = '/api/ai/chats', token = gm): Promise<AiChat> {
  const response = await send('POST', path, body, token);
  expect([200, 201]).toContain(response.status);
  return (await response.json()) as AiChat;
}

async function suggested(list: unknown, body: Record<string, unknown> = { text: 'Help', desk: 'mine' }): Promise<AiChat> {
  answers('none', withBlock(list));
  return ask(body);
}

const decide = (chat: AiChat, index: number, add = true, token = gm, more: Record<string, unknown> = {}): Promise<Response> =>
  send('POST', `/api/ai/messages/${chat.messages.at(-1)!.id}/suggestions`, { index, add, ...more }, token);

async function addAll(chat: AiChat): Promise<AiChat> {
  let latest = chat;
  for (let index = 0; index < chat.messages.at(-1)!.suggestions.length; index += 1) {
    const response = await decide(chat, index);
    expect([chat.messages.at(-1)!.suggestions[index]!.kind, response.status]).toEqual([chat.messages.at(-1)!.suggestions[index]!.kind, 200]);
    latest = (await response.json()) as AiChat;
  }
  return latest;
}

beforeAll(async () => {
  database = await openLocalDatabase();
});

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  for (const table of ['ai_chats', 'ai_settings', 'desk_pieces', 'projects']) await database.db.prepare(`DELETE FROM ${table}`).run();
  await clearTables(database.db);
  await database.db.prepare('DELETE FROM idea_cards WHERE added_by IS NOT NULL').run();
  site = createSite(database.db);
  site.env.AI_KEY_SECRET = newSecret();
  for (const name of ['gm', 'other']) await addAccount(database.db, name, PASSWORD);
  gm = sessionToken(await site.signIn('gm', PASSWORD));
  other = sessionToken(await site.signIn('other', PASSWORD));
  for (const token of [gm, other]) {
    await send('POST', '/api/ai/key', { provider: 'openai', key: 'sk-test-0123456789' }, token);
    await send('PATCH', '/api/ai', { model: 'model-1', enabled: true }, token);
  }
  projectId = ((await (await send('POST', '/api/projects', { kind: 'project', title: 'Patio opening', goal: 'Open the patio', eventDate: '' })).json()) as Project).id;
});

describe('what the AI can read', () => {
  const session = { accountId: 1, displayName: 'GM' } as unknown as Session;

  it('fits every single part of the site inside the limit for one answer', async () => {
    for (const dataset of DATASETS) {
      const pack = await readDataPack({ db: database.db, session, now: site.now, words: ['flower'] }, [dataset]);
      expect([dataset.name, pack.left]).toEqual([dataset.name, []]);
      expect(pack.text.length, dataset.name).toBeLessThan(DATA_BUDGET * 0.6);
      if (dataset.name === 'demographics') expect(pack.text).toContain('{"columns":["zip"');
    }
  });

  it('keeps every price of every store, with shelf and promotional prices apart', async () => {
    const points = JSON.parse(await DATASETS.find((dataset) => dataset.name === 'price-points')!.read({ db: database.db, session, now: 0, words: [] })) as { stores: Record<string, Record<string, Record<string, { shelf?: number[][]; promotional?: number[][] }>>> };
    const groups = Object.values(points.stores).flatMap((store) => Object.values(store).flatMap((category) => Object.values(category)));
    const { results } = await database.db.prepare('SELECT is_promotional AS promo, COUNT(*) AS points, SUM(product_count) AS products FROM price_points GROUP BY is_promotional ORDER BY is_promotional').all<{ points: number; products: number }>();
    const counted = (['shelf', 'promotional'] as const).map((kind) => groups.flatMap((group) => group[kind] ?? [])).map((rows) => ({ points: rows.length, products: rows.reduce((total, row) => total + row[3]!, 0) }));
    expect(counted).toEqual(results.map(({ points: total, products }) => ({ points: total, products })));
  });

  it('writes long lists as columns and rows without losing or moving a value', () => {
    const list = Array.from({ length: 900 }, (_unused, index) => ({ store: `Store ${index}`, price: index / 2, hours: index % 2 === 0 ? null : [index] }));
    const table = JSON.parse(asTables(JSON.stringify({ list, few: [{ a: 1, b: 2 }] }))) as { list: { columns: string[]; rows: unknown[][] }; few: unknown };
    expect(table.list.columns).toEqual(['store', 'price', 'hours']);
    expect(table.list.rows.map((row) => Object.fromEntries(row.map((value, at) => [table.list.columns[at]!, value])))).toEqual(list);
    expect(table.few).toEqual([{ a: 1, b: 2 }]);
    const uneven = [...list, { store: 'Last', price: 1 }];
    expect(JSON.parse(asTables(JSON.stringify(uneven)))).toEqual(uneven);
    expect(asTables('[{"a":1,"b":2}]')).toBe('[{"a":1,"b":2}]');
  });

  it('reads the inside of every project the person is on, and of no other', async () => {
    const path = `/api/projects/${projectId}`;
    await send('POST', `${path}/tasks`, { text: 'Order heaters', ownerName: 'Jordan', dueOn: '2027-03-01' });
    await send('POST', `${path}/ideas`, { text: 'Live music' });
    await send('POST', `${path}/sections`, { heading: 'Plan', body: 'Open in spring.' });
    await send('POST', `${path}/costs`, { name: 'Heaters', amountCents: 45050 });
    await send('POST', `${path}/milestones`, { title: 'Opening day', onDate: '2027-04-10' });
    await send('POST', `${path}/partners`, { name: 'A neighbor' });
    await send('POST', `${path}/materials`, { itemKey: 'fact:1', title: 'A fact', detail: 'Detail', path: '/facts', note: 'Use this' });
    await send('POST', `${path}/panels`, { kind: 'note', title: 'On the desk', body: 'Ask about permits.' });
    await send('POST', '/api/projects', { kind: 'project', title: 'Not yours', goal: '', eventDate: '' }, other);
    const id = (await database.db.prepare("SELECT id FROM accounts WHERE username = 'gm'").first<{ id: number }>())!.id;
    const all = await projectContents(database.db, id, null);
    expect(all.map((entry) => entry.title)).toEqual(['Patio opening']);
    expect(all[0]).toMatchObject({
      goal: 'Open the patio',
      people: ['Name of gm'],
      tasks: [{ text: 'Order heaters', owner: 'Jordan', due: '2027-03-01', status: 'not_started' }],
      ideas: [{ text: 'Live music', status: 'open' }],
      sections: [{ heading: 'Plan', body: 'Open in spring.' }],
      costs: [{ name: 'Heaters', dollars: 450.5, paid: 0 }],
      milestones: [{ title: 'Opening day', date: '2027-04-10', done: 0 }],
      partners: [{ name: 'A neighbor' }],
      savedItems: [{ title: 'A fact', detail: 'Detail', note: 'Use this' }],
      onTheDesk: [{ kind: 'note', title: 'On the desk', text: 'Ask about permits.' }],
    });
    expect(projectsWithin([{ id: 1, title: 'Small' }, { id: 2, title: 'Large', body: 'x'.repeat(500) }], 200)).toEqual({ projects: [{ id: 1, title: 'Small' }], projectsNotShownHere: ['Large'] });
  });

  it('reads the whole journal, newest first, and counts what did not fit', async () => {
    const id = (await database.db.prepare("SELECT id FROM accounts WHERE username = 'gm'").first<{ id: number }>())!.id;
    for (const day of ['2027-01-01', '2027-01-03', '2027-01-02']) await send('POST', '/api/journal', { entryDate: day, text: `Entry for ${day}` });
    expect((await readJournal(database.db, id, 1000)).entries.map((entry) => entry.date)).toEqual(['2027-01-03', '2027-01-02', '2027-01-01']);
    expect(await readJournal(database.db, id, 45)).toMatchObject({ entries: [{ date: '2027-01-03' }, { date: '2027-01-02' }], olderEntriesNotShownHere: 1 });
  });
});

describe('asking from the desk', () => {
  it('always sends the whole project on the desk, first, and keeps the chat with that project', async () => {
    await send('POST', `/api/projects/${projectId}/tasks`, { text: 'Order heaters' });
    answers('stores', 'Start with permits.', 'none', 'Then heaters.');
    const chat = await ask({ text: 'What is missing?', desk: 'project', projectId });
    expect([chat.desk, chat.projectId]).toEqual(['project', projectId]);
    expect(asked[0]).toContain(`The person has the project "Patio opening" (project ${projectId}) laid out on their desk.`);
    expect(asked[1]).toMatch(/Site data:\n<dataset name="on-the-desk" label="Project: Patio opening">[\s\S]*Order heaters[\s\S]*<dataset name="stores"/);
    expect(chat.messages.at(-1)!.dataUsed).toEqual(['Project: Patio opening', 'Stores']);
    await send('POST', `/api/projects/${projectId}/tasks`, { text: 'Added since' });
    await ask({ text: 'And next?' }, `/api/ai/chats/${chat.id}`);
    expect(asked[3]).toContain('Added since');
  });

  it('sends what is laid out on the person’s own desk, with the parts of the workspace those pieces come from', async () => {
    await send('POST', '/api/desk', { kind: 'note', title: 'Friday', body: 'Call the band.' });
    await send('POST', '/api/desk', { kind: 'idea', refKey: '1', title: 'An idea' });
    answers('none', 'You have one call to make.');
    const chat = await ask({ text: 'What is open?', desk: 'mine' });
    expect(chat.messages.at(-1)!.dataUsed).toEqual(['Your desk', 'Idea cards', 'Your workspace']);
    expect(asked[1]).toContain('Call the band.');
  });

  it('refuses a project the person is not on, and stops when they leave it', async () => {
    answers('none', 'No');
    expect((await send('POST', '/api/ai/chats', { text: 'Tell me', desk: 'project', projectId }, other)).status).toBe(409);
    expect(asked).toEqual([]);
    answers('none', 'Yes');
    const chat = await ask({ text: 'Tell me', desk: 'project', projectId });
    await database.db.prepare('DELETE FROM project_members WHERE project_id = ?1').bind(projectId).run();
    answers('none', 'No');
    const response = await send('POST', `/api/ai/chats/${chat.id}`, { text: 'More' });
    expect([response.status, ((await response.json()) as { error: string }).error, asked.length]).toEqual([409, 'project_gone', 0]);
  });

  it.each<[string, Record<string, unknown>]>([
    ['a desk that does not exist', { text: 'Hi', desk: 'yours' }],
    ['a project desk with no project', { text: 'Hi', desk: 'project' }],
    ['a project number with no desk', { text: 'Hi', projectId: 1 }],
    ['a project on the personal desk', { text: 'Hi', desk: 'mine', projectId: 1 }],
  ])('refuses %s', async (_label, body) => {
    expect((await send('POST', '/api/ai/chats', body)).status).toBe(400);
  });

  it('lists the chats that belong to the desk in front of the person', () => {
    const chats = [
      { id: 1, desk: '', projectId: null },
      { id: 2, desk: 'mine', projectId: null },
      { id: 3, desk: 'project', projectId: 7 },
      { id: 4, desk: 'project', projectId: 8 },
    ] as AiChatSummary[];
    expect(onThisDesk(chats, { desk: 'mine' }).map((chat) => chat.id)).toEqual([2]);
    expect(onThisDesk(chats, { desk: 'project', projectId: 7 }).map((chat) => chat.id)).toEqual([3]);
  });
});

describe('reading suggestions out of an answer', () => {
  it('takes the block out of the words, however the model wraps it', () => {
    expect(splitAnswer('Just words.')).toEqual({ text: 'Just words.', raw: [], found: false });
    expect(splitAnswer('Words.\n<suggestions>[{"kind":"idea"}]</suggestions>')).toEqual({ text: 'Words.', raw: [{ kind: 'idea' }], found: true });
    expect(splitAnswer('Words.\n```json\n<suggestions>\n```json\n[{"kind":"idea"}]\n```\n</suggestions>\n```')).toEqual({ text: 'Words.', raw: [{ kind: 'idea' }], found: true });
    expect(splitAnswer('Words.\n<suggestions>[{"kind":"ide')).toEqual({ text: 'Words.', raw: null, found: true });
  });

  it('says how many came back incomplete, and shows none of those', async () => {
    const chat = await suggested([{ kind: 'todo' }, { kind: 'dance', text: 'x' }, { kind: 'task', text: 'No project' }, { kind: 'reminder', title: 'Bad date', date: 'Friday' }, { kind: 'todo', text: 'Good one' }]);
    const last = chat.messages.at(-1)!;
    expect([last.text, last.suggestionsUnread, last.suggestions.map((entry) => entry.title)]).toEqual(['Here is a plan.', 4, ['Good one']]);
    answers('none', '<suggestions>[{"kind":');
    const cut = (await ask({ text: 'Again' })).messages.at(-1)!;
    expect([cut.text, cut.suggestionsUnread, cut.suggestions]).toEqual(['Here is what I suggest.', 1, []]);
  });

  it('never takes a project, task, list or piece that is not the person’s', async () => {
    const theirs = ((await (await send('POST', '/api/projects', { kind: 'project', title: 'Theirs', goal: '', eventDate: '' }, other)).json()) as Project).id;
    const task = ((await (await send('POST', `/api/projects/${theirs}/tasks`, { text: 'Their task' }, other)).json()) as Project).tasks[0]!.id;
    await send('POST', '/api/contacts', { name: 'Their contact' }, other);
    await send('POST', '/api/lists', { kind: 'events', title: 'Their list' }, other);
    const contact = (await get<Contact[]>('/api/contacts', other))[0]!.id;
    const list = (await get<WorkList[]>('/api/lists', other))[0]!.id;
    const chat = await suggested([
      { kind: 'task', project: theirs, text: 'Sneak in' },
      { kind: 'task_change', project: projectId, id: task, status: 'done' },
      { kind: 'place', piece: 'contact', id: contact },
      { kind: 'place', piece: 'project', id: theirs },
      { kind: 'list_entry', list, name: 'Sneak in' },
    ]);
    expect([chat.messages.at(-1)!.suggestions, chat.messages.at(-1)!.suggestionsUnread]).toEqual([[], 5]);
  });

  it('keeps at most twenty', async () => {
    const chat = await suggested(Array.from({ length: 30 }, (_unused, index) => ({ kind: 'todo', text: `Number ${index}` })));
    expect(chat.messages.at(-1)!.suggestions).toHaveLength(LIMITS.aiSuggestions);
  });
});

describe('adding a suggestion', () => {
  it('puts nothing in until the person adds it, then puts it in once', async () => {
    const chat = await suggested([{ kind: 'todo', text: 'Call the city' }]);
    expect((await get<Workspace>('/api/workspace')).todos).toEqual([]);
    expect(JSON.stringify(chat)).not.toContain('"body"');
    const both = await Promise.all([decide(chat, 0), decide(chat, 0)]);
    expect(both.map((response) => response.status).sort()).toEqual([200, 409]);
    expect((await get<Workspace>('/api/workspace')).todos.map((todo) => todo.text)).toEqual(['Call the city']);
    expect((await decide(chat, 0, false)).status).toBe(409);
  });

  it('adds every kind of thing to a project', async () => {
    const task = ((await (await send('POST', `/api/projects/${projectId}/tasks`, { text: 'Order heaters' })).json()) as Project).tasks[0]!.id;
    const on = { project: projectId };
    const chat = await suggested([
      { kind: 'task', ...on, text: 'Get a permit', owner: 'Jordan', due: '2027-02-01' },
      { kind: 'task_change', ...on, id: task, status: 'done', due: '2027-01-20' },
      { kind: 'idea', ...on, text: 'String lights' },
      { kind: 'note', ...on, title: 'Rules', text: 'No consumption on site.' },
      { kind: 'section', ...on, heading: 'Why', text: 'More room.' },
      { kind: 'milestone', ...on, title: 'Opening', date: '2027-04-10' },
      { kind: 'cost', ...on, name: 'Permit', dollars: 75.5 },
      { kind: 'shopping', ...on, name: 'Chairs', quantity: 12, dollars: 40 },
      { kind: 'person', ...on, name: 'A builder', role: 'Carpenter' },
      { kind: 'part', ...on, part: 'budget' },
    ], { text: 'Plan it', desk: 'project', projectId });
    const shown = chat.messages.at(-1)!.suggestions;
    expect(shown.every((entry) => entry.where === 'Project: Patio opening')).toBe(true);
    expect(shown[0]).toMatchObject({ label: 'Task', title: 'Get a permit', details: ['Owner: Jordan', 'Due: February 1, 2027'], state: 'open' });
    expect(shown[1]).toMatchObject({ title: 'Order heaters', details: ['Due: January 20, 2027', 'Status: Done'] });
    expect(shown[6]!.details).toEqual(['Amount: $75.50']);
    const after = await addAll(chat);
    expect(after.messages.at(-1)!.suggestions.every((entry) => entry.state === 'added')).toBe(true);
    const full = await project();
    expect(full.tasks.map((entry) => [entry.text, entry.ownerName, entry.dueOn, entry.status])).toEqual([
      ['Order heaters', '', '2027-01-20', 'done'],
      ['Get a permit', 'Jordan', '2027-02-01', 'not_started'],
    ]);
    expect([full.ideaList[0]!.text, full.sections[0]!.heading, full.milestones[0]!.onDate, full.costs[0]!.amountCents, full.shopping[0]!.priceCents, full.shopping[0]!.quantity, full.partners[0]!.role]).toEqual(['String lights', 'Why', '2027-04-10', 7550, 4000, 12, 'Carpenter']);
    expect(full.panels.map((panel) => [panel.kind, panel.body])).toEqual([
      ['note', 'No consumption on site.'],
      ['budget', ''],
    ]);
  });

  it('adds every kind of thing to the person’s own workspace, in the part of the desk in view', async () => {
    await send('POST', '/api/lists', { kind: 'events', title: 'Fairs' });
    await send('POST', '/api/contacts', { name: 'Kept already' });
    const list = (await get<WorkList[]>('/api/lists'))[0]!.id;
    const kept = (await get<Contact[]>('/api/contacts'))[0]!.id;
    const chat = await suggested([
      { kind: 'todo', text: 'Call the city' },
      { kind: 'reminder', title: 'Permit due', date: '2027-02-01', time: '14:30' },
      { kind: 'event', title: 'Site visit', date: '2027-02-03' },
      { kind: 'journal', date: '2027-01-15', text: 'Met the builder.' },
      { kind: 'contact', name: 'A builder', phone: '314-555-0100', email: 'not an email' },
      { kind: 'list_entry', list, name: 'Tower Grove market' },
      { kind: 'place', piece: 'contact', id: kept },
      { kind: 'place', piece: 'todos' },
      { kind: 'idea_card', title: 'Patio hour', idea: 'A slow hour.' },
    ]);
    const shown = chat.messages.at(-1)!.suggestions;
    expect(shown[1]!.details).toEqual(['February 1, 2027, 2:30 PM Central']);
    expect(shown[4]!.details).toEqual(['Phone: 314-555-0100']);
    expect(shown[5]!.where).toBe('Your list: Fairs');
    expect(shown[8]!.where).toBe('Idea cards, seen by everyone who signs in');
    await addAll(chat);
    const workspace = await get<Workspace>('/api/workspace');
    expect([workspace.todos[0]!.text, workspace.journal[0]!.text]).toEqual(['Call the city', 'Met the builder.']);
    expect(workspace.calendar.map((item) => [item.kind, item.title, item.onDate, item.atTime])).toEqual([
      ['reminder', 'Permit due', '2027-02-01', '14:30'],
      ['event', 'Site visit', '2027-02-03', null],
    ]);
    expect((await get<Contact[]>('/api/contacts')).map((contact) => contact.name).sort()).toEqual(['A builder', 'Kept already']);
    expect((await get<WorkList[]>('/api/lists'))[0]!.items[0]!.name).toBe('Tower Grove market');
    expect((await get<Desk>('/api/desk')).pieces.map((piece) => [piece.kind, piece.title])).toEqual([
      ['contact', 'Kept already'],
      ['todos', ''],
    ]);
    expect((await get<IdeaDeck>('/api/idea-cards')).cards.some((card) => card.title === 'Patio hour')).toBe(true);

    const note = await suggested([{ kind: 'note', title: 'Friday', text: 'Call the band.' }]);
    expect((await decide(note, 0, true, gm, { view: { x: 1000, y: 900, w: 800 } })).status).toBe(200);
    const placed = (await get<Desk>('/api/desk')).pieces.at(-1)!;
    expect([placed.body, placed.x >= 1000, placed.y >= 900]).toEqual(['Call the band.', true, true]);
  });

  it('starts a whole project in one press and says where it is', async () => {
    const chat = await suggested([
      {
        kind: 'project',
        type: 'event',
        title: 'Brand day',
        goal: 'Meet the growers',
        date: '2027-05-01',
        tasks: Array.from({ length: 25 }, (_unused, index) => ({ text: `Step ${index + 1}`, due: index === 0 ? '2027-04-01' : 'soon' })),
        ideas: ['A tasting of terpenes', ''],
        milestones: [{ title: 'Growers confirmed', date: '2027-04-15' }, { title: 'No date' }],
      },
    ]);
    const added = (await addAll(chat)).messages.at(-1)!.suggestions[0]!;
    const id = Number(/^\/workspace\/projects\/(\d+)\/board$/.exec(added.path)![1]);
    const made = await project(id);
    expect([made.kind, made.title, made.goal, made.eventDate, made.tasks.length, made.tasks[0]!.dueOn, made.tasks[1]!.dueOn]).toEqual(['event', 'Brand day', 'Meet the growers', '2027-05-01', 20, '2027-04-01', '']);
    expect(made.ideaList.map((idea) => [idea.text, idea.status, idea.createdBy])).toEqual([['A tasting of terpenes', 'open', 'Name of gm']]);
    expect(made.milestones.map((entry) => entry.title)).toEqual(['Growers confirmed']);
  });

  it('can be left out, and added later after all', async () => {
    const chat = await suggested([{ kind: 'todo', text: 'Maybe' }]);
    const left = (await (await decide(chat, 0, false)).json()) as AiChat;
    expect(left.messages.at(-1)!.suggestions[0]!.state).toBe('declined');
    expect((await get<Workspace>('/api/workspace')).todos).toEqual([]);
    expect((await decide(chat, 0)).status).toBe(200);
    expect((await get<Workspace>('/api/workspace')).todos).toHaveLength(1);
  });

  it('stays open to try again when it could not be added', async () => {
    const chat = await suggested([{ kind: 'task', project: projectId, text: 'Too late' }]);
    await database.db.prepare('DELETE FROM project_members WHERE project_id = ?1').bind(projectId).run();
    const response = await decide(chat, 0);
    expect([response.status, ((await response.json()) as { error: string }).error]).toEqual([409, 'not_added']);
    expect((await get<AiChat>(`/api/ai/chats/${chat.id}`)).messages.at(-1)!.suggestions[0]!.state).toBe('open');
    expect((await database.db.prepare('SELECT COUNT(*) AS total FROM project_tasks WHERE project_id = ?1').bind(projectId).first<{ total: number }>())!.total).toBe(0);
  });

  it('can be decided only by the person it was made for, from this site', async () => {
    const chat = await suggested([{ kind: 'todo', text: 'Mine' }]);
    expect((await decide(chat, 0, true, other)).status).toBe(404);
    expect((await decide(chat, 1)).status).toBe(404);
    expect((await decide(chat, 0, true, gm, { view: 'top' })).status).toBe(400);
    expect((await send('POST', `/api/ai/messages/${chat.messages.at(-1)!.id}/suggestions`, { index: 0 })).status).toBe(400);
    const elsewhere = { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.test' }, body: '{"index":0,"add":true}' };
    expect((await site.signedIn(gm, `/api/ai/messages/${chat.messages.at(-1)!.id}/suggestions`, elsewhere)).status).toBe(403);
    expect((await get<Workspace>('/api/workspace')).todos).toEqual([]);
  });

  it('tells the model on the next question what was suggested and what came of it', async () => {
    const chat = await suggested([{ kind: 'todo', text: 'Call the city' }, { kind: 'todo', text: 'Paint' }]);
    await decide(chat, 0);
    await decide(chat, 1, false);
    answers('none', 'Fine.');
    await ask({ text: 'What now?' }, `/api/ai/chats/${chat.id}`);
    expect(sentTurns[1]![1]!.content).toBe('Here is a plan.\n[Suggested] To-do, Your to-do list: Call the city (added)\n[Suggested] To-do, Your to-do list: Paint (the person said no)');
  });

  it('is offered from the main AI chat too, with the person’s projects by number', async () => {
    const chat = await suggested([{ kind: 'idea', project: projectId, text: 'From the main chat' }], { text: 'Help with the patio' });
    expect(asked[1]).toContain(`The person's projects, by number: ${projectId} is "Patio opening".`);
    expect(asked[1]).toContain('nothing goes in until the person presses it');
    expect(chat.desk).toBe('');
    await addAll(chat);
    expect((await project()).ideaList[0]!.text).toBe('From the main chat');
    expect((await get<AiChats>('/api/ai/chats')).chats).toHaveLength(1);
    expect((await get<ProjectSummary[]>('/api/projects')).length).toBe(1);
  });
});

describe('the AI tool on the desk', () => {
  it('writes dates and times the way the site does', () => {
    expect(longDate('2027-02-01')).toBe('February 1, 2027');
    expect(['00:05', '09:00', '12:00', '23:45'].map(clockTime)).toEqual(['12:05 AM', '9:00 AM', '12:00 PM', '11:45 PM']);
  });

  it('is a tool at the edge of the desk, after what to do first, on the project in front of the person', () => {
    const page = read('web/app/pages/DeskPage.tsx');
    expect(page).toMatch(/const GATHER: ToolSpec\[\] = \[\s*\{ id: 'first', [^\n]*\s*\{ id: 'ai', label: 'AI'/);
    expect(page).toMatch(/case 'ai':\s*return <DeskAi project=\{project\} \/>;/);
  });

  it('refreshes what changed after each kind of suggestion is added', () => {
    expect(Object.keys(CHANGED_BY).sort()).toEqual([...AI_SUGGESTION_KINDS].sort());
    for (const names of Object.values(CHANGED_BY)) {
      for (const name of names) expect(['projects', 'desk', 'workspace', 'lists', 'idea-cards'].some((store) => read(`web/app/${store}-store.ts`).includes(`new BroadcastChannel('${name}')`)), name).toBe(true);
    }
    expect(read('web/app/ai-store.ts')).toContain("if (kind === 'contact') void reloadContacts();");
  });

  it('keeps the question running when the drawer is closed', () => {
    expect(read('web/app/desk-ai-store.ts')).toContain('const talks = new Map<string, DeskTalk>();');
  });
});
