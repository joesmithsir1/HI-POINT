import { LIMITS, SEARCH_KINDS, type SearchHit, type SearchKind, type SearchResult } from '../shared/api';
import { json } from './http';
import { badRequest } from './input';
import type { Session } from './sessions';

interface Row {
  id: number;
  title: string;
  fields: string;
  where: string;
  open: string;
  done: number;
  projectId: number | null;
}

const SEPARATOR = '\u001f';
const MATCH = (column: string): string => `${column} LIKE ?2 ESCAPE '\\'`;
const ANY = (columns: string[]): string => `(${columns.map(MATCH).join(' OR ')})`;
const JOINED = (columns: string[]): string => columns.join(` || char(31) || `);

const SECTION: Record<Exclude<SearchKind, 'project' | 'scenario'>, string> = {
  pin: '#workspace-pins',
  list: '#workspace-lists',
  contact: '#workspace-contacts',
  idea: '#workspace-ideas',
  picture: '#workspace-pictures',
  todo: '#workspace-todos',
  reminder: '#workspace-reminders',
  event: '#workspace-schedule',
  journal: '#workspace-journal',
};

const PROJECT_PARTS: Array<[table: string, label: string, title: string, columns: string[], done: string]> = [
  ['project_ideas', 'Idea', 'text', ['text'], "status = 'set_aside'"],
  ['project_materials', 'Material', 'title', ['title', 'detail', 'note'], '0'],
  ['project_sections', 'Section', 'heading', ['heading', 'body'], '0'],
  ['project_tasks', 'Task', 'text', ['text', 'owner_name'], 'done_at IS NOT NULL'],
  ['project_milestones', 'Milestone', 'title', ['title'], 'done_at IS NOT NULL'],
  ['project_partners', 'Partner', 'name', ['name', 'organization', 'role', 'contact'], '0'],
  ['project_shopping', 'Shopping', 'name', ['name', 'note', 'url'], 'bought_at IS NOT NULL'],
  ['project_costs', 'Cost', 'name', ['name', 'note'], 'paid_at IS NOT NULL'],
];

export function likePattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

export function excerpt(fields: string, query: string, title: string): string {
  const needle = query.toLowerCase();
  const parts = fields.split(SEPARATOR).map((part) => part.replace(/\s+/g, ' ').trim()).filter((part) => part !== '' && part !== title);
  const part = parts.find((entry) => entry.toLowerCase().includes(needle)) ?? parts[0] ?? '';
  if (part.length <= LIMITS.searchDetail) return part;
  const at = part.toLowerCase().indexOf(needle);
  const start = Math.max(0, Math.min(at - 50, part.length - LIMITS.searchDetail));
  const end = start + LIMITS.searchDetail;
  return `${start > 0 ? '…' : ''}${part.slice(start, end).trim()}${end < part.length ? '…' : ''}`;
}

function personal(kind: Exclude<SearchKind, 'project' | 'scenario'>, table: string, owner: string, title: string, columns: string[], extra = '', done = 'done_at IS NOT NULL', open = `'${SECTION[kind]}'`): string {
  return `SELECT '${kind}' AS kind, id, ${title} AS title, ${JOINED(columns)} AS fields, '' AS "where", ${open} AS open, ${done} AS done, NULL AS projectId
    FROM ${table} WHERE ${owner} = ?1 ${extra} AND ${ANY(columns)}`;
}

