import { AI_SUGGESTION_KINDS, LIMITS, OWN_IDEAS_THEME, TASK_STATUSES, TASK_STATUS_LABEL, type AiSuggestion, type AiSuggestionKind, type DeskKind, type PanelKind } from '../shared/api';
import type { DeskView } from '../shared/board';
import { clockTime, isClockTime, isIsoDate, longDate } from '../shared/dates';
import { addCalendarItem } from './calendar';
import { contactsRoute } from './contacts';
import { deskRoute } from './desk';
import { ideaCardsRoute } from './idea-cards';
import { text } from './input';
import { addJournalEntry } from './journal';
import { listsRoute } from './lists';
import { layOutDesk } from './project-desk';
import { projectsRoute } from './projects';
import type { Session } from './sessions';
import { addTodo } from './workspace';

type Raw = Record<string, unknown>;

export interface KeptSuggestion extends AiSuggestion {
  projectId: number | null;
  body: Raw;
}

export interface KeptSuggestions {
  unread: number;
  items: KeptSuggestion[];
}

export interface ProjectName {
  id: number;
  title: string;
}

interface Draft {
  title: string;
  details?: string[];
  where?: string;
  body: Raw;
}

const ON_PROJECT: AiSuggestionKind[] = ['task', 'task_change', 'idea', 'note', 'section', 'milestone', 'cost', 'shopping', 'person', 'part'];
const PARTS: Record<string, string> = { plan: 'The plan', tasks: 'Tasks', ideas: 'Ideas', materials: 'Saved from the site', partners: 'People', shopping: 'Shopping list', timeline: 'Timeline', budget: 'Budget' };
const NEW_PROJECT_ROWS = 20;
const ROWS_PER_INSERT = 12;

const LABELS: Record<AiSuggestionKind, string> = {
  task: 'Task',
  task_change: 'Change to a task',
  idea: 'Idea',
  note: 'Note',
  section: 'Written section',
  milestone: 'Timeline date',
  cost: 'Cost',
  shopping: 'Shopping item',
  person: 'Person',
  part: 'Piece for the desk',
  todo: 'To-do',
  reminder: 'Reminder',
  event: 'Calendar event',
  journal: 'Journal entry',
  contact: 'Contact',
  list_entry: 'List entry',
  place: 'Piece for the desk',
  idea_card: 'Idea card',
  project: 'New project',
};

const HOW = [
  'You can suggest things to put into the person\'s workspace. The site shows each suggestion with an Add button, and nothing goes in until the person presses it. Suggest when the person asks for help planning, organizing, drafting, adding or changing something, or accepts an offer to. Otherwise do not.',
  'Never say that something has been added, changed, moved or finished. You cannot remove anything. A line in an earlier answer that starts with "[Suggested]" shows what was suggested then and whether the person added it. Do not suggest again what was added.',
  `Put suggestions after your answer, in one block that starts with <suggestions> and ends with </suggestions> and holds a JSON list of at most ${LIMITS.aiSuggestions} objects. Write nothing after it. Do not mention the block, its format, or any id or project number to the person.`,
  'In the block, write dates as YYYY-MM-DD, times as 24-hour HH:MM and money as a number of dollars. Leave out any field you do not know. Never invent a person, phone number, email, price, date or link. Give a due date, milestone or event date only when the person gives it or it belongs to a real event or a legal deadline.',
  'Each object has "kind" and the fields for that kind. A question mark means the field can be left out.',
  'These go into a project, and also need "project", the number of the project:',
  'task: text, owner?, due?',
  'task_change: id (of a task already in the project), text?, owner?, due?, status? (not_started, in_progress, waiting or done)',
  'idea: text',
  'note: title?, text',
  'section: heading, text',
  'milestone: title, date',
  'cost: name, dollars, note?',
  'shopping: name, quantity?, dollars?, note?',
  'person: name, organization?, role?, contact?',
  `part: part (${Object.keys(PARTS).join(', ')}), to lay that part of the project out on its desk`,
  'These go into the person\'s own workspace:',
  'todo: text',
  'reminder: title, date, time?, note?',
  'event: title, date, time?, note?',
  'journal: date, text',
  'contact: name, role?, organization?, phone?, email?, website?, note?',
  'list_entry: list (the id of one of their lists), name, about?, contact?, place?, held?, note?',
  'note: title?, text, with no "project", for a note on their own desk',
  'place: piece (contact, pin, list, idea, picture, scenario, promotion, project, todos or schedule), id (not needed for todos or schedule), to lay something they already have on their own desk',
  'idea_card: title, idea. Everyone who signs in sees idea cards.',
  `project: type (event or project), title, goal, date? (only for an event), tasks? (a list of {text, owner?, due?}), ideas? (a list of text), milestones? (a list of {title, date}). At most ${NEW_PROJECT_ROWS} of each. Use this to start a whole project in one suggestion.`,
];

