import type { CrosswordBoard } from '../../src/shared/api';
import { CROSSING, LINE_LENGTH, crossings, placed, type CrosswordLine, type CrosswordProblem, type CrosswordRules } from '../../src/shared/crossword';

export const WALL_SECONDS = 15;
export const WALL_PATH = (id: number): string => `/crossword-wall/${id}`;

export const ENDLESS_WALL = '/crossword-wall/endless';

export const BLANK_LINES: CrosswordLine[] = [...CROSSING].map(() => ({ text: '', at: -1 }));

export function edited(lines: CrosswordLine[], index: number, text: string): CrosswordLine[] {
  const typed = text.slice(0, LINE_LENGTH);
  return lines.map((line, at) => (at === index ? { text: typed, at: placed(typed, index, line.at) } : line));
}

export function shifted(lines: CrosswordLine[], index: number, step: 1 | -1): CrosswordLine[] {
  const options = crossings(lines[index]!.text, index);
  if (options.length < 2) return lines;
  const now = Math.max(0, options.indexOf(lines[index]!.at));
  const next = options[(now + step + options.length) % options.length]!;
  return lines.map((line, at) => (at === index ? { ...line, at: next } : line));
}

export function crossingNote(line: CrosswordLine, index: number): string {
  const options = crossings(line.text, index);
  if (line.text.trim() === '' || options.length < 2) return '';
  return `Crosses on ${CROSSING[index]} number ${options.indexOf(line.at) + 1} of ${options.length}`;
}

export function problemsFor(problems: CrosswordProblem[], index: number | null): string[] {
  return problems.filter((problem) => problem.line === index).map((problem) => problem.message);
}

export function filled(lines: CrosswordLine[]): number {
  return lines.filter((line) => line.text.trim() !== '').length;
}

export function wallBoard(boards: CrosswordBoard[], tick: number): CrosswordBoard | null {
  return boards.length === 0 ? null : boards[tick % boards.length]!;
}

export const LETTER_CHOICES: Array<number | null> = [null, ...Array.from({ length: LINE_LENGTH - 2 }, (_, index) => index + 3)];
export const WORD_CHOICES: Array<number | null> = [null, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function choiceText(value: number | null): string {
  return value === null ? 'Any' : String(value);
}

export function ruleProblem(rules: CrosswordRules, title: string): string {
  if (title.trim() === '') return 'Give the game a name.';
  if (rules.minWords !== null && rules.maxWords !== null && rules.minWords > rules.maxWords) return 'The fewest words cannot be more than the most words.';
  return '';
}
