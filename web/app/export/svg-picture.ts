import type { Picture } from './share';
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
];
const WIDE = 1400;
const SIDE = 40;
const FONT = 'font-family="Arial, Helvetica, sans-serif"';

export interface KeyEntry {
  color: string | null;
  text: string;
}

function inline(source: Element, copy: Element): void {
  const style = getComputedStyle(source);
  for (const name of KEPT) {
    const value = style.getPropertyValue(name).trim();
    if (value !== '') copy.setAttribute(name, value);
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
  const columns = 3;
  const keyTop = top + tall + 40;
  const rows = Math.ceil(key.length / columns);
  const keyMarks = key
    .map((entry, index) => {
      const x = SIDE + (index % columns) * ((WIDE - SIDE * 2) / columns);
      const at = keyTop + Math.floor(index / columns) * 34;
      const swatch = entry.color === null ? '' : `<rect x="${x}" y="${at - 16}" width="20" height="20" fill="${entry.color}" stroke="${muted}" stroke-width="1"/>`;
      return `${swatch}<text x="${x + (entry.color === null ? 0 : 30)}" y="${at}" ${FONT} font-size="19" fill="${ink}">${xmlText(entry.text.slice(0, 48))}</text>`;
    })
    .join('');
  const height = top + tall + (rows === 0 ? 24 : 40 + rows * 34);
  const body = new XMLSerializer().serializeToString(copy);
  return {
    title,
    width: WIDE,
    height,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDE}" height="${height}" viewBox="0 0 ${WIDE} ${height}"><rect width="${WIDE}" height="${height}" fill="${ground}"/>${head}${body}${keyMarks}</svg>`,
  };
}