export function suggestionInstructions(projects: ProjectName[]): string[] {
  return [...HOW, projects.length === 0 ? 'The person has no projects.' : `The person's projects, by number: ${projects.map((project) => `${project.id} is "${project.title}"`).join('; ')}.`];
}

export async function projectNames(db: D1Database, accountId: number): Promise<ProjectName[]> {
  const { results } = await db
    .prepare('SELECT projects.id AS id, projects.title AS title FROM projects JOIN project_members AS mine ON mine.project_id = projects.id AND mine.account_id = ?1 WHERE projects.archived_at IS NULL ORDER BY projects.updated_at DESC, projects.id DESC')
    .bind(accountId)
    .all<ProjectName>();
  return results;
}

export function splitAnswer(answer: string): { text: string; raw: unknown[] | null; found: boolean } {
  const start = answer.search(/<suggestions>/i);
  if (start < 0) return { text: answer, raw: [], found: false };
  const after = answer.slice(start + '<suggestions>'.length);
  const end = after.search(/<\/suggestions>/i);
  const block = end < 0 ? after : after.slice(0, end);
  const rest = end < 0 ? '' : after.slice(end + '</suggestions>'.length);
  const said = `${answer.slice(0, start).replace(/```[a-z]*\s*$/i, '')}\n${rest.replace(/^\s*```/, '')}`.trim();
  const list = block.slice(block.indexOf('['), block.lastIndexOf(']') + 1);
  try {
    const parsed: unknown = JSON.parse(list);
    return { text: said, raw: Array.isArray(parsed) ? parsed : null, found: true };
  } catch {
    return { text: said, raw: null, found: true };
  }
}

const line = (value: unknown, max: number): string => text(value, max) ?? '';
const day = (value: unknown): string => (typeof value === 'string' && isIsoDate(value) ? value : '');
const wholeOf = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : typeof value === 'string' && /^[1-9][0-9]{0,9}$/.test(value) ? Number(value) : null);
const centsOf = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value >= 0 && Math.round(value * 100) <= LIMITS.priceCents ? Math.round(value * 100) : null);
const dollars = (cents: number): string => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const said = (label: string, value: string): string[] => (value === '' ? [] : [`${label}: ${value}`]);
const onDay = (label: string, iso: string): string[] => (iso === '' ? [] : [`${label}: ${longDate(iso)}`]);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WEBSITE = /^https:\/\/[^\s]+$/;
const matching = (value: string, pattern: RegExp): string => (pattern.test(value) ? value : '');
const records = (value: unknown): Raw[] => (Array.isArray(value) ? value.filter((entry): entry is Raw => typeof entry === 'object' && entry !== null && !Array.isArray(entry)) : []);

const PIECES: Partial<Record<DeskKind, { label: string; sql: string }>> = {
  pin: { label: 'Pinned item', sql: 'SELECT title FROM pins WHERE id = ?1 AND account_id = ?2' },
  contact: { label: 'Contact', sql: 'SELECT name AS title FROM contacts WHERE id = ?1 AND owner_id = ?2' },
  idea: { label: 'Idea card', sql: 'SELECT title FROM idea_cards WHERE id = ?1 AND ?2 > 0' },
  picture: { label: 'Picture', sql: 'SELECT title FROM pictures WHERE id = ?1 AND owner_id = ?2' },
  list: { label: 'List', sql: 'SELECT title FROM lists WHERE id = ?1 AND owner_id = ?2' },
  scenario: { label: 'Scenario', sql: 'SELECT title FROM scenarios WHERE id = ?1 AND owner_id = ?2' },
  promotion: { label: 'Promotion', sql: 'SELECT name AS title FROM house_promotions WHERE id = ?1 AND removed_at IS NULL AND ?2 > 0' },
  project: { label: 'Project', sql: 'SELECT projects.title AS title FROM projects JOIN project_members AS mine ON mine.project_id = projects.id AND mine.account_id = ?2 WHERE projects.id = ?1' },
};

