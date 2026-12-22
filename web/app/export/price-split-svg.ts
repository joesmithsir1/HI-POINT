import { wrapLines } from './wrap';
import { xmlText } from './xml';

export const SPLIT_WIDE = 1200;
const FONT = 'font-family="Arial, Helvetica, sans-serif"';
const LEFT = 60;
const LINE = 34;
const BAR_TALL = 56;

export function splitHeight(title: string, note: string): number {
  return 360 + (wrapLines(title, 64).length - 1) * LINE + (wrapLines(note, 105).length - 1) * 26;
}

export function priceSplitSvg(title: string, note: string, parts: Array<{ label: string; value: number; color: string }>): string {
  const titleLines = wrapLines(title, 64);
  const noteLines = wrapLines(note, 105);
  const BAR_TOP = 70 + titleLines.length * LINE + noteLines.length * 26 + 20;
  const tall = splitHeight(title, note);
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const room = SPLIT_WIDE - LEFT * 2;
  let x = LEFT;
  const bars = parts
    .filter((part) => part.value > 0)
    .map((part) => {
      const wide = total === 0 ? 0 : (part.value / total) * room;
      const bar = `<rect x="${x.toFixed(1)}" y="${BAR_TOP}" width="${Math.max(wide - 3, 2).toFixed(1)}" height="${BAR_TALL}" fill="${part.color}"/>`;
      x += wide;
      return bar;
    })
    .join('');
  const third = room / parts.length;
  const key = parts
    .map(
      (part, index) =>
        `<rect x="${(LEFT + index * third).toFixed(1)}" y="${BAR_TOP + BAR_TALL + 54}" width="18" height="18" fill="${part.color}"/><text x="${(LEFT + index * third + 28).toFixed(1)}" y="${BAR_TOP + BAR_TALL + 70}" ${FONT} font-size="20" fill="#474747">${xmlText(part.label)}</text><text x="${(LEFT + index * third + 28).toFixed(1)}" y="${BAR_TOP + BAR_TALL + 112}" ${FONT} font-size="34" font-weight="bold" fill="#0a0a0a">${part.value} of ${total}</text>`,
    )
    .join('');
  const head = [
    ...titleLines.map((line, index) => `<text x="${LEFT}" y="${62 + index * LINE}" ${FONT} font-size="30" font-weight="bold" fill="#0a0a0a">${xmlText(line)}</text>`),
    ...noteLines.map((line, index) => `<text x="${LEFT}" y="${62 + titleLines.length * LINE + 8 + index * 26}" ${FONT} font-size="19" fill="#474747">${xmlText(line)}</text>`),
  ].join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SPLIT_WIDE}" height="${tall}" viewBox="0 0 ${SPLIT_WIDE} ${tall}"><rect width="${SPLIT_WIDE}" height="${tall}" fill="#ffffff"/>${head}${bars}${key}</svg>`;
}
