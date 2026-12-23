import { clean, GRAB_AREA, GRAB_DRAWING, GRAB_SELECTOR, GRAB_SKIP, isItem, type GrabLine, type GrabSource } from './grab';

const SVG = 'http://www.w3.org/2000/svg';
const HEADINGS = 'h2, h3, h4, figcaption, legend';
const CARDS = 'li, article, [class$="-card"], [class*="-card "], [class$="-entry"], [class*="-entry "]';
const CONTROLS = 'button, select, input, textarea, .pin-button, .export-button, .visually-hidden';

function textOf(element: Element | null): string {
  return element === null ? '' : clean(element.textContent ?? '');
}

function sizedLines(element: Element): GrabLine[] {
  const lines: GrabLine[] = [];
  let run = '';
  let from: Element = element;
  const flush = (): void => {
    const text = clean(run);
    if (text !== '') {
      const style = getComputedStyle(from);
      lines.push({ text, size: parseFloat(style.fontSize) || 0, bold: Number(style.fontWeight) >= 600 });
    }
    run = '';
  };
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (clean(run) === '' && node.parentElement !== null) from = node.parentElement;
      run += node.textContent ?? '';
      return;
    }
    if (!(node instanceof Element) || node.matches(CONTROLS) || node.getAttribute('aria-hidden') === 'true') return;
    if (node.parentElement?.tagName === 'DL' && node.querySelector(':scope > dt') !== null) {
      flush();
      lines.push({ text: `${textOf(node.querySelector('dt'))}: ${textOf(node.querySelector('dd'))}`, size: 0, bold: false });
      return;
    }
    const display = getComputedStyle(node).display;
    if (display === 'none') return;
    const inline = display.startsWith('inline');
    if (!inline) flush();
    const closed = node instanceof HTMLDetailsElement && !node.open;
    for (const child of closed ? node.querySelectorAll(':scope > summary') : node.childNodes) walk(child);
    if (!inline) flush();
  };
  for (const child of element.childNodes) walk(child);
  flush();
  return lines;
}

function linesOf(element: Element): string[] {
  return sizedLines(element).map((line) => line.text);
}

function ownHeading(element: Element): string {
  if (element.tagName === 'DETAILS') return linesOf(element.querySelector(':scope > summary') ?? element)[0] ?? '';
  for (const heading of element.querySelectorAll(HEADINGS)) {
    const fold = heading.closest('details:not([open])');
    if ((heading.closest(GRAB_SELECTOR) === element || !element.matches(GRAB_SELECTOR)) && (fold === null || !element.contains(fold))) return textOf(heading);
  }
  return '';
}

function headingOf(element: Element): string {
  for (let region = element.parentElement?.closest('section, article, .plate') ?? null; region !== null; region = region.parentElement?.closest('section, article, .plate') ?? null) {
    const heading = region.querySelector(HEADINGS);
    if (heading !== null && !element.contains(heading)) return textOf(heading);
  }
  return textOf(document.querySelector('.page-title, h1'));
}

const inPage = (element: Element | null): Element | null => (element === null || element.closest(GRAB_AREA) === null ? null : element);

function oneOfMany(element: Element): boolean {
  const name = element.classList[0];
  if (name === undefined || element.namespaceURI === SVG) return false;
  const beside = [...(element.parentElement?.children ?? [])].some((other) => other !== element && other.tagName === element.tagName && other.classList.contains(name));
  return beside && isItem(linesOf(element));
}

export function grabTarget(node: EventTarget | null): Element | null {
  if (!(node instanceof Element) || node.closest(GRAB_SKIP) !== null) return null;
  for (let element: Element | null = node; element !== null; element = element.parentElement) if (element.matches(GRAB_SELECTOR) || oneOfMany(element)) return inPage(element);
  return null;
}

export function pictureTarget(node: EventTarget | null): Element | null {
  if (!(node instanceof Element) || node.closest(GRAB_SKIP) !== null) return null;
  return inPage(node.closest(GRAB_DRAWING) ?? grabTarget(node));
}

export function grabOuter(element: Element): Element | null {
  return inPage(element.parentElement?.closest(GRAB_SELECTOR) ?? null);
}

export function grabSource(element: Element): GrabSource {
  const heading = headingOf(element);
  if (element.tagName === 'TR') {
    const table = element.closest('table');
    const headers = table === null ? [] : [...table.querySelectorAll('thead tr:last-child th')].map(textOf);
    const cells = [...element.children].map((cell, index) => ({ header: headers[index] ?? '', value: linesOf(cell).join(' ') }));
    const headerCell = element.querySelector('th');
    const rowHeader = headerCell === null ? '' : linesOf(headerCell).join(', ');
    return { kind: 'row', heading: textOf(table?.querySelector('caption') ?? null) || heading, rowHeader, cells };
  }
  if (element.matches('dl > div')) {
    const card = element.parentElement?.closest(CARDS) ?? null;
    const group = card === null ? '' : ownHeading(card) || (linesOf(card)[0] ?? '');
    return { kind: 'pair', heading: card === null ? heading : headingOf(card), group, label: textOf(element.querySelector('dt')), value: textOf(element.querySelector('dd')) };
  }
  const hover = element.getAttribute('title') ?? '';
  if (hover !== '') return { kind: 'card', heading, title: hover, lines: [] };
  const lines = linesOf(element);
  const own = ownHeading(element);
  const whole = element.matches('section, figure') || (element.classList.contains('plate') && element.tagName !== 'BUTTON');
  if (own !== '') return whole ? { kind: 'section', title: own, lines: lines.slice(0, 6) } : { kind: 'card', heading, title: own, lines: lines.slice(0, 8) };
  if (lines.length === 0) return { kind: 'section', title: heading, lines: [] };
  return { kind: 'sized', heading, lines: sizedLines(element).slice(0, 9) };
}
