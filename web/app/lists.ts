import type { ListKind, ProjectSummary, WorkList, WorkListItem, WorkspaceCopy, WorkspaceExtra } from '../../src/shared/api';
import { centralDate } from '../shared/central-time';
import type { Grid } from './export/table';

export type ListField = 'about' | 'contact' | 'place' | 'held' | 'attendance' | 'audience' | 'link' | 'note';

export interface ListKindText {
  kind: ListKind;
  title: string;
  basis: string;
  empty: string;
  newList: string;
  name: string;
  add: string;
  done: string;
  fields: Array<[ListField, string]>;
}

export const LIST_KINDS: ListKindText[] = [
  {
    kind: 'collaborators',
    title: 'Potential collaborators',
    basis: 'People, businesses and groups to work with. Keep as many lists as needed.',
    empty: 'No collaborator lists yet.',
    newList: 'New collaborator list',
    name: 'Name',
    add: 'Add a collaborator',
    done: 'Contacted',
    fields: [
      ['about', 'What they do'],
      ['audience', 'Who they reach'],
      ['place', 'Where they are'],
      ['contact', 'Phone or email'],
      ['link', 'Link'],
      ['note', 'Note'],
    ],
  },
  {
    kind: 'events',
    title: 'Events of interest',
    basis: 'Events to attend, join or learn from. Keep as many lists as needed.',
    empty: 'No event lists yet.',
    newList: 'New event list',
    name: 'Event',
    add: 'Add an event',
    done: 'Looked into',
    fields: [
      ['held', 'When it is held'],
      ['place', 'Where'],
      ['attendance', 'Attendance'],
      ['audience', 'Who attends'],
      ['about', 'What it is'],
      ['contact', 'Organizer'],
      ['link', 'Link'],
      ['note', 'Note'],
    ],
  },
];

export function kindText(kind: ListKind): ListKindText {
  return LIST_KINDS.find((candidate) => candidate.kind === kind)!;
}

export function filledFields(item: WorkListItem, kind: ListKind): Array<[ListField, string, string]> {
  return kindText(kind)
    .fields.filter(([field]) => item[field] !== '')
    .map(([field, label]) => [field, label, item[field]]);
}

export function entryCount(total: number, kind: ListKind): string {
  const word = kind === 'events' ? 'event' : 'collaborator';
  return `${total} ${word}${total === 1 ? '' : 's'}`;
}

export interface Shelf {
  title: string;
  projects: ProjectSummary[];
}

export function libraryShelves(projects: ProjectSummary[]): Shelf[] {
  const saved = projects.filter((project) => project.archived);
  return [
    { title: 'Events', projects: saved.filter((project) => project.kind === 'event') },
    { title: 'Projects', projects: saved.filter((project) => project.kind === 'project') },
  ];
}

export const WORKSPACE_EXTRAS: Array<[WorkspaceExtra, string]> = [
  ['todos', 'To-dos'],
  ['reminders', 'Reminders'],
  ['events', 'Schedule'],
  ['journal', 'Journal'],
  ['contacts', 'Contacts'],
];

export function sentText(sent: WorkspaceCopy): string {
  const count = (total: number, word: string, plural = `${word}s`): string => `${total} ${total === 1 ? word : plural}`;
  const parts = [count(sent.projects, 'project'), count(sent.lists, 'list'), count(sent.pins, 'pinned item')];
  if (sent.todos > 0) parts.push(count(sent.todos, 'to-do'));
  if (sent.reminders > 0) parts.push(count(sent.reminders, 'reminder'));
  if (sent.events > 0) parts.push(count(sent.events, 'schedule event'));
  if (sent.journal > 0) parts.push(count(sent.journal, 'journal entry', 'journal entries'));
  if (sent.contacts > 0) parts.push(count(sent.contacts, 'contact'));
  return `${sent.to} received ${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}.`;
}

export function listGrid(list: Pick<WorkList, 'kind' | 'items'>): Grid {
  const text = kindText(list.kind);
  return {
    headers: [text.name, ...text.fields.map(([, label]) => label), text.done],
    rows: list.items.map((item) => [item.name, ...text.fields.map(([field]) => item[field]), item.doneAt === null ? 'No' : `Yes, ${centralDate(item.doneAt)}`]),
  };
}
