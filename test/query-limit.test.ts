import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LIMITS, type AiChat, type Project, type ProjectSummary, type WorkList, type WorkspaceCopy } from '../src/shared/api';
import { DATASETS } from '../src/worker/ai-context';
import { newSecret } from '../src/worker/ai-keys';
import { groupedReads } from '../src/worker/grouped-reads';
import { countQueries } from './support/counted-database';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
const PROJECTS = 40;
const LISTS = 20;
let database: LocalDatabase;
let site: TestSite;
let gm: string;
let owner: string;
let ownerId: number;

const get = async <T>(path: string, token: string): Promise<T> => (await site.signedIn(token, path)).json() as Promise<T>;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', PASSWORD);
  await addAccount(database.db, 'owner', PASSWORD);
  gm = sessionToken(await site.signIn('gm', PASSWORD));
  owner = sessionToken(await site.signIn('owner', PASSWORD));
  const ids = new Map((await database.db.prepare('SELECT username, id FROM accounts').all<{ username: string; id: number }>()).results.map((row) => [row.username, row.id]));
  ownerId = ids.get('owner')!;
  const from = ids.get('gm')!;
  const db = database.db;
  for (let n = 1; n <= PROJECTS; n += 1) {
    await db.batch([
      db.prepare("INSERT INTO projects (owner_id, kind, title, goal, stage, event_date, created_at, updated_at) VALUES (?1, 'project', ?2, '', 'brainstorm', '', 1, 1)").bind(from, `Project ${n}`),
      db.prepare('INSERT INTO project_members (project_id, account_id, added_at) SELECT MAX(id), ?1, 1 FROM projects').bind(from),
      db.prepare("INSERT INTO project_tasks (project_id, text, owner_name, due_on, created_at) SELECT MAX(id), ?1, '', '', 1 FROM projects").bind(`Task of ${n}`),
    ]);
  }
  for (let n = 1; n <= LISTS; n += 1) {
    await db.batch([
      db.prepare("INSERT INTO lists (owner_id, kind, title, created_at, updated_at) VALUES (?1, 'events', ?2, 1, 1)").bind(from, `List ${n}`),
      db.prepare("INSERT INTO list_items (list_id, name, about, contact, place, held, attendance, audience, link, note, created_at) SELECT MAX(id), ?1, '', '', '', '', '', '', '', '', 1 FROM lists").bind(`Item of ${n}`),
    ]);
  }
});

afterAll(async () => {
  await database.close();
});

describe('the count of database queries', () => {
  it('counts each statement once and a batch once, and passes the answers through', async () => {
    const { db, queries } = countQueries(database.db);
    expect((await db.prepare('SELECT ?1 AS n').bind(1).first<{ n: number }>())!.n).toBe(1);
    expect(queries()).toBe(1);
    const both = await db.batch<{ n: number }>([db.prepare('SELECT ?1 AS n').bind(2), db.prepare('SELECT 3 AS n')]);
    expect(both.map((answer) => answer.results[0]!.n)).toEqual([2, 3]);
    expect(queries()).toBe(2);
  });
});

describe('reads sent together', () => {
  it('go to the database as one query and each gets its own answer', async () => {
    const { db, queries } = countQueries(database.db);
    const grouped = groupedReads(db);
    const [all, first, missing, column, batch] = await Promise.all([
      grouped.prepare('SELECT ?1 AS n').bind(1).all<{ n: number }>(),
      grouped.prepare('SELECT 2 AS n').first<{ n: number }>(),
      grouped.prepare('SELECT 1 AS n WHERE 1 = 0').first(),
      grouped.prepare('SELECT 4 AS n').first<number>('n'),
      grouped.batch<{ n: number }>([grouped.prepare('SELECT 5 AS n'), grouped.prepare('SELECT ?1 AS n').bind(6)]),
    ]);
    expect([all.results, first, missing, column, batch.map((answer) => answer.results[0]!.n)]).toEqual([[{ n: 1 }], { n: 2 }, null, 4, [5, 6]]);
    expect(queries()).toBe(1);
  });

  it('all report a failure', async () => {
    const grouped = groupedReads(database.db);
    const answers = await Promise.allSettled([grouped.prepare('SELECT * FROM no_such_table').all(), grouped.prepare('SELECT 1').all()]);
    expect(answers.map((answer) => answer.status)).toEqual(['rejected', 'rejected']);
  });
});

describe('a large workspace', () => {
  it('is copied whole in one request, each part to its own project and list', async () => {
    const response = await site.signedIn(gm, '/api/workspace/send', write('POST', { accountId: ownerId, include: ['todos', 'reminders', 'events', 'journal', 'contacts'] }));
    expect(response.status).toBe(201);
    const sent = (await response.json()) as WorkspaceCopy;
    expect([sent.projects, sent.lists]).toEqual([PROJECTS, LISTS]);
    const received = await get<ProjectSummary[]>('/api/projects', owner);
    expect(received).toHaveLength(PROJECTS);
    for (const summary of [received[0]!, received[17]!, received[PROJECTS - 1]!]) {
      const project = await get<Project>(`/api/projects/${summary.id}`, owner);
      expect(project.tasks.map((task) => task.text)).toEqual([`Task of ${summary.title.split(' ')[1]}`]);
    }
    const lists = await get<WorkList[]>('/api/lists', owner);
    expect(lists.map((list) => list.items.map((item) => item.name))).toEqual(lists.map((list) => [`Item of ${list.title.split(' ')[1]}`]));
    expect(lists).toHaveLength(LISTS);
  });

  it('stops at the most projects an account can hold, and copies no part of the rest', async () => {
    const response = await database.db.prepare('SELECT COUNT(*) AS total FROM projects WHERE owner_id = ?1').bind(ownerId).first<{ total: number }>();
    const room = LIMITS.projectsPerAccount - response!.total;
    const fill = database.db.prepare("INSERT INTO projects (owner_id, kind, title, goal, stage, event_date, created_at, updated_at) VALUES (?1, 'project', 'Filler', '', 'brainstorm', '', 1, 1)").bind(ownerId);
    await database.db.batch(Array.from({ length: room - 3 }, () => fill));
    const sent = (await (await site.signedIn(gm, '/api/workspace/send', write('POST', { accountId: ownerId }))).json()) as WorkspaceCopy;
    expect(sent.projects).toBe(3);
    expect(await database.db.prepare('SELECT COUNT(*) AS total FROM project_tasks JOIN projects ON projects.id = project_id WHERE owner_id = ?1').bind(ownerId).first()).toEqual({ total: PROJECTS + 3 });
  });
});

describe('an AI question that reads every part of the site', () => {
  it('stays within the limit', async () => {
    site.env.AI_KEY_SECRET = newSecret();
    await site.signedIn(gm, '/api/ai/key', write('POST', { provider: 'openai', key: 'sk-test-0123456789' }));
    expect((await site.signedIn(gm, '/api/ai', write('PATCH', { model: 'model-one', enabled: true }))).status).toBe(200);
    const replies = [DATASETS.map((dataset) => dataset.name).join(', '), 'An answer.'];
    site.env.FETCH = async () =>
      new Response(JSON.stringify({ output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: replies.shift() ?? '', annotations: [] }] }] }), { headers: { 'Content-Type': 'application/json' } });
    const response = await site.signedIn(gm, '/api/ai/chats', write('POST', { text: 'Read everything', desk: 'mine' }));
    expect(response.status).toBe(201);
    expect(((await response.json()) as AiChat).messages.at(-1)!.text).toBe('An answer.');
  });
});
