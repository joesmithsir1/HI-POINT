import { fitInside, inGroups, packed, pages, wrappedLines, type Outline, type OutlineFact } from './outline';
import { coreProperties } from './word';
import { XML_HEAD, xmlText } from './xml';
import { zipFiles, type ZipEntry } from './zip';

const DISPLAY = 'Bodoni MT';
const TEXT = 'Franklin Gothic Book';
const PAGE = '000000';
const PANEL = '151515';
const WHITE = 'F5F5F5';
const SECONDARY = 'B9B9B9';
const MUTED = '8C8C8C';
const RULE = '5A5A5A';
const RULE_FAINT = '323232';
const CERULEAN = '1FB6FF';

const SLIDE_WIDE = 13.333;
const SLIDE_TALL = 7.5;
const LEFT = 0.9;
const WIDE = SLIDE_WIDE - LEFT * 2;
const BODY_TOP = 2.1;
const BODY_ROOM = 4.35;
const BODY_CHARACTERS = 800;
const BODY_PARAGRAPHS = 6;
const FACT_CHARACTERS_PER_LINE = 105;
const TITLE_GOAL_CHARACTERS = 260;
const ROWS_PER_SLIDE = 7;

const A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const P = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006/relationships';

const emu = (inches: number): number => Math.round(inches * 914400);

const GROUP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

interface TextLook {
  size: number;
  color?: string;
  font?: string;
  bold?: boolean;
  italic?: boolean;
}

interface Line {
  text: string;
  look: TextLook;
  after?: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function textRun(text: string, look: TextLook): string {
  const font = look.font ?? TEXT;
  return `<a:r><a:rPr lang="en-US" sz="${look.size * 100}"${look.bold === true ? ' b="1"' : ''}${look.italic === true ? ' i="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${look.color ?? WHITE}"/></a:solidFill><a:latin typeface="${font}"/><a:cs typeface="${font}"/></a:rPr><a:t>${xmlText(text)}</a:t></a:r>`;
}

function textParagraph(line: Line, align: 'l' | 'ctr' | 'r'): string {
  return `<a:p><a:pPr algn="${align}"><a:lnSpc><a:spcPct val="${line.look.font === DISPLAY ? 95000 : 112000}"/></a:lnSpc><a:spcAft><a:spcPts val="${(line.after ?? 0) * 100}"/></a:spcAft></a:pPr>${textRun(line.text, line.look)}</a:p>`;
}

class Slide {
  private shapes: string[] = [];
  private next = 2;
  logo = false;
  photos: number[] = [];

  private frame(box: Box): string {
    return `<a:xfrm><a:off x="${emu(box.x)}" y="${emu(box.y)}"/><a:ext cx="${emu(box.w)}" cy="${emu(box.h)}"/></a:xfrm>`;
  }

  text(name: string, box: Box, lines: Line[], options: { align?: 'l' | 'ctr' | 'r'; anchor?: 't' | 'ctr' | 'b'; shrink?: boolean } = {}): void {
    const id = this.next++;
    this.shapes.push(
      `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${xmlText(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${this.frame(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${options.anchor ?? 't'}">${options.shrink === true ? '<a:normAutofit/>' : '<a:noAutofit/>'}</a:bodyPr><a:lstStyle/>${lines.map((line) => textParagraph(line, options.align ?? 'l')).join('')}</p:txBody></p:sp>`,
    );
  }

  block(name: string, box: Box, fill: string | null, line: string | null): void {
    const id = this.next++;
    this.shapes.push(
      `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${xmlText(name)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${this.frame(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill === null ? '<a:noFill/>' : `<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill>`}<a:ln w="9525">${line === null ? '<a:noFill/>' : `<a:solidFill><a:srgbClr val="${line}"/></a:solidFill>`}</a:ln></p:spPr></p:sp>`,
    );
  }

  picture(box: Box): void {
    const id = this.next++;
    this.logo = true;
    this.shapes.push(
      `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Hi-Pointe Cannabis logo" descr="Hi-Pointe Cannabis"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${this.frame(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`,
    );
  }

