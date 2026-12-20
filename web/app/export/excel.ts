import { cellValue, type NumberFormat, type TableData } from './table';
import { coreProperties } from './word';
import { XML_HEAD, xmlText } from './xml';
import { zipFiles } from './zip';

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006/relationships';

const TITLE_STYLE = 1;
const NOTE_STYLE = 2;
const HEADER_STYLE = 3;
const TEXT_STYLE = 4;
const NUMBER_STYLES: Record<NumberFormat, number> = { currency: 5, integer: 6, decimal: 7, percent0: 8, percent1: 9, percent2: 10, percent3: 11 };
const NARROWEST = 9;
const WIDEST = 60;

const xf = (format: number, font: number, fill: number, extra = ''): string =>
  `<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0"${format === 0 ? '' : ' applyNumberFormat="1"'}${font === 0 ? '' : ' applyFont="1"'}${fill === 0 ? '' : ' applyFill="1"'}${extra === '' ? '/>' : ` applyAlignment="1">${extra}</xf>`}`;

const STYLES = `${XML_HEAD}<styleSheet xmlns="${MAIN}"><numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="0.000%"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF474747"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0A0A0A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="12">${[
  xf(0, 0, 0),
  xf(0, 1, 0),
  xf(0, 2, 0),
  xf(0, 3, 2, '<alignment vertical="center" wrapText="1"/>'),
  xf(0, 0, 0, '<alignment vertical="top" wrapText="1"/>'),
  xf(164, 0, 0),
  xf(3, 0, 0),
  xf(0, 0, 0),
  xf(9, 0, 0),
  xf(165, 0, 0),
  xf(10, 0, 0),
  xf(166, 0, 0),
].join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

export function columnName(index: number): string {
  let name = '';
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) name = String.fromCharCode(65 + ((rest - 1) % 26)) + name;
  return name;
}

function textCell(reference: string, text: string, style: number): string {
  return `<c r="${reference}" t="inlineStr" s="${style}"><is><t>${xmlText(text.trim())}</t></is></c>`;
}

function dataCell(reference: string, text: string): string {
  const value = cellValue(text);
  if (value.kind === 'text') return value.text === '' ? '' : textCell(reference, value.text, TEXT_STYLE);
  return `<c r="${reference}" s="${NUMBER_STYLES[value.format]}"><v>${value.value}</v></c>`;
}

function sheetXml(data: TableData): string {
  const lead = [data.title, data.note].filter((line) => line !== '');
  const headerRow = lead.length === 0 ? 1 : lead.length + 2;
  const lastColumn = columnName(Math.max(0, data.headers.length - 1));
  const lastRow = headerRow + data.rows.length;
  const widths = data.headers.map((header, index) => {
    const longest = Math.max(header.length, ...data.rows.map((row) => (row[index] ?? '').length));
    return Math.min(WIDEST, Math.max(NARROWEST, longest + 2));
  });
  const rows = [
    ...lead.map((line, index) => `<row r="${index + 1}">${textCell(`A${index + 1}`, line, line === data.title ? TITLE_STYLE : NOTE_STYLE)}</row>`),
    `<row r="${headerRow}" ht="30" customHeight="1">${data.headers.map((header, index) => textCell(`${columnName(index)}${headerRow}`, header, HEADER_STYLE)).join('')}</row>`,
    ...data.rows.map((row, at) => `<row r="${headerRow + 1 + at}">${row.map((cell, index) => dataCell(`${columnName(index)}${headerRow + 1 + at}`, cell)).join('')}</row>`),
  ];
  return `${XML_HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerRow}" topLeftCell="A${headerRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData>${data.rows.length === 0 ? '' : `<autoFilter ref="A${headerRow}:${lastColumn}${lastRow}"/>`}</worksheet>`;
}

export function workbook(data: TableData, author: string, createdIso: string): Uint8Array {
  const type = (name: string, kind: string): string => `<Override PartName="${name}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${kind}+xml"/>`;
  return zipFiles([
    [
      '[Content_Types].xml',
      `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${type('/xl/workbook.xml', 'sheet.main')}${type('/xl/worksheets/sheet1.xml', 'worksheet')}${type('/xl/styles.xml', 'styles')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    ],
    ['_rels/.rels', `${XML_HEAD}<Relationships xmlns="${PACKAGE}"><Relationship Id="rId1" Type="${RELS}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="${PACKAGE}/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ['docProps/core.xml', coreProperties(data.title, author, createdIso)],
    ['xl/workbook.xml', `${XML_HEAD}<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets><sheet name="Table" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML_HEAD}<Relationships xmlns="${PACKAGE}"><Relationship Id="rId1" Type="${RELS}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${RELS}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml', sheetXml(data)],
    ['xl/styles.xml', STYLES],
  ]);
}
