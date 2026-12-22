import { CROSSING, LINE_LENGTH, crossings, lettersIn, wordsOf, type CrosswordLine, type CrosswordRules } from './crossword';

const LEADS_ON = new Set(['a', 'an', 'the', 'of', 'to', 'in', 'on', 'at', 'for', 'by', 'and', 'or', 'but', 'my', 'your', 'our', 'their', 'his', 'her', 'its', "it's", 'is', 'are', 'was', 'i', "i'm", 'we', "we're", 'you', 'no', 'not', 'so', 'with', 'from', 'as', 'than', 'this', 'that', 'one', 'be', 'has', 'have', 'had', 'very']);
const COMFORTABLE = 14;

function breakCost(before: string): number {
  if (/\.\.\.$/.test(before)) return 0;
  if (/[.!?:]$/.test(before)) return 1;
  if (/,$/.test(before)) return 2;
  return LEADS_ON.has(before.replace(/[^a-z']/g, '')) ? 9 : 4;
}

function lineCost(line: string, starts: boolean): number {
  const over = Math.max(0, line.length - COMFORTABLE);
  const inside = [...line.slice(0, -1).matchAll(/[.!?](?= )/g)].length;
  return over * over * 0.35 + inside * 3 + (line.length < 3 && !starts ? 2 : 0);
}

function allowed(line: string, index: number, rules: CrosswordRules): boolean {
  if (line.length > LINE_LENGTH || !line.includes(CROSSING[index]!.toLowerCase())) return false;
  if (rules.maxLetters !== null && lettersIn(line) > rules.maxLetters) return false;
  const count = wordsOf(line).length;
  return (rules.minWords === null || count >= rules.minWords) && (rules.maxWords === null || count <= rules.maxWords);
}

export function centered(texts: string[]): CrosswordLine[] {
  let best: { lines: CrosswordLine[]; width: number } | null = null;
  for (let column = 0; column < LINE_LENGTH; column += 1) {
    const lines = texts.map((text, index) => {
      const options = crossings(text, index);
      return { text, at: options.reduce((near, at) => (Math.abs(at - column) < Math.abs(near - column) ? at : near), options[0] ?? -1) };
    });
    const left = Math.max(...lines.map((line) => line.at));
    const width = left + Math.max(...lines.map((line) => line.text.length - line.at));
    if (best === null || width < best.width) best = { lines, width };
  }
  return best!.lines;
}

export function fitText(text: string, rules: CrosswordRules): CrosswordLine[] | null {
  const words = text.toLowerCase().trim().split(/\s+/);
  const rows = CROSSING.length;
  const costs: number[][] = Array.from({ length: rows + 1 }, () => new Array<number>(words.length + 1).fill(Infinity));
  const from: number[][] = Array.from({ length: rows + 1 }, () => new Array<number>(words.length + 1).fill(-1));
  costs[0]![0] = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let start = row; start < words.length; start += 1) {
      const soFar = costs[row]![start]!;
      if (soFar === Infinity) continue;
      let line = '';
      for (let end = start; end < words.length; end += 1) {
        line = line === '' ? words[end]! : `${line} ${words[end]!}`;
        if (line.length > LINE_LENGTH) break;
        if (!allowed(line, row, rules)) continue;
        const cost = soFar + lineCost(line, start === 0) + (end === words.length - 1 ? 0 : breakCost(words[end]!));
        if (cost < costs[row + 1]![end + 1]!) {
          costs[row + 1]![end + 1] = cost;
          from[row + 1]![end + 1] = start;
        }
      }
    }
  }
  if (costs[rows]![words.length] === Infinity) return null;
  const texts: string[] = [];
  let end = words.length;
  for (let row = rows; row > 0; row -= 1) {
    const start = from[row]![end]!;
    texts.unshift(words.slice(start, end).join(' '));
    end = start;
  }
  return centered(texts);
}
