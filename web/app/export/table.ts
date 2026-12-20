import { xmlText } from './xml';

export interface TableData {
  title: string;
  note: string;
  headers: string[];
  rows: string[][];
}

export type Grid = Pick<TableData, 'headers' | 'rows'>;

export type NumberFormat = 'currency' | 'integer' | 'decimal' | 'percent0' | 'percent1' | 'percent2' | 'percent3';
export type CellValue = { kind: 'text'; text: string } | { kind: 'number'; value: number; format: NumberFormat };

const PERCENT_FORMATS: NumberFormat[] = ['percent0', 'percent1', 'percent2', 'percent3'];

export function cellValue(text: string): CellValue {
  const clean = text.trim();
  const money = /^(-?)\$(\d{1,3}(?:,\d{3})*|\d+)(\.\d{1,2})?$/.exec(clean);
  if (money !== null) return { kind: 'number', value: Number(`${money[1]}${money[2]!.replaceAll(',', '')}${money[3] ?? ''}`), format: 'currency' };
  const percent = /^(-?\d+)(?:\.(\d{1,3}))?%$/.exec(clean);
  if (percent !== null) return { kind: 'number', value: Number(`${percent[1]}.${percent[2] ?? '0'}e-2`), format: PERCENT_FORMATS[percent[2]?.length ?? 0]! };
  const plain = /^(-?)(\d{1,3}(?:,\d{3})+|[1-9]\d*|0)(\.\d+)?$/.exec(clean);
  if (plain !== null) {
    const digits = plain[2]!.replaceAll(',', '');
    if (digits.length <= 15) return { kind: 'number', value: Number(`${plain[1]}${digits}${plain[3] ?? ''}`), format: plain[3] === undefined ? 'integer' : 'decimal' };
  }
  return { kind: 'text', text: clean };
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function tableText(data: TableData): string {
  const lines = [data.title, data.note].filter((line) => line !== '').map(oneLine);
  const grid = [data.headers, ...data.rows].map((row) => row.map(oneLine).join('\t'));
  return [...lines, ...(lines.length > 0 ? [''] : []), ...grid].join('\n');
}

const FONT = "font-family:Arial,Helvetica,sans-serif;font-size:10.5pt;";
const CELL = `${FONT}padding:5px 9px;border:1px solid #a8a8a8;vertical-align:top;`;

export function tableHtml(data: TableData): string {
  const align = (text: string): string => (cellValue(text).kind === 'number' ? 'text-align:right;' : 'text-align:left;');
  const head = data.headers.map((header) => `<th style="${CELL}background:#0a0a0a;color:#ffffff;font-weight:bold;text-align:left;">${xmlText(oneLine(header))}</th>`).join('');
  const body = data.rows
    .map((row) => `<tr>${row.map((cell, index) => `<td style="${CELL}color:#0a0a0a;${index === 0 ? 'font-weight:bold;' : ''}${align(cell)}">${xmlText(oneLine(cell))}</td>`).join('')}</tr>`)
    .join('');
  const title = data.title === '' ? '' : `<p style="${FONT}font-size:12pt;font-weight:bold;color:#0a0a0a;margin:0 0 4px;">${xmlText(oneLine(data.title))}</p>`;
  const note = data.note === '' ? '' : `<p style="${FONT}color:#474747;margin:0 0 8px;">${xmlText(oneLine(data.note))}</p>`;
  return `${title}${note}<table style="border-collapse:collapse;"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}
