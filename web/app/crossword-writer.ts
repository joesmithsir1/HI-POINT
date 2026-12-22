import { CROSSING, OPEN_RULES, checkBoard, wordsOf, type CrosswordLine, type CrosswordRules } from '../../src/shared/crossword';
import { centered } from '../../src/shared/crossword-fit';
import { ANY_ENDINGS, COUPLETS, KINDS, WHOLE_JOKES } from './crossword-jokes';

export const REMEMBERED = 400;
const TRIES = 300;
const WHOLE_SHARE = 0.03;

export type WriterKind = 'any' | 'rhyme' | (typeof KINDS)[number]['id'];

export const WRITER_KINDS: Array<{ id: WriterKind; label: string }> = [{ id: 'any', label: 'Surprise me' }, ...KINDS.map(({ id, label }) => ({ id, label })), { id: 'rhyme', label: 'Rhyming' }];

const pick = <T>(list: T[], random: () => number): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;
const split = (text: string): string[] => text.split(' / ');

function poem(random: () => number): string[] {
  for (;;) {
    const lines = COUPLETS.flatMap((bank) => pick(bank, random));
    if (new Set(lines.map((line) => wordsOf(line).at(-1))).size === lines.length) return lines;
  }
}

function joke(kind: WriterKind, random: () => number): string[] {
  if (kind === 'any' && random() < WHOLE_SHARE) return split(pick(WHOLE_JOKES, random));
  const group = kind === 'any' ? pick(KINDS, random) : (KINDS.find((each) => each.id === kind) ?? KINDS[0]!);
  return [...split(pick(group.setups, random)), ...split(pick([...group.endings, ...ANY_ENDINGS], random))];
}

const CHECKED_AS_WRITTEN = { blocked: () => false, rhyme: () => null };

export function canWrite(rules: CrosswordRules): boolean {
  return rules.rhyme === 'none' || rules.rhyme === 'pairs';
}

export interface Written {
  key: string;
  lines: CrosswordLine[];
}

export function writeBoard(kind: WriterKind, rules: CrosswordRules = OPEN_RULES, seen: string[] = [], random: () => number = Math.random): Written | null {
  if (!canWrite(rules)) return null;
  const rhyming = rules.rhyme === 'pairs' || kind === 'rhyme';
  let repeat: Written | null = null;
  for (let turn = 0; turn < TRIES; turn += 1) {
    const texts = rhyming ? poem(random) : joke(kind, random);
    const lines = centered(texts);
    if (checkBoard(lines, { ...rules, rhyme: 'none' }, '', CHECKED_AS_WRITTEN).length > 0) continue;
    const written = { key: texts.join(' / '), lines };
    if (!seen.includes(written.key)) return written;
    repeat ??= written;
  }
  return repeat;
}

export function remember(seen: string[], key: string): string[] {
  return [...seen.filter((entry) => entry !== key), key].slice(-REMEMBERED);
}

export function cellDelay(lines: CrosswordLine[], row: number, at: number): number {
  const before = lines.slice(0, row).reduce((total, line) => total + line.text.length + 2, 0);
  return (CROSSING.length + before + at) * 26;
}