  photo(box: Box, index: number, name: string): void {
    const id = this.next++;
    this.photos.push(index);
    this.shapes.push(
      `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${xmlText(name)}" descr="${xmlText(name)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId${this.photos.length + (this.logo ? 2 : 1)}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${this.frame(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`,
    );
  }

  table(name: string, box: Box, widths: number[], header: string[], rows: string[][], mutedRows: boolean[]): void {
    const id = this.next++;
    const edge = (tag: string, color: string | null): string => `<a:${tag} w="9525">${color === null ? '<a:noFill/>' : `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`}</a:${tag}>`;
    const cell = (text: string, look: TextLook, fill: string | null, under: string): string =>
      `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${textParagraph({ text, look }, 'l')}</a:txBody><a:tcPr marL="${emu(0.14)}" marR="${emu(0.14)}" marT="${emu(0.1)}" marB="${emu(0.1)}" anchor="ctr">${edge('lnL', null)}${edge('lnR', null)}${edge('lnT', null)}${edge('lnB', under)}${fill === null ? '<a:noFill/>' : `<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill>`}</a:tcPr></a:tc>`;
    const head = `<a:tr h="${emu(0.46)}">${header.map((text) => cell(text, { size: 13, bold: true, color: PAGE }, WHITE, WHITE)).join('')}</a:tr>`;
    const body = rows
      .map(
        (row, at) =>
          `<a:tr h="${emu(0.52)}">${row.map((text, index) => cell(text, { size: 14, color: mutedRows[at] === true ? MUTED : index === 0 ? WHITE : SECONDARY }, null, RULE_FAINT)).join('')}</a:tr>`,
      )
      .join('');
    this.shapes.push(
      `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="${xmlText(name)}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${emu(box.x)}" y="${emu(box.y)}"/><a:ext cx="${emu(box.w)}" cy="${emu(box.h)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${widths.map((width) => `<a:gridCol w="${emu(width)}"/>`).join('')}</a:tblGrid>${head}${body}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`,
    );
  }

  heading(title: string, aside = ''): void {
    const size = title.length > 110 ? 22 : title.length > 55 ? 26 : 32;
    this.text('Title', { x: LEFT, y: 0.55, w: aside === '' ? WIDE : WIDE - 3.2, h: 1.1 }, [{ text: title, look: { size, font: DISPLAY } }], { anchor: 'b', shrink: true });
    if (aside !== '') this.text('Summary', { x: LEFT + WIDE - 3, y: 0.55, w: 3, h: 1.1 }, [{ text: aside, look: { size: 14, color: MUTED } }], { anchor: 'b', align: 'r' });
    this.block('Rule', { x: LEFT, y: 1.8, w: WIDE, h: 0 }, null, RULE);
    this.block('Accent', { x: LEFT, y: 1.785, w: 0.9, h: 0.03 }, CERULEAN, null);
  }

  footer(title: string, position: string): void {
    this.block('Footer rule', { x: LEFT, y: 6.78, w: WIDE, h: 0 }, null, RULE_FAINT);
    this.text('Footer', { x: LEFT, y: 6.9, w: WIDE - 2, h: 0.3 }, [{ text: title, look: { size: 10, color: MUTED } }]);
    this.text('Slide number', { x: LEFT + WIDE - 1.8, y: 6.9, w: 1.8, h: 0.3 }, [{ text: position, look: { size: 10, color: MUTED } }], { align: 'r' });
  }

