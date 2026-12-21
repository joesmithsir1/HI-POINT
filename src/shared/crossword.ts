export const CROSSING = 'HIPOINTE';
export const LINE_LENGTH = 20;
export const PLAYER_LENGTH = 40;
export const RHYME_SCHEMES = ['none', 'pairs', 'alternate', 'all'] as const;
export type RhymeScheme = (typeof RHYME_SCHEMES)[number];

export interface CrosswordRules {
  maxLetters: number | null;
  minWords: number | null;
  maxWords: number | null;
  noRepeatWords: boolean;
  noRepeatLetters: boolean;
  rhyme: RhymeScheme;
}

export interface CrosswordLine {
  text: string;
  at: number;
}

export interface CrosswordProblem {
  line: number | null;
  message: string;
}

export interface WordLookups {
  blocked: (word: string) => boolean;
  rhyme: (word: string) => string | null;
}

export const OPEN_RULES: CrosswordRules = { maxLetters: null, minWords: null, maxWords: null, noRepeatWords: false, noRepeatLetters: false, rhyme: 'none' };

export const RHYME_LABEL: Record<RhymeScheme, string> = {
  none: 'No rhyme',
  pairs: 'Lines rhyme in pairs: 1 and 2, 3 and 4, 5 and 6, 7 and 8',
  alternate: 'Every other line rhymes: 1 and 3, 2 and 4, 5 and 7, 6 and 8',
  all: 'Every line ends on the same rhyme',
};

const ALLOWED = /^[a-z0-9 .,'!?&:-]*$/;
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i', '+': 't' };

export function clean(text: string): string {
  return text.replace(/[\u2018\u2019]/g, "'").toLowerCase();
}

export function wordsOf(text: string): string[] {
  return clean(text)
    .split(/\s+/)
    .map((word) => word.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''))
    .filter((word) => word !== '');
}

export function lettersIn(text: string): number {
  return (clean(text).match(/[a-z0-9]/g) ?? []).length;
}

export function crossings(text: string, index: number): number[] {
  const letter = CROSSING[index]!.toLowerCase();
  return [...clean(text)].flatMap((character, at) => (character === letter ? [at] : []));
}

export function placed(text: string, index: number, at: number): number {
  const options = crossings(text, index);
  return options.includes(at) ? at : (options[0] ?? -1);
}

export interface Row {
  cells: string[];
  offset: number;
  at: number;
}

export function layout(lines: CrosswordLine[]): { rows: Row[]; column: number; width: number } {
  const column = Math.max(0, ...lines.map((line) => line.at));
  const rows = lines.map((line) => ({ cells: [...clean(line.text)], offset: line.at < 0 ? 0 : column - line.at, at: line.at }));
  const width = Math.max(column + 1, ...rows.map((row) => row.offset + row.cells.length));
  return { rows, column, width };
}

function normalized(word: string): string {
  return [...word].map((character) => LEET[character] ?? character).join('').replace(/[^a-z]/g, '');
}

function stems(word: string, known: boolean): string[] {
  const found: string[] = [];
  if (word.endsWith('s') && !word.slice(0, -1).endsWith('s')) found.push(word.slice(0, -1));
  if (!known) for (const ending of ['es', 'ed', 'er', 'ers', 'ing', 'in', 'y', 'z']) if (word.endsWith(ending)) found.push(word.slice(0, -ending.length));
  return found.filter((stem) => stem.length > 2);
}