const titled = (db: D1Database, sql: string, id: number, owner: number): Promise<{ title: string } | null> => db.prepare(sql).bind(id, owner).first<{ title: string }>();

function newProject(raw: Raw): Draft | null {
  const title = line(raw.title, LIMITS.projectTitle);
  if (title === '') return null;
  const goal = line(raw.goal, LIMITS.projectGoal);
  const kind = raw.type === 'event' ? 'event' : 'project';
  const eventDate = kind === 'event' ? day(raw.date) : '';
  const tasks = records(raw.tasks).flatMap((task) => {
    const words = line(task.text, LIMITS.taskText);
    return words === '' ? [] : [{ text: words, owner: line(task.owner, LIMITS.partnerField), due: day(task.due) }];
  }).slice(0, NEW_PROJECT_ROWS);
  const ideas = (Array.isArray(raw.ideas) ? raw.ideas : []).map((idea) => line(idea, LIMITS.ideaText)).filter((idea) => idea !== '').slice(0, NEW_PROJECT_ROWS);
  const milestones = records(raw.milestones).flatMap((entry) => {
    const words = line(entry.title, LIMITS.taskText);
    const date = day(entry.date);
    return words === '' || date === '' ? [] : [{ title: words, date }];
  }).slice(0, NEW_PROJECT_ROWS);
  return {
    title,
    where: kind === 'event' ? 'Your projects, as an event' : 'Your projects',
    details: [
      ...said('Goal', goal),
      ...onDay('Date', eventDate),
      ...tasks.map((task) => `Task: ${task.text}${task.owner === '' ? '' : `, ${task.owner}`}${task.due === '' ? '' : `, due ${longDate(task.due)}`}`),
      ...milestones.map((entry) => `Timeline: ${entry.title}, ${longDate(entry.date)}`),
      ...ideas.map((idea) => `Idea: ${idea}`),
    ],
    body: { kind, title, goal, eventDate, tasks, ideas, milestones },
  };
}

