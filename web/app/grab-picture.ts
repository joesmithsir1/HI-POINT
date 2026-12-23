import { xmlText } from './export/xml';

const LEFT_OUT = '.export-tools, .export-status, .pin-button, .visually-hidden, .form-status, select, input, textarea, dialog, .button, .company-more-mark';
const AS_BLOCK = new Set(['button', 'details', 'summary', 'a', 'main', 'fieldset']);
const SVG = 'http://www.w3.org/2000/svg';
const PAD = 18;
const SCALE = 2;
const LARGEST = 4096;

const KEPT = [
  'display', 'box-sizing', 'width', 'height', 'min-width', 'min-height', 'max-width', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius', 'border-collapse', 'border-spacing', 'position', 'top', 'right', 'bottom', 'left', 'z-index', 'overflow-x', 'overflow-y', 'float', 'opacity', 'visibility',
  'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis', 'order', 'align-items', 'align-content', 'align-self', 'justify-content', 'justify-items', 'justify-self', 'row-gap', 'column-gap',
  'grid-template-columns', 'grid-template-rows', 'grid-auto-rows', 'grid-auto-flow', 'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end',
  'background-color', 'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant-numeric', 'line-height', 'letter-spacing', 'text-align', 'text-decoration-line', 'text-transform', 'text-overflow', 'white-space', 'vertical-align', 'list-style-type', 'table-layout',
  'transform', 'transform-origin', 'rotate', 'scale', 'translate',
  'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'text-anchor', 'dominant-baseline', 'paint-order',
];

function styleOf(element: Element, top: boolean): string {
  const style = getComputedStyle(element);
  const parts = KEPT.map((name) => [name, style.getPropertyValue(name).trim()] as const).filter(([name, value]) => value !== '' && !(top && (name.startsWith('margin') || name === 'position')));
  const ground = style.getPropertyValue('background-image');
  if (ground !== 'none' && !ground.includes('url(')) parts.push(['background-image', ground]);
  return parts.map(([name, value]) => `${name}:${value}`).join(';');
}

function pictureData(image: HTMLImageElement): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.clientWidth * SCALE));
  canvas.height = Math.max(1, Math.round(image.clientHeight * SCALE));
  try {
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function drawn(node: Node, top = false): string {
  if (node.nodeType === Node.TEXT_NODE) return xmlText(node.textContent ?? '');
  if (!(node instanceof Element) || node.matches(LEFT_OUT) || getComputedStyle(node).display === 'none') return '';
  const style = xmlText(styleOf(node, top));
  if (node.namespaceURI === SVG) {
    if (node.localName === 'title') return '';
    const attributes = [...node.attributes].filter(({ name }) => !['class', 'style', 'xmlns'].includes(name) && !name.startsWith('on') && !name.startsWith('data-')).map(({ name, value }) => ` ${name}="${xmlText(value)}"`);
    const space = node.localName === 'svg' ? ` xmlns="${SVG}"` : '';
    return `<${node.localName}${space}${attributes.join('')} style="${style}">${[...node.childNodes].map((child) => drawn(child)).join('')}</${node.localName}>`;
  }
  if (node instanceof HTMLImageElement) {
    const data = pictureData(node);
    return data === null ? '' : `<img src="${data}" style="${style}"/>`;
  }
  const closed = node instanceof HTMLDetailsElement && !node.open;
  const children = closed ? [...node.querySelectorAll(':scope > summary')] : [...node.childNodes];
  const name = AS_BLOCK.has(node.localName) ? 'div' : node.localName;
  const spans = ['colspan', 'rowspan'].flatMap((key) => (node.hasAttribute(key) ? [` ${key}="${xmlText(node.getAttribute(key)!)}"`] : []));
  if (name === 'br' || name === 'hr' || name === 'col') return `<${name} style="${style}"/>`;
  return `<${name}${spans.join('')} style="${style}">${children.map((child) => drawn(child)).join('')}</${name}>`;
}

let lettering: Promise<string> | null = null;

async function fontRules(): Promise<string> {
  const rules = [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules].filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule).map((rule) => ({ rule, base: sheet.href ?? location.href }));
    } catch {
      return [];
    }
  });
  const made = await Promise.all(
    rules.map(async ({ rule, base }) => {
      const address = /url\("?([^")]+)"?\)/.exec(rule.style.getPropertyValue('src'))?.[1];
      if (address === undefined) return '';
      const reply = await fetch(new URL(address, base)).catch(() => null);
      if (reply === null || !reply.ok) return '';
      const bytes = new Uint8Array(await reply.arrayBuffer());
      let binary = '';
      for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
      const about = ['font-family', 'font-weight', 'font-style', 'font-stretch', 'unicode-range'].map((name) => [name, rule.style.getPropertyValue(name)] as const).filter(([, value]) => value !== '');
      return `@font-face{${about.map(([name, value]) => `${name}:${value}`).join(';')};src:url(data:font/woff2;base64,${btoa(binary)}) format('woff2')}`;
    }),
  );
  return made.join('');
}

export async function pictureOf(element: Element): Promise<Blob | null> {
  const box = element.getBoundingClientRect();
  const width = Math.ceil(box.width) + PAD * 2;
  const height = Math.ceil(box.height) + PAD * 2;
  if (box.width < 1 || box.height < 1) return null;
  lettering ??= fontRules();
  const ground = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#ffffff';
  const body = drawn(element, true);
  const holder = element.namespaceURI === SVG ? `<g transform="translate(${PAD} ${PAD})">${body}</g>` : `<foreignObject x="${PAD}" y="${PAD}" width="${width - PAD * 2}" height="${height - PAD * 2}"><div xmlns="http://www.w3.org/1999/xhtml">${body}</div></foreignObject>`;
  const svg = `<svg xmlns="${SVG}" width="${width}" height="${height}"><style>${await lettering}</style><rect width="${width}" height="${height}" fill="${ground}"/>${holder}</svg>`;
  const image = new Image();
  const ready = new Promise<boolean>((resolve) => {
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
  });
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  if (!(await ready)) return null;
  const scale = Math.min(SCALE, LARGEST / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (context === null) return null;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  try {
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  } catch {
    return null;
  }
}