  xml(): string {
    return `${XML_HEAD}<p:sld ${A} ${R} ${P}><p:cSld><p:spTree>${GROUP}${this.shapes.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  }
}

function factHeight(fact: OutlineFact): number {
  return 0.62 + wrappedLines(fact.detail, FACT_CHARACTERS_PER_LINE) * 0.27 + wrappedLines(fact.note, FACT_CHARACTERS_PER_LINE) * 0.26 + 0.2;
}

export function slidesOf(outline: Outline): Slide[] {
  const slides: Slide[] = [];
  const goalText = outline.goal.join(' ');
  const goalOnTitle = goalText.length <= TITLE_GOAL_CHARACTERS;

  const cover = new Slide();
  const logoWide = 4.3;
  cover.picture({ x: (SLIDE_WIDE - logoWide) / 2, y: 0.55, w: logoWide, h: (logoWide * 484) / 960 });
  cover.text(
    'Title',
    { x: LEFT, y: 2.95, w: WIDE, h: 3.1 },
    [
      { text: outline.kindLine, look: { size: 14, color: MUTED }, after: 10 },
      { text: outline.title, look: { size: outline.title.length > 60 ? 34 : 44, font: DISPLAY }, after: 14 },
      ...(goalOnTitle && goalText !== '' ? [{ text: goalText, look: { size: 16, color: SECONDARY } }] : []),
    ],
    { align: 'ctr', shrink: true },
  );
  cover.block('Accent', { x: (SLIDE_WIDE - 0.9) / 2, y: 6.28, w: 0.9, h: 0.03 }, CERULEAN, null);
  cover.text('Prepared by', { x: LEFT, y: 6.45, w: WIDE, h: 0.6 }, [{ text: `Prepared by ${outline.preparedBy}, ${outline.preparedOn}`, look: { size: 12, color: MUTED } }], { align: 'ctr' });
  slides.push(cover);

  const written = [...(goalOnTitle ? [] : [{ heading: 'What this is for', paragraphs: outline.goal }]), ...outline.sections];
  for (const section of written) {
    const parts = pages(section.paragraphs, BODY_CHARACTERS, BODY_PARAGRAPHS);
    (parts.length === 0 ? [[]] : parts).forEach((part, index) => {
      const slide = new Slide();
      slide.heading(index === 0 ? section.heading : `${section.heading}, continued`);
      if (part.length > 0) {
        slide.text('Text', { x: LEFT, y: BODY_TOP, w: WIDE, h: BODY_ROOM }, part.map((text) => ({ text, look: { size: 18, color: SECONDARY }, after: 10 })), { shrink: true });
      }
      slides.push(slide);
    });
  }

  packed(outline.facts, factHeight, BODY_ROOM).forEach((group, index) => {
    const slide = new Slide();
    slide.heading(index === 0 ? 'Supporting facts' : 'Supporting facts, continued');
    let top = BODY_TOP;
    for (const fact of group) {
      const height = factHeight(fact) - 0.2;
      slide.block('Fact', { x: LEFT, y: top, w: WIDE, h: height }, PANEL, RULE_FAINT);
      slide.block('Fact accent', { x: LEFT, y: top, w: 0.05, h: height }, CERULEAN, null);
      slide.text(
        'Fact text',
        { x: LEFT + 0.3, y: top + 0.14, w: WIDE - 0.6, h: height - 0.24 },
        [
          { text: fact.title, look: { size: 18, bold: true }, after: 3 },
          ...(fact.detail === '' ? [] : [{ text: fact.detail, look: { size: 14, color: SECONDARY }, after: 3 }]),
          ...(fact.note === '' ? [] : [{ text: fact.note, look: { size: 13, italic: true, color: MUTED } }]),
        ],
        { anchor: 'ctr', shrink: true },
      );
      top += height + 0.2;
    }
    slides.push(slide);
  });

  inGroups(outline.tasks, ROWS_PER_SLIDE).forEach((group, index) => {
    const slide = new Slide();
    slide.heading(index === 0 ? 'Tasks' : 'Tasks, continued', outline.taskSummary);
    slide.table(
      'Tasks',
      { x: LEFT, y: BODY_TOP, w: WIDE, h: 0.46 + group.length * 0.52 },
      [WIDE - 6.7, 2.2, 1.9, 2.6],
      ['Task', 'Who', 'Due', 'Status'],
      group.map((task) => [task.text, task.who, task.due, task.status]),
      group.map((task) => task.done),
    );
    slides.push(slide);
  });

  for (const entry of outline.tables) {
    const groups = inGroups(entry.rows, ROWS_PER_SLIDE);
    (groups.length === 0 ? [[]] : groups).forEach((group, index) => {
      const slide = new Slide();
      slide.heading(index === 0 ? entry.heading : `${entry.heading}, continued`);
      slide.text('Summary line', { x: LEFT, y: BODY_TOP - 0.12, w: WIDE, h: 0.4 }, [{ text: entry.summary, look: { size: 14, color: MUTED } }], { shrink: true });
      if (group.length > 0) {
        slide.table(
          entry.heading,
          { x: LEFT, y: BODY_TOP + 0.4, w: WIDE, h: 0.46 + group.length * 0.52 },
          entry.shares.map((share) => share * WIDE),
          entry.header,
          group,
          entry.muted.slice(index * ROWS_PER_SLIDE, (index + 1) * ROWS_PER_SLIDE),
        );
      }
      slides.push(slide);
    });
  }

  outline.pictures.forEach((shown, index) => {
    const slide = new Slide();
    slide.heading(shown.title);
    const room = { wide: WIDE, tall: 6.6 - BODY_TOP };
    const size = fitInside(shown.width, shown.height, room);
    slide.photo({ x: LEFT + (WIDE - size.wide) / 2, y: BODY_TOP, w: size.wide, h: size.tall }, index, shown.title);
    slides.push(slide);
  });

  inGroups(outline.people, ROWS_PER_SLIDE).forEach((group, index) => {
    const slide = new Slide();
    slide.heading(index === 0 ? 'People' : 'People, continued');
    slide.table(
      'People',
      { x: LEFT, y: BODY_TOP, w: WIDE, h: 0.46 + group.length * 0.52 },
      [3.0, 2.8, WIDE - 8.8, 3.0],
      ['Name', 'Part in this project', 'Organization', 'Contact'],
      group.map((person) => [person.name, person.role, person.organization, person.contact]),
      [],
    );
    slides.push(slide);
  });

  slides.forEach((slide, index) => {
    if (index > 0) slide.footer(outline.title, `${index + 1} of ${slides.length}`);
  });
  return slides;
}

function fill(count: number, entry: string): string {
  return Array.from({ length: count }, () => entry).join('');
}

const THEME = `${XML_HEAD}<a:theme ${A} name="Hi-Pointe"><a:themeElements><a:clrScheme name="Hi-Pointe"><a:dk1><a:srgbClr val="${PAGE}"/></a:dk1><a:lt1><a:srgbClr val="${WHITE}"/></a:lt1><a:dk2><a:srgbClr val="${PANEL}"/></a:dk2><a:lt2><a:srgbClr val="${SECONDARY}"/></a:lt2><a:accent1><a:srgbClr val="${CERULEAN}"/></a:accent1><a:accent2><a:srgbClr val="FF3D9E"/></a:accent2><a:accent3><a:srgbClr val="A06BFF"/></a:accent3><a:accent4><a:srgbClr val="${MUTED}"/></a:accent4><a:accent5><a:srgbClr val="${RULE}"/></a:accent5><a:accent6><a:srgbClr val="${RULE_FAINT}"/></a:accent6><a:hlink><a:srgbClr val="${CERULEAN}"/></a:hlink><a:folHlink><a:srgbClr val="A06BFF"/></a:folHlink></a:clrScheme><a:fontScheme name="Hi-Pointe"><a:majorFont><a:latin typeface="${DISPLAY}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${TEXT}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Hi-Pointe"><a:fillStyleLst>${fill(3, '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>')}</a:fillStyleLst><a:lnStyleLst>${[6350, 12700, 19050].map((width) => `<a:ln w="${width}"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>`).join('')}</a:lnStyleLst><a:effectStyleLst>${fill(3, '<a:effectStyle><a:effectLst/></a:effectStyle>')}</a:effectStyleLst><a:bgFillStyleLst>${fill(3, '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>')}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;

const LEVEL = (size: number, font: string): string => `<a:lvl1pPr marL="0" indent="0" algn="l"><a:buNone/><a:defRPr sz="${size}"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="${font}"/></a:defRPr></a:lvl1pPr>`;
const MASTER = `${XML_HEAD}<p:sldMaster ${A} ${R} ${P}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${PAGE}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${GROUP}</p:spTree></p:cSld><p:clrMap bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>${LEVEL(3200, DISPLAY)}</p:titleStyle><p:bodyStyle>${LEVEL(1800, TEXT)}</p:bodyStyle><p:otherStyle>${LEVEL(1800, TEXT)}</p:otherStyle></p:txStyles></p:sldMaster>`;
const LAYOUT = `${XML_HEAD}<p:sldLayout ${A} ${R} ${P} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${GROUP}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

function relationships(entries: Array<[type: string, target: string]>): string {
  return `${XML_HEAD}<Relationships xmlns="${PACKAGE}">${entries.map(([type, target], index) => `<Relationship Id="rId${index + 1}" Type="${type}" Target="${target}"/>`).join('')}</Relationships>`;
}

export function presentation(outline: Outline, logo: Uint8Array, createdIso: string): Uint8Array {
  const slides = slidesOf(outline);
  const numbers = slides.map((_, index) => index + 1);
  const part = (name: string, kind: string): string => `<Override PartName="${name}" ContentType="application/vnd.openxmlformats-officedocument.${kind}+xml"/>`;
  const contentTypes = `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>${part('/ppt/presentation.xml', 'presentationml.presentation.main')}${part('/ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster')}${part('/ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout')}${part('/ppt/theme/theme1.xml', 'theme')}${numbers.map((number) => part(`/ppt/slides/slide${number}.xml`, 'presentationml.slide')).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const deck = `${XML_HEAD}<p:presentation ${A} ${R} ${P}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${numbers.map((number) => `<p:sldId id="${255 + number}" r:id="rId${number + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${emu(SLIDE_WIDE)}" cy="${emu(SLIDE_TALL)}"/><p:notesSz cx="${emu(SLIDE_TALL)}" cy="${emu(10)}"/></p:presentation>`;
  const entries: ZipEntry[] = [
    ['[Content_Types].xml', contentTypes],
    ['_rels/.rels', relationships([[`${RELS}/officeDocument`, 'ppt/presentation.xml'], [`${PACKAGE}/metadata/core-properties`, 'docProps/core.xml']])],
    ['docProps/core.xml', coreProperties(outline.title, outline.preparedBy, createdIso)],
    ['ppt/presentation.xml', deck],
    ['ppt/_rels/presentation.xml.rels', relationships([[`${RELS}/slideMaster`, 'slideMasters/slideMaster1.xml'], [`${RELS}/theme`, 'theme/theme1.xml'], ...numbers.map((number): [string, string] => [`${RELS}/slide`, `slides/slide${number}.xml`])])],
    ['ppt/theme/theme1.xml', THEME],
    ['ppt/slideMasters/slideMaster1.xml', MASTER],
    ['ppt/slideMasters/_rels/slideMaster1.xml.rels', relationships([[`${RELS}/slideLayout`, '../slideLayouts/slideLayout1.xml'], [`${RELS}/theme`, '../theme/theme1.xml']])],
    ['ppt/slideLayouts/slideLayout1.xml', LAYOUT],
    ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', relationships([[`${RELS}/slideMaster`, '../slideMasters/slideMaster1.xml']])],
    ['ppt/media/logo.png', logo],
    ...outline.pictures.map((shown, index): ZipEntry => [`ppt/media/picture${index + 1}.jpg`, shown.data]),
  ];
  slides.forEach((slide, index) => {
    entries.push([`ppt/slides/slide${index + 1}.xml`, slide.xml()]);
    entries.push([`ppt/slides/_rels/slide${index + 1}.xml.rels`, relationships([[`${RELS}/slideLayout`, '../slideLayouts/slideLayout1.xml'], ...(slide.logo ? [[`${RELS}/image`, '../media/logo.png'] as [string, string]] : []), ...slide.photos.map((photo): [string, string] => [`${RELS}/image`, `../media/picture${photo + 1}.jpg`])])]);
  });
  return zipFiles(entries);
}