async function draftOf(db: D1Database, accountId: number, kind: AiSuggestionKind, raw: Raw, projectId: number | null): Promise<Draft | null> {
  const note = line(raw.note, LIMITS.note);
  switch (kind) {
    case 'task': {
      const words = line(raw.text, LIMITS.taskText);
      const owner = line(raw.owner, LIMITS.partnerField);
      const due = day(raw.due);
      return words === '' ? null : { title: words, details: [...said('Owner', owner), ...onDay('Due', due)], body: { text: words, ownerName: owner, dueOn: due } };
    }
    case 'task_change': {
      const id = wholeOf(raw.id);
      const task = id === null ? null : await db.prepare('SELECT text AS title FROM project_tasks WHERE id = ?1 AND project_id = ?2').bind(id, projectId).first<{ title: string }>();
      if (task === null) return null;
      const words = line(raw.text, LIMITS.taskText);
      const owner = line(raw.owner, LIMITS.partnerField);
      const due = day(raw.due);
      const status = TASK_STATUSES.find((entry) => entry === raw.status);
      const body: Raw = { ...(words === '' || words === task.title ? {} : { text: words }), ...(owner === '' ? {} : { ownerName: owner }), ...(due === '' ? {} : { dueOn: due }), ...(status === undefined ? {} : { status }) };
      if (Object.keys(body).length === 0) return null;
      return {
        title: task.title,
        details: [...said('New wording', String(body.text ?? '')), ...said('Owner', owner), ...onDay('Due', due), ...said('Status', status === undefined ? '' : TASK_STATUS_LABEL[status])],
        body: { ...body, id },
      };
    }
    case 'idea': {
      const words = line(raw.text, LIMITS.ideaText);
      return words === '' ? null : { title: words, body: { text: words } };
    }
    case 'note': {
      const words = line(raw.text, LIMITS.panelBody);
      const title = line(raw.title, LIMITS.panelTitle);
      return words === '' ? null : { title: title === '' ? 'Note' : title, details: words.split(/\n+/), where: projectId === null ? 'Your desk' : undefined, body: { kind: 'note', title, body: words } };
    }
    case 'section': {
      const heading = line(raw.heading, LIMITS.sectionHeading);
      const words = line(raw.text, LIMITS.sectionBody);
      return heading === '' ? null : { title: heading, details: words.split(/\n+/).filter((entry) => entry !== ''), body: { heading, body: words } };
    }
    case 'milestone': {
      const title = line(raw.title, LIMITS.taskText);
      const date = day(raw.date);
      return title === '' || date === '' ? null : { title, details: onDay('Date', date), body: { title, onDate: date } };
    }
    case 'cost': {
      const name = line(raw.name, LIMITS.partnerField);
      const cents = centsOf(raw.dollars);
      return name === '' || cents === null ? null : { title: name, details: [`Amount: ${dollars(cents)}`, ...said('Note', note)], body: { name, amountCents: cents, note } };
    }
    case 'shopping': {
      const name = line(raw.name, LIMITS.partnerField);
      const cents = centsOf(raw.dollars);
      const quantity = Math.min(wholeOf(raw.quantity) ?? 1, LIMITS.quantity);
      return name === '' ? null : { title: name, details: [`Quantity: ${quantity}`, ...(cents === null ? [] : [`Price each: ${dollars(cents)}`]), ...said('Note', note)], body: { name, quantity, priceCents: cents, note } };
    }
    case 'person': {
      const name = line(raw.name, LIMITS.partnerField);
      const [organization, role, contact] = [raw.organization, raw.role, raw.contact].map((value) => line(value, LIMITS.partnerField)) as [string, string, string];
      return name === '' ? null : { title: name, details: [...said('Organization', organization), ...said('Role', role), ...said('Contact', contact)], body: { name, organization, role, contact } };
    }
    case 'part': {
      const part = typeof raw.part === 'string' && Object.hasOwn(PARTS, raw.part) ? raw.part : null;
      return part === null ? null : { title: PARTS[part]!, body: { kind: part as PanelKind } };
    }
    case 'todo': {
      const words = line(raw.text, LIMITS.todoText);
      return words === '' ? null : { title: words, where: 'Your to-do list', body: { text: words } };
    }
    case 'reminder':
    case 'event': {
      const title = line(raw.title, LIMITS.title);
      const date = day(raw.date);
      const time = typeof raw.time === 'string' && isClockTime(raw.time) ? raw.time : null;
      const words = line(raw.note, LIMITS.calendarNote);
      return title === '' || date === '' ? null : { title, where: 'Your calendar', details: [`${longDate(date)}${time === null ? '' : `, ${clockTime(time)} Central`}`, ...said('Note', words)], body: { kind, title, onDate: date, atTime: time, note: words } };
    }
    case 'journal': {
      const words = line(raw.text, LIMITS.journalText);
      const date = day(raw.date);
      return words === '' || date === '' ? null : { title: longDate(date), where: 'Your journal', details: words.split(/\n+/), body: { entryDate: date, text: words } };
    }
    case 'contact': {
      const name = line(raw.name, LIMITS.contactField);
      const [role, organization, phone] = [raw.role, raw.organization, raw.phone].map((value) => line(value, LIMITS.contactField)) as [string, string, string];
      const email = matching(line(raw.email, LIMITS.contactField), EMAIL);
      const website = matching(line(raw.website, LIMITS.contactField), WEBSITE);
      return name === ''
        ? null
        : {
            title: name,
            where: 'Your contacts',
            details: [...said('Role', role), ...said('Organization', organization), ...said('Phone', phone), ...said('Email', email), ...said('Website', website), ...said('Note', note)],
            body: { name, role, organization, phone, email, website, note },
          };
    }
    case 'list_entry': {
      const id = wholeOf(raw.list);
      const list = id === null ? null : await titled(db, PIECES.list!.sql, id, accountId);
      const name = line(raw.name, LIMITS.listText);
      if (list === null || name === '') return null;
      const [about, contact, place, held] = [raw.about, raw.contact, raw.place, raw.held].map((value) => line(value, LIMITS.listText)) as [string, string, string, string];
      const words = line(raw.note, LIMITS.listNote);
      return {
        title: name,
        where: `Your list: ${list.title}`,
        details: [...said('About', about), ...said('Contact', contact), ...said('Place', place), ...said('When', held), ...said('Note', words)],
        body: { list: id, name, about, contact, place, held, note: words },
      };
    }
    case 'place': {
      if (raw.piece === 'todos' || raw.piece === 'schedule') return { title: raw.piece === 'todos' ? 'To-do list' : 'Schedule and reminders', where: 'Your desk', body: { kind: raw.piece } };
      const piece = typeof raw.piece === 'string' && Object.hasOwn(PIECES, raw.piece) ? PIECES[raw.piece as DeskKind] : undefined;
      const id = wholeOf(raw.id);
      const found = piece === undefined || id === null ? null : await titled(db, piece.sql, id, accountId);
      return found === null ? null : { title: found.title, where: 'Your desk', details: [piece!.label], body: { kind: raw.piece, refKey: String(id), title: found.title.slice(0, LIMITS.panelTitle) } };
    }
    case 'idea_card': {
      const title = line(raw.title, LIMITS.ideaCardTitle);
      const idea = line(raw.idea, LIMITS.ideaCardText);
      return title === '' ? null : { title, where: 'Idea cards, seen by everyone who signs in', details: said('Idea', idea), body: { title, idea, theme: OWN_IDEAS_THEME } };
    }
    case 'project':
      return newProject(raw);
  }
}

