import { fitInside, widthsOf, type Outline } from './outline';
import { XML_HEAD, xmlText } from './xml';
import { zipFiles } from './zip';

const DISPLAY = 'Bodoni MT';
const TEXT = 'Franklin Gothic Book';
const INK = '0A0A0A';
const SECONDARY = '2B2B2B';
const MUTED = '5A5A5A';
const RULE = '6E6E6E';
const RULE_FAINT = 'A8A8A8';
const CERULEAN = '00588F';
const TEXT_WIDTH = 9360;
const LOGO_WIDE = 960;
const LOGO_TALL = 484;
const EMU_PER_INCH = 914400;

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

interface RunLook {
  font?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
}

interface ParagraphLook {
  style?: string;
  align?: 'center' | 'right';
  before?: number;
  after?: number;
  keepNext?: boolean;
  leftBar?: boolean;
  bottomRule?: boolean;
}

function run(text: string, look: RunLook = {}): string {
  const props = [
    look.font === undefined ? '' : `<w:rFonts w:ascii="${look.font}" w:hAnsi="${look.font}" w:cs="${look.font}"/>`,
    look.bold === true ? '<w:b/><w:bCs/>' : '',
    look.italic === true ? '<w:i/><w:iCs/>' : '',
    look.color === undefined ? '' : `<w:color w:val="${look.color}"/>`,
    look.size === undefined ? '' : `<w:sz w:val="${look.size * 2}"/><w:szCs w:val="${look.size * 2}"/>`,
  ].join('');
  return `<w:r>${props === '' ? '' : `<w:rPr>${props}</w:rPr>`}<w:t xml:space="preserve">${xmlText(text)}</w:t></w:r>`;
}

function paragraph(content: string, look: ParagraphLook = {}): string {
  const borders = [
    look.leftBar === true ? `<w:left w:val="single" w:sz="18" w:space="10" w:color="${CERULEAN}"/>` : '',
    look.bottomRule === true ? `<w:bottom w:val="single" w:sz="4" w:space="6" w:color="${RULE}"/>` : '',
  ].join('');
  const props = [
    look.style === undefined ? '' : `<w:pStyle w:val="${look.style}"/>`,
    look.keepNext === true ? '<w:keepNext/>' : '',
    borders === '' ? '' : `<w:pBdr>${borders}</w:pBdr>`,
    look.before === undefined && look.after === undefined ? '' : `<w:spacing${look.before === undefined ? '' : ` w:before="${look.before}"`}${look.after === undefined ? '' : ` w:after="${look.after}"`}/>`,
    look.leftBar === true ? '<w:ind w:left="240"/>' : '',
    look.align === undefined ? '' : `<w:jc w:val="${look.align}"/>`,
  ].join('');
  return `<w:p>${props === '' ? '' : `<w:pPr>${props}</w:pPr>`}${content}</w:p>`;
}