export function blockedWords(text: string, words: WordLookups): string[] {
  const tokens = clean(text).split(/[\s.,'!?&:-]+/).filter((token) => token !== '');
  const candidates = tokens.map(normalized).filter((word) => word !== '');
  const spelled: string[] = [];
  let run = '';
  for (const token of tokens) {
    const word = normalized(token);
    if (word.length === 1) run += word;
    else {
      if (run.length > 1) spelled.push(run);
      run = '';
    }
  }
  if (run.length > 1) spelled.push(run);
  candidates.push(normalized(clean(text).replace(/[\s.,'!?&:-]+/g, '')));
  return [...new Set([...candidates, ...spelled])].filter((word) => words.blocked(word) || stems(word, words.rhyme(word) !== null).some((stem) => words.blocked(stem)));
}

function endWord(text: string): string {
  return wordsOf(text).at(-1) ?? '';
}

function rhymePairs(scheme: RhymeScheme): Array<[number, number]> {
  if (scheme === 'pairs') return [[0, 1], [2, 3], [4, 5], [6, 7]];
  if (scheme === 'alternate') return [[0, 2], [1, 3], [4, 6], [5, 7]];
  if (scheme === 'all') return [1, 2, 3, 4, 5, 6, 7].map((line): [number, number] => [0, line]);
  return [];
}

export function lineName(index: number): string {
  return `Line ${index + 1} (${CROSSING[index]})`;
}

export function checkBoard(lines: CrosswordLine[], rules: CrosswordRules, player: string, words: WordLookups): CrosswordProblem[] {
  const problems: CrosswordProblem[] = [];
  if (lines.length !== CROSSING.length) return [{ line: null, message: `The board needs ${CROSSING.length} lines, one for each letter of HIPOINTE.` }];
  const seen = new Map<string, number>();
  lines.forEach((line, index) => {
    const text = clean(line.text);
    const name = lineName(index);
    if (text.trim() === '') return problems.push({ line: index, message: `${name} is empty.` });
    if (text.length > LINE_LENGTH) problems.push({ line: index, message: `${name} is longer than ${LINE_LENGTH} squares.` });
    if (!ALLOWED.test(text)) problems.push({ line: index, message: `${name} can use letters, numbers, spaces and . , ' ! ? & : - only.` });
    if (text[line.at] !== CROSSING[index]!.toLowerCase()) problems.push({ line: index, message: `${name} must cross HIPOINTE on a letter ${CROSSING[index]}.` });
    const lineWords = wordsOf(text);
    const letters = lettersIn(text);
    if (rules.maxLetters !== null && letters > rules.maxLetters) problems.push({ line: index, message: `${name} has ${letters} letters. The most allowed is ${rules.maxLetters}.` });
    if (rules.minWords !== null && lineWords.length < rules.minWords) problems.push({ line: index, message: `${name} has ${lineWords.length} ${lineWords.length === 1 ? 'word' : 'words'}. At least ${rules.minWords} needed.` });
    if (rules.maxWords !== null && lineWords.length > rules.maxWords) problems.push({ line: index, message: `${name} has ${lineWords.length} words. The most allowed is ${rules.maxWords}.` });
    if (rules.noRepeatLetters) {
      const twice = lineWords.filter((word) => new Set(word).size !== word.length);
      if (twice.length > 0) problems.push({ line: index, message: `${name}: ${twice.map((word) => `"${word}"`).join(', ')} ${twice.length === 1 ? 'uses' : 'use'} a letter twice.` });
    }
    if (rules.noRepeatWords)
      for (const word of lineWords) {
        const first = seen.get(word);
        if (first !== undefined && first !== index) problems.push({ line: index, message: `${name} repeats "${word}" from ${lineName(first).toLowerCase()}.` });
        else if (first === index) problems.push({ line: index, message: `${name} uses "${word}" twice.` });
        else seen.set(word, index);
      }
    if (blockedWords(text, words).length > 0) problems.push({ line: index, message: `${name} has a word that is not allowed.` });
  });
  if (blockedWords(player, words).length > 0) problems.push({ line: null, message: 'The name has a word that is not allowed.' });
  if (clean(player).length > PLAYER_LENGTH) problems.push({ line: null, message: `The name is longer than ${PLAYER_LENGTH} characters.` });
  for (const [first, second] of rhymePairs(rules.rhyme)) {
    const [a, b] = [endWord(lines[first]!.text), endWord(lines[second]!.text)];
    if (a === '' || b === '') continue;
    const [soundA, soundB] = [words.rhyme(a), words.rhyme(b)];
    if (soundA === null || soundB === null) {
      problems.push({ line: soundA === null ? first : second, message: `"${soundA === null ? a : b}" is not in the rhyming dictionary, so ${lineName(soundA === null ? first : second).toLowerCase()} cannot be checked for a rhyme.` });
      continue;
    }
    if (a === b) problems.push({ line: second, message: `${lineName(second)} ends on "${b}", the same word as ${lineName(first).toLowerCase()}. A rhyme needs a different word.` });
    else if (soundA !== soundB) problems.push({ line: second, message: `"${b}" at the end of ${lineName(second).toLowerCase()} does not rhyme with "${a}" at the end of ${lineName(first).toLowerCase()}.` });
  }
  return problems;
}

export function rulesOf(value: unknown): CrosswordRules | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const count = (entry: unknown, low: number, high: number): number | null | undefined =>
    entry === null ? null : typeof entry === 'number' && Number.isInteger(entry) && entry >= low && entry <= high ? entry : undefined;
  const maxLetters = count(input.maxLetters, 1, LINE_LENGTH);
  const minWords = count(input.minWords, 1, 10);
  const maxWords = count(input.maxWords, 1, 10);
  const rhyme = RHYME_SCHEMES.find((scheme) => scheme === input.rhyme);
  if (maxLetters === undefined || minWords === undefined || maxWords === undefined || rhyme === undefined) return null;
  if (typeof input.noRepeatWords !== 'boolean' || typeof input.noRepeatLetters !== 'boolean') return null;
  if (minWords !== null && maxWords !== null && minWords > maxWords) return null;
  return { maxLetters, minWords, maxWords, noRepeatWords: input.noRepeatWords, noRepeatLetters: input.noRepeatLetters, rhyme };
}

export function linesOf(value: unknown): CrosswordLine[] | null {
  if (!Array.isArray(value) || value.length !== CROSSING.length) return null;
  const lines = value.map((entry): CrosswordLine | null => {
    if (typeof entry !== 'object' || entry === null) return null;
    const { text, at } = entry as Record<string, unknown>;
    if (typeof text !== 'string' || text.length > LINE_LENGTH * 2 || typeof at !== 'number' || !Number.isInteger(at) || at < -1 || at >= LINE_LENGTH * 2) return null;
    return { text, at };
  });
  return lines.includes(null) ? null : (lines as CrosswordLine[]);
}

export function rulesSummary(rules: CrosswordRules): string[] {
  const words =
    rules.minWords !== null && rules.maxWords !== null
      ? rules.minWords === rules.maxWords
        ? `${rules.minWords} ${rules.minWords === 1 ? 'word' : 'words'} on each line`
        : `${rules.minWords} to ${rules.maxWords} words on each line`
      : rules.minWords !== null
        ? `At least ${rules.minWords} ${rules.minWords === 1 ? 'word' : 'words'} on each line`
        : rules.maxWords !== null
          ? `At most ${rules.maxWords} ${rules.maxWords === 1 ? 'word' : 'words'} on each line`
          : '';
  return [
    rules.maxLetters === null ? '' : `At most ${rules.maxLetters} letters on each line`,
    words,
    rules.noRepeatWords ? 'No word used twice' : '',
    rules.noRepeatLetters ? 'No word uses a letter twice' : '',
    rules.rhyme === 'none' ? '' : RHYME_LABEL[rules.rhyme],
  ].filter((part) => part !== '');
}
