import { LIMITS, type PinInput } from '../../src/shared/api';

export interface GrabCell {
  header: string;
  value: string;
}

export interface GrabLine {
  text: string;
  size: number;
  bold: boolean;
}

export const TITLE_WITHIN = 5;

function larger(line: GrabLine, held: GrabLine | null): boolean {
  return held === null || line.size > held.size || (line.size === held.size && line.bold && !held.bold);
}

export function isFigure(text: string): boolean {
  return /[0-9]/.test(text) && !/[A-Za-z]{3,}/.test(text);
}

export function titleLine(lines: GrabLine[]): { words: number; figure: number } {
  let words = -1;
  let figure = -1;
  for (let index = 0; index < Math.min(lines.length, TITLE_WITHIN); index += 1) {
    const line = lines[index]!;
    if (isFigure(line.text)) {
      if (larger(line, figure === -1 ? null : lines[figure]!)) figure = index;
    } else if (larger(line, words === -1 ? null : lines[words]!)) words = index;
  }
  if (words === -1) return { words: figure, figure: -1 };
  return { words, figure: figure !== -1 && lines[figure]!.size > lines[words]!.size ? figure : -1 };
}

export type GrabSource =
  | { kind: 'row'; heading: string; rowHeader: string; cells: GrabCell[] }
  | { kind: 'pair'; heading: string; group: string; label: string; value: string }
  | { kind: 'card'; heading: string; title: string; lines: string[] }
  | { kind: 'sized'; heading: string; lines: GrabLine[] }
  | { kind: 'section'; title: string; lines: string[] };

export const GRAB_SELECTOR = 'tbody tr, dl > div, li, figure, article, .season-day.is-game[title], .use-bar, .reach-count, [class$="-card"], [class*="-card "], [class$="-entry"], [class*="-entry "], .plate';
export const GRAB_SKIP = '.masthead, nav, dialog, .phone-bar, .app-bar, .grab-bar, form';
export const GRAB_AREA = 'main, .stage';
export const GRAB_DRAWING = '.exportable, .traffic-chart, .spend-pairs, .run-grid, table, svg';
const ITEM_LONGEST = 600;

export function isItem(lines: string[]): boolean {
  return lines.length >= 2 && lines.join('').length <= ITEM_LONGEST;
}

export const GRAB_PROJECT_KEY = 'hp-grab-project';

export function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:·]+$/, '')}…`;
}

export function hash(text: string): string {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value.toString(16).padStart(8, '0');
}

function sentences(parts: string[]): string {
  return parts
    .map(clean)
    .filter((part) => part !== '')
    .map((part) => (/[.!?…]$/.test(part) ? part : `${part}.`))
    .join(' ');
}

function under(heading: string, title: string): string {
  const top = clean(heading);
  const own = clean(title);
  return own === '' || top === '' || top === own ? own : `${top}: ${own}`;
}

export function grabText(source: GrabSource): { title: string; detail: string } {
  if (source.kind === 'row') {
    const cells = source.cells.map((cell) => ({ header: clean(cell.header), value: clean(cell.value) })).filter((cell) => cell.value !== '');
    const title = clean(source.rowHeader) !== '' ? source.rowHeader : (cells[0]?.value ?? '');
    return { title: under(source.heading, title), detail: sentences(cells.filter((cell) => cell.value !== clean(title)).map((cell) => (cell.header === '' ? cell.value : `${cell.header}: ${cell.value}`))) };
  }
  if (source.kind === 'pair') return { title: under(source.group, `${clean(source.label)}: ${clean(source.value)}`), detail: sentences([source.heading]) };
  if (source.kind === 'card') return { title: clean(source.title), detail: sentences([source.heading === source.title ? '' : source.heading, ...source.lines.filter((line) => clean(line) !== clean(source.title))]) };
  if (source.kind === 'sized') {
    const { words, figure } = titleLine(source.lines);
    if (words === -1) return { title: '', detail: '' };
    const title = figure === -1 ? clean(source.lines[words]!.text) : `${clean(source.lines[words]!.text)}: ${clean(source.lines[figure]!.text)}`;
    return { title, detail: sentences([source.heading, ...source.lines.filter((_, index) => index !== words && index !== figure).map((line) => line.text)]) };
  }
  return { title: clean(source.title), detail: sentences(source.lines.filter((line) => clean(line) !== clean(source.title))) };
}

export function grabbed(source: GrabSource, path: string): PinInput | null {
  const { title, detail } = grabText(source);
  if (title === '' || title === ':' || !/[\p{L}\p{N}]/u.test(title) || !path.startsWith('/') || path.startsWith('//')) return null;
  return { itemKey: `grab:${hash(`${path}|${title}`)}`, title: clip(title, LIMITS.title), detail: clip(detail, LIMITS.detail), path: path.slice(0, LIMITS.path) };
}