function drawing(relationship: string, wide: number, tall: number, id: number, name: string): string {
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${wide}" cy="${tall}"/><wp:docPr id="${id}" name="${xmlText(name)}" descr="${xmlText(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="${xmlText(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relationship}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${wide}" cy="${tall}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

function picture(relationship: string, inches: number): string {
  const wide = Math.round(inches * EMU_PER_INCH);
  return drawing(relationship, wide, Math.round((wide * LOGO_TALL) / LOGO_WIDE), 1, 'Hi-Pointe Cannabis logo');
}

export const PICTURE_ROOM = { wide: 6.5, tall: 7 };
const pictureRelationship = (index: number): string => `rId${10 + index}`;

function band(content: string): string {
  return `<w:tbl><w:tblPr><w:tblW w:w="${TEXT_WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="320" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="320" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${TEXT_WIDTH}"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="${TEXT_WIDTH}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="000000"/></w:tcPr>${content}</w:tc></w:tr></w:tbl>`;
}

function table(widths: number[], header: string[], rows: string[][], mutedRows: boolean[] = []): string {
  const cell = (text: string, width: number, look: RunLook, fill?: string): string =>
    `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${fill === undefined ? '' : `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`}</w:tcPr>${paragraph(run(text, look), { after: 0 })}</w:tc>`;
  const head = `<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${header.map((text, index) => cell(text, widths[index]!, { bold: true, color: 'FFFFFF', size: 10 }, INK)).join('')}</w:tr>`;
  const body = rows
    .map(
      (row, at) =>
        `<w:tr><w:trPr><w:cantSplit/></w:trPr>${row.map((text, index) => cell(text, widths[index]!, { size: 10, color: mutedRows[at] === true ? MUTED : index === 0 ? INK : SECONDARY, bold: index === 0 && mutedRows[at] !== true })).join('')}</w:tr>`,
    )
    .join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${TEXT_WIDTH}" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="8" w:space="0" w:color="${INK}"/><w:bottom w:val="single" w:sz="8" w:space="0" w:color="${INK}"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="${RULE_FAINT}"/></w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="90" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((width) => `<w:gridCol w:w="${width}"/>`).join('')}</w:tblGrid>${head}${body}</w:tbl>`;
}

function body(outline: Outline): string {
  const parts: string[] = [
    band(paragraph(picture('rId4', 3.3), { align: 'center', after: 0 })),
    paragraph(run(outline.kindLine, { color: MUTED, size: 12 }), { before: 720, after: 120 }),
    paragraph(run(outline.title), { style: 'Title' }),
    ...outline.goal.map((text) => paragraph(run(text, { color: SECONDARY, size: 13 }), { after: 160 })),
    paragraph('', { bottomRule: true, after: 200 }),
    paragraph(run('Prepared by ', { color: MUTED }) + run(outline.preparedBy, { color: INK }), { after: 40 }),
    paragraph(run(outline.preparedOn, { color: MUTED })),
    '<w:p><w:r><w:br w:type="page"/></w:r></w:p>',
  ];

  for (const section of outline.sections) {
    parts.push(paragraph(run(section.heading), { style: 'Heading1' }));
    parts.push(...section.paragraphs.map((text) => paragraph(run(text))));
  }

  if (outline.facts.length > 0) {
    parts.push(paragraph(run('Supporting facts'), { style: 'Heading1' }));
    for (const fact of outline.facts) {
      const lines = [
        paragraph(run(fact.title, { bold: true, color: INK }), { leftBar: true, after: 40, keepNext: fact.detail !== '' || fact.note !== '' }),
        fact.detail === '' ? '' : paragraph(run(fact.detail, { color: SECONDARY }), { leftBar: true, after: 40, keepNext: fact.note !== '' }),
        fact.note === '' ? '' : paragraph(run(fact.note, { italic: true, color: MUTED }), { leftBar: true, after: 40 }),
      ];
      parts.push(...lines.filter((line) => line !== ''), paragraph('', { after: 80 }));
    }
  }

  if (outline.tasks.length > 0) {
    parts.push(paragraph(run('Tasks'), { style: 'Heading1' }));
    parts.push(paragraph(run(outline.taskSummary, { color: MUTED }), { keepNext: true }));
    parts.push(
      table(
        [3900, 1800, 1660, 2000],
        ['Task', 'Who', 'Due', 'Status'],
        outline.tasks.map((task) => [task.text, task.who, task.due, task.status]),
        outline.tasks.map((task) => task.done),
      ),
      paragraph(''),
    );
  }

  for (const entry of outline.tables) {
    parts.push(paragraph(run(entry.heading), { style: 'Heading1' }));
    parts.push(paragraph(run(entry.summary, { color: MUTED }), { keepNext: entry.rows.length > 0 }));
    if (entry.rows.length > 0) parts.push(table(widthsOf(entry.shares, TEXT_WIDTH), entry.header, entry.rows, entry.muted), paragraph(''));
  }

  if (outline.pictures.length > 0) {
    parts.push(paragraph(run('Pictures'), { style: 'Heading1' }));
    outline.pictures.forEach((shown, index) => {
      const size = fitInside(shown.width, shown.height, PICTURE_ROOM);
      parts.push(
        paragraph(drawing(pictureRelationship(index), Math.round(size.wide * EMU_PER_INCH), Math.round(size.tall * EMU_PER_INCH), 2 + index, shown.title), { align: 'center', keepNext: true, after: 80 }),
        paragraph(run(shown.title, { color: MUTED, size: 10 }), { align: 'center', after: 280 }),
      );
    });
  }

  if (outline.people.length > 0) {
    parts.push(paragraph(run('People'), { style: 'Heading1' }));
    parts.push(
      table(
        [2500, 2200, 2260, 2400],
        ['Name', 'Part in this project', 'Organization', 'Contact'],
        outline.people.map((person) => [person.name, person.role, person.organization, person.contact]),
      ),
      paragraph(''),
    );
  }
  return parts.join('');
}

function documentXml(outline: Outline): string {
  const spaces = [
    W,
    R,
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"',
    'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"',
  ].join(' ');
  return `${XML_HEAD}<w:document ${spaces}><w:body>${body(outline)}<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:footerReference w:type="first" r:id="rId5"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/><w:titlePg/></w:sectPr></w:body></w:document>`;
}

function stylesXml(): string {
  const fonts = (name: string): string => `<w:rFonts w:ascii="${name}" w:hAnsi="${name}" w:eastAsia="${name}" w:cs="${name}"/>`;
  return `${XML_HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${fonts(TEXT)}<w:color w:val="${SECONDARY}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="240" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr>${fonts(DISPLAY)}<w:color w:val="${INK}"/><w:sz w:val="76"/><w:szCs w:val="76"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="${RULE}"/></w:pBdr><w:spacing w:before="400" w:after="180" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr>${fonts(DISPLAY)}<w:color w:val="${INK}"/><w:sz w:val="44"/><w:szCs w:val="44"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="8" w:color="${RULE_FAINT}"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="${TEXT_WIDTH}"/></w:tabs><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:color w:val="${MUTED}"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style></w:styles>`;
}

function footerXml(outline: Outline): string {
  const field = '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>2</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';
  return `${XML_HEAD}<w:ftr ${W} ${R}>${paragraph(`${run(outline.title)}<w:r><w:tab/></w:r>${run('Page ')}${field}`, { style: 'Footer' })}</w:ftr>`;
}

const CONTENT_TYPES = `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/footer2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;

const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_RELS = `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RELS}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
const documentRels = (pictures: number): string => `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RELS}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${RELS}/settings" Target="settings.xml"/><Relationship Id="rId3" Type="${RELS}/footer" Target="footer1.xml"/><Relationship Id="rId4" Type="${RELS}/image" Target="media/logo.png"/><Relationship Id="rId5" Type="${RELS}/footer" Target="footer2.xml"/>${Array.from({ length: pictures }, (_, index) => `<Relationship Id="${pictureRelationship(index)}" Type="${RELS}/image" Target="media/picture${index + 1}.jpg"/>`).join('')}</Relationships>`;
const FIRST_PAGE_FOOTER = `${XML_HEAD}<w:ftr ${W}><w:p/></w:ftr>`;
const SETTINGS = `${XML_HEAD}<w:settings ${W}><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;

export function coreProperties(title: string, author: string, createdIso: string): string {
  return `${XML_HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlText(title)}</dc:title><dc:creator>${xmlText(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${createdIso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${createdIso}</dcterms:modified></cp:coreProperties>`;
}

export function wordDocument(outline: Outline, logo: Uint8Array, createdIso: string): Uint8Array {
  return zipFiles([
    ['[Content_Types].xml', CONTENT_TYPES],
    ['_rels/.rels', PACKAGE_RELS],
    ['docProps/core.xml', coreProperties(outline.title, outline.preparedBy, createdIso)],
    ['word/document.xml', documentXml(outline)],
    ['word/_rels/document.xml.rels', documentRels(outline.pictures.length)],
    ['word/styles.xml', stylesXml()],
    ['word/settings.xml', SETTINGS],
    ['word/footer1.xml', footerXml(outline)],
    ['word/footer2.xml', FIRST_PAGE_FOOTER],
    ['word/media/logo.png', logo],
    ...outline.pictures.map((shown, index): [string, Uint8Array] => [`word/media/picture${index + 1}.jpg`, shown.data]),
  ]);
}