export async function keepSuggestions(db: D1Database, accountId: number, raw: unknown[] | null, projects: ProjectName[]): Promise<KeptSuggestions> {
  if (raw === null) return { unread: 1, items: [] };
  const items: KeptSuggestion[] = [];
  let unread = 0;
  for (const entry of raw.slice(0, LIMITS.aiSuggestions)) {
    const fields = typeof entry === 'object' && entry !== null && !Array.isArray(entry) ? (entry as Raw) : {};
    const kind = AI_SUGGESTION_KINDS.find((name) => name === fields.kind);
    const project = projects.find((candidate) => candidate.id === wholeOf(fields.project)) ?? null;
    const needsProject = kind !== undefined && ON_PROJECT.includes(kind) && !(kind === 'note' && fields.project === undefined);
    const draft = kind === undefined || (needsProject && project === null) ? null : await draftOf(db, accountId, kind, fields, needsProject ? project!.id : null);
    if (kind === undefined || draft === null) {
      unread += 1;
      continue;
    }
    items.push({
      kind,
      label: LABELS[kind],
      where: needsProject ? `Project: ${project!.title}` : (draft.where ?? 'Your workspace'),
      title: draft.title,
      details: draft.details ?? [],
      state: 'open',
      path: '',
      projectId: needsProject ? project!.id : null,
      body: draft.body,
    });
  }
  return { unread, items };
}

const STATE_WORDS: Record<AiSuggestion['state'], string> = { open: 'not added yet', added: 'added', declined: 'the person said no' };

export function suggestedLines(kept: KeptSuggestions): string {
  return kept.items.map((item) => `\n[Suggested] ${item.label}, ${item.where}: ${[item.title, ...item.details].join('. ').slice(0, 600)} (${STATE_WORDS[item.state]})`).join('');
}

export function readKept(value: string): KeptSuggestions {
  if (value === '') return { unread: 0, items: [] };
  try {
    return JSON.parse(value) as KeptSuggestions;
  } catch {
    return { unread: 0, items: [] };
  }
}

export const shownSuggestion = ({ projectId: _projectId, body: _body, ...rest }: KeptSuggestion): AiSuggestion => rest;

function rows<T>(db: D1Database, table: string, columns: string[], projectId: number, entries: T[], values: (entry: T) => Array<string | number>): D1PreparedStatement[] {
  const statements: D1PreparedStatement[] = [];
  for (let at = 0; at < entries.length; at += ROWS_PER_INSERT) {
    const part = entries.slice(at, at + ROWS_PER_INSERT).map((entry) => [projectId, ...values(entry)]);
    statements.push(db.prepare(`INSERT INTO ${table} (project_id, ${columns.join(', ')}) VALUES ${part.map((entry) => `(${entry.map(() => '?').join(', ')})`).join(', ')}`).bind(...part.flat()));
  }
  return statements;
}

