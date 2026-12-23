import type { Picture } from './share';
import { COLUMNS, KEY_LINE, placeKey, type KeyEntry } from './map-key';
import { wrapLines } from './wrap';
import { xmlText } from './xml';

const KEPT = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'text-anchor',
  'dominant-baseline',
  'paint-order',
  'display',
  'visibility',
  'transform',
];
const WIDE = 1400;
const SIDE = 40;
const FONT = 'font-family="Arial, Helvetica, sans-serif"';

function inline(source: Element, copy: Element): void {
  const style = getComputedStyle(source);
  for (const name of KEPT) {
    const value = style.getPropertyValue(name).trim();
    if (value !== '' && !(name === 'transform' && value === 'none')) copy.setAttribute(name, value);
  }
  copy.removeAttribute('class');
  for (let index = 0; index < source.children.length; index += 1) inline(source.children[index]!, copy.children[index]!);
}

export function pictureOfSvg(svg: SVGSVGElement, title: string, note: string, key: KeyEntry[] = []): Picture {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  inline(svg, copy);
  const box = svg.viewBox.baseVal;
  const tall = Math.round((WIDE * box.height) / box.width);
  const page = getComputedStyle(document.documentElement);
  const ground = page.getPropertyValue('--surface').trim() || '#ffffff';
  const ink = page.getPropertyValue('--text').trim() || '#0a0a0a';
  const muted = page.getPropertyValue('--text-secondary').trim() || '#474747';
  const titleLines = wrapLines(title, 72);
  const noteLines = wrapLines(note, 120);
  let y = 30;
  const head = [
    ...titleLines.map((line) => {
      y += 40;
      return `<text x="${SIDE}" y="${y}" ${FONT} font-size="32" font-weight="bold" fill="${ink}">${xmlText(line)}</text>`;
    }),
    ...noteLines.map((line, index) => {
      y += index === 0 ? 38 : 26;
      return `<text x="${SIDE}" y="${y}" ${FONT} font-size="20" fill="${muted}">${xmlText(line)}</text>`;
    }),
  ].join('');
  const top = y + 28;
  copy.setAttribute('x', '0');
  copy.setAttribute('y', String(top));
  copy.setAttribute('width', String(WIDE));
  copy.setAttribute('height', String(tall));
  copy.setAttribute('viewBox', `${box.x} ${box.y} ${box.width} ${box.height}`);
  copy.removeAttribute('style');
  const keyTop = top + tall + 40;
  const placed = placeKey(key);
  const keyMarks = placed.entries
    .map((entry) => {
      const x = SIDE + entry.column * ((WIDE - SIDE * 2) / COLUMNS);
      const at = keyTop + entry.down;
      const swatch = entry.color === null ? '' : `<rect x="${x}" y="${at - 16}" width="20" height="20" fill="${entry.color}" stroke="${muted}" stroke-width="1"/>`;
      const words = entry.lines.map((line, index) => `<text x="${x + (entry.color === null ? 0 : 30)}" y="${at + index * KEY_LINE}" ${FONT} font-size="19" fill="${ink}">${xmlText(line)}</text>`);
      return `${swatch}${words.join('')}`;
    })
    .join('');
  const height = top + tall + (key.length === 0 ? 24 : 40 + placed.tall);
  const body = new XMLSerializer().serializeToString(copy);
  return {
    title,
    width: WIDE,
    height,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDE}" height="${height}" viewBox="0 0 ${WIDE} ${height}"><rect width="${WIDE}" height="${height}" fill="${ground}"/>${head}${body}${keyMarks}</svg>`,
  };
}
