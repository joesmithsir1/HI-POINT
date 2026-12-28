import type { Project } from '../../../src/shared/api';
import { blankSection } from '../../../src/shared/project-shape';
import { centralDate, centralIsoDate } from '../../shared/central-time';
import { longDate } from '../dates';
import { lineCents, priceText, shoppingSummary, shoppingTotals } from '../outside';
import { budgetSummary, budgetTotals, KIND_LABEL, STATUS_LABEL, timelineEntries, timelineSummary } from '../planning';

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

export interface OutlineTable {
  heading: string;
  summary: string;
  header: string[];
  shares: number[];
  rows: string[][];
  muted: boolean[];
}

export interface OutlinePicture {
  title: string;
  width: number;
  height: number;
  data: Uint8Array;
}

export function jpegSize(data: Uint8Array): { width: number; height: number } | null {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return null;
  let at = 2;
  while (at + 9 < data.length) {
    if (data[at] !== 0xff) return null;
    const marker = data[at + 1]!;
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    const length = (data[at + 2]! << 8) | data[at + 3]!;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const height = (data[at + 5]! << 8) | data[at + 6]!;
      const width = (data[at + 7]! << 8) | data[at + 8]!;
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (length < 2) return null;
    at += 2 + length;
  }
  return null;
}

export function fitInside(width: number, height: number, room: { wide: number; tall: number }): { wide: number; tall: number } {
  const scale = Math.min(room.wide / width, room.tall / height);
  return { wide: width * scale, tall: height * scale };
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
  tables: OutlineTable[];
  pictures: OutlinePicture[];
  people: OutlinePerson[];
}

export function paragraphsOf(text: string): string[] {
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => paragraph.replace(/\s*\r?\n\s*/g, ' ').trim())
    .filter((paragraph) => paragraph !== '');
}

export function widthsOf(shares: number[], whole: number): number[] {
  const widths = shares.map((share) => Math.floor(share * whole));
  widths[widths.length - 1] = whole - widths.slice(0, -1).reduce((sum, width) => sum + width, 0);
  return widths;
}

function planningTables(project: Project, now: number): OutlineTable[] {
  const today = centralIsoDate(now);
  const tables: OutlineTable[] = [];
  const entries = timelineEntries(project, today);
  if (entries.length > 0) {
    tables.push({
      heading: 'Timeline',
      summary: timelineSummary(entries, today),
      header: ['Date', 'What', 'Kind', 'Who', 'Status'],
      shares: [0.2, 0.38, 0.14, 0.14, 0.14],
      rows: entries.map((entry) => [longDate(entry.onDate), entry.title, KIND_LABEL[entry.kind], entry.who, entry.kind === 'event' ? '' : entry.done ? 'Done' : entry.late ? 'Late' : 'Open']),
      muted: entries.map((entry) => entry.done),
    });
  }
  if (project.shopping.length > 0) {
    tables.push({
      heading: 'Shopping list',
      summary: shoppingSummary(shoppingTotals(project.shopping)),
      header: ['Item', 'How many', 'Price each', 'Total', 'Status'],
      shares: [0.4, 0.12, 0.16, 0.16, 0.16],
      rows: project.shopping.map((item) => {
        const line = lineCents(item);
        return [item.name, String(item.quantity), item.priceCents === null ? 'No price' : priceText(item.priceCents), line === null ? '' : priceText(line), item.boughtAt === null ? 'To buy' : `Bought ${centralDate(item.boughtAt)}`];
      }),
      muted: project.shopping.map((item) => item.boughtAt !== null),
    });
  }
  if (project.costs.length > 0 || project.budgetCents !== null) {
    const totals = budgetTotals(project);
    const spent = shoppingTotals(project.shopping).spentCents;
    tables.push({
      heading: 'Budget',
      summary: budgetSummary(totals),
      header: ['Cost', 'Amount', 'Status'],
      shares: [0.56, 0.2, 0.24],
      rows: [
        ...(totals.shoppingCents > 0 ? [['Shopping list', priceText(totals.shoppingCents), `${priceText(spent)} paid`]] : []),
        ...project.costs.map((cost) => [cost.name, priceText(cost.amountCents), cost.paidAt === null ? 'To pay' : `Paid ${centralDate(cost.paidAt)}`]),
      ],
      muted: [...(totals.shoppingCents > 0 ? [totals.shoppingCents === spent] : []), ...project.costs.map((cost) => cost.paidAt !== null)],
    });
  }
  return tables;
}

export function projectOutline(project: Project, now: number, pictures: OutlinePicture[] = []): Outline {
  const open = project.tasks.filter((task) => task.doneAt === null);
  const done = project.tasks.filter((task) => task.doneAt !== null);
  return {
    title: project.title,
    kindLine: `${project.kind === 'event' ? 'Event' : 'Project'}${project.eventDate === '' ? '' : `, ${longDate(project.eventDate)}`}`,
    goal: paragraphsOf(project.goal),
    preparedBy: project.members.map((member) => member.name).join(', '),
    preparedOn: centralDate(now),
    sections: project.sections.filter((section) => section.body.trim() !== blankSection(section.heading)).map((section) => ({ heading: section.heading, paragraphs: paragraphsOf(section.body) })).filter((section) => section.paragraphs.length > 0),
    facts: project.materialList.map((item) => ({ title: item.title, detail: item.detail, note: item.note.trim() })),
    tasks: [...open, ...done].map((task) => ({
      text: task.text,
      who: task.ownerName,
      due: task.dueOn === '' ? '' : longDate(task.dueOn),
      status: task.doneAt === null ? STATUS_LABEL[task.status] : `Done ${centralDate(task.doneAt)}`,
      done: task.doneAt !== null,
    })),
    taskSummary: `${done.length} of ${project.tasks.length} done`,
    tables: planningTables(project, now),
    pictures,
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