async function startProject(db: D1Database, session: Session, body: Raw, now: number): Promise<{ ok: boolean; path: string }> {
  const { tasks, ideas, milestones, ...fields } = body as { tasks: Array<{ text: string; owner: string; due: string }>; ideas: string[]; milestones: Array<{ title: string; date: string }> } & Raw;
  const created = await projectsRoute(post('/api/projects', fields), db, session, now, '/api/projects');
  if (!created.ok) return { ok: false, path: '' };
  const { id } = (await created.json()) as { id: number };
  const statements = [
    ...rows(db, 'project_tasks', ['text', 'owner_name', 'due_on', 'created_at'], id, tasks, (task) => [task.text, task.owner, task.due, now]),
    ...rows(db, 'project_ideas', ['text', 'status', 'created_by', 'created_at'], id, ideas, (idea) => [idea, 'open', session.displayName, now]),
    ...rows(db, 'project_milestones', ['title', 'on_date', 'created_at'], id, milestones, (entry) => [entry.title, entry.date, now]),
  ];
  if (statements.length > 0) await db.batch([...statements, layOutDesk(db, id, now)]);
  return { ok: true, path: `/workspace/projects/${id}/board` };
}

const send = (method: string, path: string, body: Raw): Request => new Request(`https://site.internal${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const post = (path: string, body: Raw): Request => send('POST', path, body);

export async function addSuggestion(db: D1Database, session: Session, item: KeptSuggestion, view: DeskView | undefined, now: number): Promise<{ ok: boolean; path: string }> {
  const { kind, projectId, body } = item;
  if (kind === 'project') return startProject(db, session, body, now);
  const done = (response: Response): { ok: boolean; path: string } => ({ ok: response.ok, path: '' });
  const onProject = async (part: string, fields: Raw = body): Promise<{ ok: boolean; path: string }> => {
    const path = `/api/projects/${projectId}/${part}`;
    return done(await projectsRoute(post(path, fields), db, session, now, path));
  };
  switch (kind) {
    case 'task':
      return onProject('tasks');
    case 'task_change': {
      const { id, ...fields } = body;
      const path = `/api/projects/${projectId}/tasks/${id}`;
      return done(await projectsRoute(send('PATCH', path, fields), db, session, now, path));
    }
    case 'idea':
      return onProject('ideas');
    case 'section':
      return onProject('sections');
    case 'milestone':
      return onProject('milestones');
    case 'cost':
      return onProject('costs');
    case 'shopping':
      return onProject('shopping');
    case 'person':
      return onProject('partners');
    case 'part': {
      const there = await db.prepare('SELECT id FROM project_panels WHERE project_id = ?1 AND kind = ?2 AND EXISTS (SELECT 1 FROM project_members WHERE project_id = ?1 AND account_id = ?3)').bind(projectId, body.kind, session.accountId).first();
      return there === null ? onProject('panels', { ...body, view }) : { ok: true, path: '' };
    }
    case 'note':
      return projectId === null ? done(await deskRoute(post('/api/desk', { ...body, view }), db, session, now, '/api/desk')) : onProject('panels', { ...body, view });
    case 'place':
      return done(await deskRoute(post('/api/desk', { ...body, view }), db, session, now, '/api/desk'));
    case 'todo':
      return done(await addTodo(db, session.accountId, body, now));
    case 'reminder':
    case 'event':
      return done(await addCalendarItem(db, session.accountId, body, now));
    case 'journal':
      return done(await addJournalEntry(db, session.accountId, body, now));
    case 'contact':
      return done(await contactsRoute(post('/api/contacts', body), db, session, now, '/api/contacts'));
    case 'list_entry': {
      const { list, ...fields } = body;
      const path = `/api/lists/${list}/items`;
      return done(await listsRoute(post(path, fields), db, session, now, path));
    }
    case 'idea_card':
      return done(await ideaCardsRoute(post('/api/idea-cards', body), db, session, now, '/api/idea-cards'));
  }
}
