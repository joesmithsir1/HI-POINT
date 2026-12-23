import { wrapLines } from './wrap';

export interface KeyEntry {
  color: string | null;
  text: string;
}

export const COLUMNS = 3;
const KEY_LETTERS = 36;
export const KEY_LINE = 24;
const KEY_GAP = 10;

export interface PlacedKey extends KeyEntry {
  column: number;
  down: number;
  lines: string[];
}

export function placeKey(key: KeyEntry[]): { entries: PlacedKey[]; tall: number } {
  const entries: PlacedKey[] = [];
  let tall = 0;
  for (let start = 0; start < key.length; start += COLUMNS) {
    const row = key.slice(start, start + COLUMNS).map((entry, column) => ({ ...entry, column, down: tall, lines: wrapLines(entry.text, KEY_LETTERS) }));
    entries.push(...row);
    tall += Math.max(...row.map((entry) => entry.lines.length)) * KEY_LINE + KEY_GAP;
  }
  return { entries, tall };
}