function statements(): Array<[SearchKind, string]> {
  const member = 'JOIN project_members AS mine ON mine.project_id = projects.id AND mine.account_id = ?1';
  const projectParts = PROJECT_PARTS.map(
    ([table, label, title, columns, done]) =>
      `SELECT 'project' AS kind, part.id AS id, part.${title} AS title, ${JOINED(columns.map((column) => `part.${column}`))} AS fields,
        '${label} in ' || projects.title AS "where", '/workspace/projects/' || projects.id AS open, ${done.replace(/\b(status|done_at|bought_at|paid_at)\b/g, 'part.$1')} AS done, projects.id AS projectId
       FROM ${table} AS part JOIN projects ON projects.id = part.project_id ${member}
       WHERE ${ANY(columns.map((column) => `part.${column}`))}`,
  );
  return [
    [
      'project',
      `SELECT 'project' AS kind, projects.id AS id, projects.title AS title, projects.title || char(31) || projects.goal AS fields,
          CASE projects.kind WHEN 'event' THEN 'Event' ELSE 'Project' END AS "where", '/workspace/projects/' || projects.id AS open, projects.archived_at IS NOT NULL AS done, projects.id AS projectId
         FROM projects ${member} WHERE ${ANY(['projects.title', 'projects.goal'])}`,
    ],
    ...projectParts.map((sql): [SearchKind, string] => ['project', sql]),
    [
      'scenario',
      `SELECT 'scenario' AS kind, id, title, title || char(31) || notes AS fields, 'Scenario' AS "where", '/missouri-regulations/scenario/' || id AS open, 0 AS done, NULL AS projectId
        FROM scenarios WHERE owner_id = ?1 AND ${ANY(['title', 'notes'])}`,
    ],
    [
      'scenario',
      `SELECT 'scenario' AS kind, item.id AS id, item.text AS title, item.text AS fields,
        CASE item.list WHEN 'practice' THEN 'Best practice' WHEN 'documents' THEN 'What to document' ELSE 'Questions to answer first' END || ' in ' || scenarios.title AS "where",
        '/missouri-regulations/scenario/' || scenarios.id AS open, item.done_at IS NOT NULL AS done, NULL AS projectId
        FROM scenario_items AS item JOIN scenarios ON scenarios.id = item.scenario_id WHERE scenarios.owner_id = ?1 AND ${MATCH('item.text')}`,
    ],
    ['pin', personal('pin', 'pins', 'account_id', 'title', ['title', 'detail', 'note', 'path'], '', 'done_at IS NOT NULL', 'path')],
    [
      'list',
      `SELECT 'list' AS kind, lists.id AS id, lists.title AS title, lists.title AS fields, 'List' AS "where", '${SECTION.list}' AS open, 0 AS done, NULL AS projectId
        FROM lists WHERE lists.owner_id = ?1 AND ${MATCH('lists.title')}
       UNION ALL
       SELECT 'list', item.id, item.name, ${JOINED(['item.name', 'item.about', 'item.contact', 'item.place', 'item.held', 'item.attendance', 'item.audience', 'item.link', 'item.note'])},
        'In the list ' || lists.title, '${SECTION.list}', item.done_at IS NOT NULL, NULL
        FROM list_items AS item JOIN lists ON lists.id = item.list_id
        WHERE lists.owner_id = ?1 AND ${ANY(['item.name', 'item.about', 'item.contact', 'item.place', 'item.held', 'item.attendance', 'item.audience', 'item.link', 'item.note'])}`,
    ],
    ['contact', personal('contact', 'contacts', 'owner_id', 'name', ['name', 'role', 'organization', 'kinds', 'phone', 'email', 'website', 'address', 'other', 'note'], '', '0')],
    [
      'idea',
      `SELECT 'idea' AS kind, id, title, ${JOINED(['title', 'idea', 'theme', 'basis'])} AS fields, theme AS "where", '${SECTION.idea}' AS open, set_aside_at IS NOT NULL AS done, NULL AS projectId
        FROM idea_cards WHERE ${ANY(['title', 'idea', 'theme', 'basis'])} AND ?1 IS NOT NULL`,
    ],
    ['idea', personal('idea', 'own_ideas', 'owner_id', 'title', ['title', 'note'], '', '0', "'/workspace/plans'").replace(`'' AS "where"`, `'Your ideas' AS "where"`)],
    ['project', personal('idea', 'plans', 'owner_id', 'title', ['title', 'goal'], '', '0', "'/workspace/plans'").replace("SELECT 'idea'", "SELECT 'project'").replace(`'' AS "where"`, `'Long-term plan' AS "where"`)],
    ['picture', personal('picture', 'pictures', 'owner_id', 'title', ['title', 'note'], '', '0')],
    ['todo', personal('todo', 'todos', 'account_id', 'text', ['text'])],
    ['reminder', personal('reminder', 'calendar_items', 'account_id', 'title', ['title', 'note'], "AND kind = 'reminder'").replace(`'' AS "where"`, 'on_date AS "where"')],
    ['event', personal('event', 'calendar_items', 'account_id', 'title', ['title', 'note'], "AND kind = 'event'").replace(`'' AS "where"`, 'on_date AS "where"')],
    ['journal', personal('journal', 'journal_entries', 'account_id', "substr(text, 1, 80)", ['text'], '', '0').replace(`'' AS "where"`, 'entry_date AS "where"')],
  ];
}

const STATEMENTS = statements();

export async function searchWorkspace(db: D1Database, session: Session, params: URLSearchParams): Promise<Response> {
  const query = (params.get('q') ?? '').replace(/\s+/g, ' ').trim();
  if (query.length < LIMITS.searchMinimum || query.length > LIMITS.searchText) return badRequest();
  const pattern = likePattern(query);
  const results = await db.batch(STATEMENTS.map(([, sql]) => db.prepare(`${sql} ORDER BY done, title COLLATE NOCASE, id LIMIT ?3`).bind(session.accountId, pattern, LIMITS.searchHitsPerKind + 1)));
  const byKind = new Map<SearchKind, Row[]>();
  STATEMENTS.forEach(([kind], index) => byKind.set(kind, [...(byKind.get(kind) ?? []), ...((results[index]?.results ?? []) as unknown as Row[])]));
  const hits: SearchHit[] = [];
  const capped: SearchKind[] = [];
  for (const kind of SEARCH_KINDS) {
    const rows = (byKind.get(kind) ?? []).sort((a, b) => a.done - b.done || a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }));
    if (rows.length > LIMITS.searchHitsPerKind) capped.push(kind);
    for (const row of rows.slice(0, LIMITS.searchHitsPerKind)) {
      hits.push({
        kind,
        key: `${kind}:${row.where}:${row.id}`,
        title: row.title.replace(/\s+/g, ' ').trim(),
        detail: excerpt(row.fields, query, row.title),
        where: row.where,
        open: row.open,
        done: row.done === 1,
      });
    }
  }
  const result: SearchResult = { query, hits, capped };
  return json(result);
}
