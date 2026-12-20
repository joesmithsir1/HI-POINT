import type { Project } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { longDate } from '../dates';

export interface OutlineSection {
  heading: string;
  paragraphs: string[];
}

export interface OutlineFact {
  title: string;
  detail: string;
  note: string;
}

export interface OutlineTask {
  text: string;
  who: string;
  due: string;
  status: string;
  done: boolean;
}

export interface OutlinePerson {
  name: string;
  role: string;
  organization: string;
  contact: string;
}

export interface Outline {
  title: string;
  kindLine: string;
  goal: string[];
  preparedBy: string;
  preparedOn: string;
  sections: OutlineSection[];
  facts: OutlineFact[];
  tasks: OutlineTask[];
  taskSummary: string;
  people: OutlinePerson[];
}

export function paragraphsOf(text: string): string[] {
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => paragraph.replace(/\s*\r?\n\s*/g, ' ').trim())
    .filter((paragraph) => paragraph !== '');
}

export function projectOutline(project: Project, now: number): Outline {
  const open = project.tasks.filter((task) => task.doneAt === null);
  const done = project.tasks.filter((task) => task.doneAt !== null);
  return {
    title: project.title,
    kindLine: `${project.kind === 'event' ? 'Event' : 'Project'}${project.eventDate === '' ? '' : `, ${longDate(project.eventDate)}`}`,
    goal: paragraphsOf(project.goal),
    preparedBy: project.members.map((member) => member.name).join(', '),
    preparedOn: centralDate(now),
    sections: project.sections.map((section) => ({ heading: section.heading, paragraphs: paragraphsOf(section.body) })).filter((section) => section.paragraphs.length > 0),
    facts: project.materialList.map((item) => ({ title: item.title, detail: item.detail, note: item.note.trim() })),
    tasks: [...open, ...done].map((task) => ({
      text: task.text,
      who: task.ownerName,
      due: task.dueOn === '' ? '' : longDate(task.dueOn),
      status: task.doneAt === null ? 'Open' : `Done ${centralDate(task.doneAt)}`,
      done: task.doneAt !== null,
    })),
    taskSummary: `${done.length} of ${project.tasks.length} done`,
    people: [
      ...project.members.map((member) => ({ name: member.name, role: member.isOwner ? 'Project owner' : 'Project member', organization: '', contact: '' })),
      ...project.partners.map((partner) => ({ name: partner.name, role: partner.role, organization: partner.organization, contact: partner.contact })),
    ],
  };
}

function cleanName(title: string, longest: number): string {
  return title
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, longest)
    .trim();
}

export function fileName(title: string, kind: string, extension: string): string {
  const clean = cleanName(title, 80);
  return `${clean === '' ? 'Project' : clean} - ${kind}.${extension}`;
}

export function plainFileName(title: string, extension: string): string {
  const clean = cleanName(title, 140);
  return `${clean === '' ? 'Hi-Pointe Cannabis' : clean}.${extension}`;
}

function splitWithin(text: string, room: number, forced: boolean): [head: string, rest: string] {
  if (text.length <= room) return [text, ''];
  let end = 0;
  for (const match of text.matchAll(/[.!?]+["')\]]*\s+/g)) {
    if (match.index + match[0].length > room) break;
    end = match.index + match[0].length;
  }
  if (end === 0 && forced) {
    const space = text.lastIndexOf(' ', room);
    end = space > 0 ? space + 1 : room;
  }
  return [text.slice(0, end).trim(), text.slice(end).trim()];
}

export function pages(paragraphs: string[], limit: number, most: number): string[][] {
  const result: string[][] = [];
  let page: string[] = [];
  let used = 0;
  const turn = (): void => {
    if (page.length > 0) result.push(page);
    page = [];
    used = 0;
  };
  for (const paragraph of paragraphs) {
    let rest = paragraph;
    while (rest !== '') {
      if (page.length >= most) turn();
      const [head, tail] = splitWithin(rest, limit - used, page.length === 0);
      if (head === '') {
        turn();
        continue;
      }
      page.push(head);
      used += head.length;
      rest = tail;
      if (rest !== '') turn();
    }
  }
  turn();
  return result;
}

export function wrappedLines(text: string, perLine: number): number {
  return text === '' ? 0 : Math.ceil(text.length / perLine);
}

export function packed<T>(items: T[], heightOf: (item: T) => number, room: number): T[][] {
  const result: T[][] = [];
  let group: T[] = [];
  let used = 0;
  for (const item of items) {
    const height = heightOf(item);
    if (group.length > 0 && used + height > room) {
      result.push(group);
      group = [];
      used = 0;
    }
    group.push(item);
    used += height;
  }
  if (group.length > 0) result.push(group);
  return result;
}

export function inGroups<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size) result.push(items.slice(start, start + size));
  return result;
}
