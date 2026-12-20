import type { Grid } from './table';

function cellText(cell: Element): string {
  const shown = cell instanceof HTMLElement ? cell.innerText : '';
  return (shown.trim() === '' ? (cell.textContent ?? '') : shown)
    .split(/\n+/)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter((part) => part !== '')
    .join(', ');
}

function kept(cells: Element[]): Element[] {
  return cells.filter((cell) => !cell.hasAttribute('data-no-export'));
}

export function readGrid(root: Element): Grid | null {
  const table = root.matches('table') ? root : root.querySelector('table');
  if (table !== null) {
    const head = table.querySelector('thead tr:last-child');
    const headers = head === null ? [] : kept([...head.children]).map(cellText);
    const rows = [...table.querySelectorAll('tbody tr')].map((row) => kept([...row.children]).map(cellText));
    const wide = Math.max(headers.length, ...rows.map((row) => row.length));
    return { headers: Array.from({ length: wide }, (_, index) => headers[index] ?? ''), rows };
  }
  const list = root.matches('dl') ? root : root.querySelector('dl');
  if (list === null) return null;
  const rows = [...list.querySelectorAll('dt')].map((term) => [cellText(term), term.nextElementSibling === null ? '' : cellText(term.nextElementSibling)]);
  return { headers: ['Measure', 'Value'], rows };
}
