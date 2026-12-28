import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { CompanyChapter, CompanyItem, Project, SearchHit } from '../src/shared/api';
import { chapterGrid, companyGrid } from '../web/app/company-export';
import { fitInside, jpegSize, projectOutline, type OutlinePicture } from '../web/app/export/outline';
import { presentation, slidesOf } from '../web/app/export/powerpoint';
import { PICTURE_ROOM, wordDocument } from '../web/app/export/word';
import { listGrid } from '../web/app/lists';
import { allText, canSearch, cleanQuery, countText, groupHits, marked, openWay, totalText, whereText } from '../web/app/search';
import { unzip, xmlProblem } from './support/unzip';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const decoder = new TextDecoder();
const NOON = 1_797_876_000;

function jpeg(width: number, height: number): Uint8Array {
  return Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xdb, 0, 3, 0, 0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);
}

describe('reading a picture size', () => {
  it('reads the width and height from a JPEG, past the blocks before them', () => {
    expect(jpegSize(jpeg(1600, 1200))).toEqual({ width: 1600, height: 1200 });
    expect(jpegSize(jpeg(300, 4000))).toEqual({ width: 300, height: 4000 });
    const progressive = jpeg(640, 480);
    progressive[26] = 0xc2;
    expect(jpegSize(progressive)).toEqual({ width: 640, height: 480 });
    const table = jpeg(640, 480);
    table[26] = 0xc4;
    expect(jpegSize(table)).toBeNull();
    expect(jpegSize(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(jpegSize(jpeg(0, 10))).toBeNull();
    expect(jpegSize(new Uint8Array())).toBeNull();
    const broken = jpeg(640, 480);
    broken[1] = 0xd9;
    expect(jpegSize(broken)).toBeNull();
  });

  it('fits a picture inside the room it has, keeping its shape', () => {
    expect(fitInside(1600, 1200, { wide: 6.5, tall: 7 })).toEqual({ wide: 6.5, tall: 4.875 });
    expect(fitInside(1000, 2000, { wide: 6.5, tall: 7 })).toEqual({ wide: 3.5, tall: 7 });
    expect(PICTURE_ROOM).toEqual({ wide: 6.5, tall: 7 });
  });
});

describe('board pictures in the finished files', () => {
  const project = {
    id: 1, kind: 'project', title: 'Patio', goal: '', stage: 'plan', eventDate: '', copiedFrom: '', copyUnseen: false, ownerName: 'A', isOwner: true, archived: false,
    createdAt: 1, updatedAt: 1, ideas: 0, materials: 0, tasksDone: 0, tasksTotal: 0, budgetCents: null, memberNames: ['A'], panels: [],
    members: [{ accountId: 1, name: 'A', isOwner: true, isSelf: true }], partners: [], ideaList: [], materialList: [], sections: [], tasks: [], shopping: [], milestones: [], costs: [], spots: [], things: [], shape: null, shapeChanges: [],
  } as Project;
  const pictures: OutlinePicture[] = [
    { title: 'Front window', width: 1600, height: 1200, data: jpeg(1600, 1200) },
    { title: 'Tall sign & "door"', width: 600, height: 1600, data: jpeg(600, 1600) },
  ];
  const outline = projectOutline(project, NOON, pictures);
  const logo = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

  function sound(files: Map<string, Uint8Array>): void {
    for (const [name, data] of files) if (name.endsWith('.xml') || name.endsWith('.rels')) expect([name, xmlProblem(decoder.decode(data))]).toEqual([name, null]);
    for (const [name] of files) {
      if (!name.endsWith('.rels')) continue;
      const folder = name.replace(/_rels\/[^/]+$/, '');
      for (const [, target] of decoder.decode(files.get(name)!).matchAll(/Target="([^"]+)"/g)) {
        const resolved: string[] = [];
        for (const part of `${folder}${target}`.split('/')) part === '..' ? resolved.pop() : resolved.push(part);
        expect(files.has(resolved.join('/')), `${name} points to ${target}`).toBe(true);
      }
    }
  }

  it('carries no pictures unless they are given', () => {
    expect(projectOutline(project, NOON).pictures).toEqual([]);
    const plain = unzip(wordDocument(projectOutline(project, NOON), logo, '2026-12-21T18:00:00Z'));
    expect([...plain.keys()].some((name) => name.endsWith('.jpg'))).toBe(false);
    expect(decoder.decode(plain.get('word/document.xml')!)).not.toContain('>Pictures<');
  });

  it('puts each picture in the Word file under Pictures, sized to the page, with its name beneath', () => {
    const files = unzip(wordDocument(outline, logo, '2026-12-21T18:00:00Z'));
    sound(files);
    expect([...files.get('word/media/picture1.jpg')!]).toEqual([...pictures[0]!.data]);
    expect([...files.get('word/media/picture2.jpg')!]).toEqual([...pictures[1]!.data]);
    expect(decoder.decode(files.get('[Content_Types].xml')!)).toContain('<Default Extension="jpg" ContentType="image/jpeg"/>');
    const doc = decoder.decode(files.get('word/document.xml')!);
    expect(doc.indexOf('>Pictures</w:t>')).toBeLessThan(doc.indexOf('>People</w:t>'));
    expect(doc).toContain('<a:blip r:embed="rId10"/>');
    expect(doc).toContain('<a:blip r:embed="rId11"/>');
    expect(doc).toContain(`<wp:extent cx="${6.5 * 914400}" cy="${4.875 * 914400}"/>`);
    expect(doc).toContain(`<wp:extent cx="${Math.round(2.625 * 914400)}" cy="${7 * 914400}"/>`);
    expect(doc).toContain('>Tall sign &amp; &quot;door&quot;</w:t>');
    const ids = [...doc.matchAll(/<wp:docPr id="(\d+)"/g)].map((match) => match[1]);
    expect(ids).toEqual(['1', '2', '3']);
  });

  it('gives each picture its own slide, centered and sized to fit', () => {
    const slides = slidesOf(outline);
    const titles = slides.map((slide) => /name="Title"[\s\S]*?<a:t>([^<]*)<\/a:t>/.exec(slide.xml())?.[1]);
    expect(titles.slice(1)).toEqual(['Front window', 'Tall sign &amp; &quot;door&quot;', 'People']);
    expect(slides[1]!.photos).toEqual([0]);
    expect(slides[2]!.photos).toEqual([1]);
    const files = unzip(presentation(outline, logo, '2026-12-21T18:00:00Z'));
    sound(files);
    expect(decoder.decode(files.get('[Content_Types].xml')!)).toContain('<Default Extension="jpg" ContentType="image/jpeg"/>');
    expect(decoder.decode(files.get('ppt/slides/_rels/slide3.xml.rels')!)).toContain('Target="../media/picture2.jpg"');
    expect(decoder.decode(files.get('ppt/slides/_rels/slide1.xml.rels')!)).not.toContain('picture');
    const second = decoder.decode(files.get('ppt/slides/slide2.xml')!);
    expect(second).toContain('<a:blip r:embed="rId2"/>');
    const slide3 = decoder.decode(files.get('ppt/slides/slide3.xml')!);
    const offset = /<p:pic>[\s\S]*?<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(slide3)!.slice(1).map(Number);
    const wide = (13.333 - 1.8);
    expect(offset[3]).toBe(Math.round((6.6 - 2.1) * 914400));
    expect(Math.abs(offset[0]! * 2 + offset[2]! - (0.9 * 2 + wide) * 914400)).toBeLessThan(3);
  });
});

describe('exports for lists and company facts', () => {
  it('turns a list into rows with every field of its kind and whether it is done', () => {
    const item = { id: 1, name: 'Craft fair', about: 'Makers market', contact: 'Pat', place: 'Tower Grove', held: 'May', attendance: '4,000', audience: 'Families', link: 'https://example.com', note: '', doneAt: NOON };
    expect(listGrid({ kind: 'events', items: [item, { ...item, id: 2, name: 'Art walk', doneAt: null }] })).toEqual({
      headers: ['Event', 'When it is held', 'Where', 'Attendance', 'Who attends', 'What it is', 'Organizer', 'Link', 'Note', 'Looked into'],
      rows: [
        ['Craft fair', 'May', 'Tower Grove', '4,000', 'Families', 'Makers market', 'Pat', 'https://example.com', '', 'Yes, December 21, 2026'],
        ['Art walk', 'May', 'Tower Grove', '4,000', 'Families', 'Makers market', 'Pat', 'https://example.com', '', 'No'],
      ],
    });
    expect(listGrid({ kind: 'collaborators', items: [] }).headers).toEqual(['Name', 'What they do', 'Who they reach', 'Where they are', 'Phone or email', 'Link', 'Note', 'Contacted']);
  });

  it('turns a chapter, or every chapter, into rows', () => {
    const item = (id: number, change: Partial<CompanyItem> = {}): CompanyItem => ({ id, label: `Label ${id}`, value: `Value ${id}`, detail: '', source: 'Source', happenedOn: '', headline: false, rowsTitle: '', rows: [], updatedAt: null, updatedBy: '', ...change });
    const facts: CompanyChapter = { slug: 'who', title: 'Who Hi-Pointe is', point: '', kind: 'facts', asOf: '2026-12-20', updatedAt: null, updatedBy: '', items: [item(1, { detail: 'More' })] };
    const story: CompanyChapter = { slug: 'story', title: 'The story', point: '', kind: 'timeline', asOf: '2026-12-20', updatedAt: null, updatedBy: '', items: [item(2, { happenedOn: '2019-10-05' })] };
    expect(chapterGrid(facts)).toEqual({ headers: ['Fact', 'Value', 'Detail', 'Source'], rows: [['Label 1', 'Value 1', 'More', 'Source']] });
    expect(chapterGrid(story)).toEqual({ headers: ['Date', 'Event', 'What happened', 'Detail', 'Source'], rows: [['October 5, 2019', 'Label 2', 'Value 2', '', 'Source']] });
    expect(companyGrid([facts, story])).toEqual({
      headers: ['Chapter', 'Date', 'Fact or event', 'Value', 'Detail', 'Source'],
      rows: [['Who Hi-Pointe is', '', 'Label 1', 'Value 1', 'More', 'Source'], ['The story', 'October 5, 2019', 'Label 2', 'Value 2', '', 'Source']],
    });
  });

  it('puts the export buttons on each list, each chapter and the company page', () => {
    expect(read('web/app/parts/WorkLists.tsx')).toContain('<Exportable title={`${text.title}: ${list.title}`} rows={() => Promise.resolve(listGrid(list))}>');
    const company = read('web/app/parts/CompanyProfile.tsx');
    expect(company).toContain('<Exportable title="Hi-Pointe Cannabis: every fact in every chapter" rows={() => Promise.resolve(companyGrid(chapters))}>');
    expect(company).toContain('rows={() => Promise.resolve(chapterGrid(chapter))}>');
    expect(read('web/app/export/download.ts')).toContain('make(projectOutline(project, Math.floor(now.getTime() / 1000), await boardPictures(project)), logo,');
  });
});

describe('the search panel', () => {
  const hit = (kind: SearchHit['kind'], open: string, where = ''): SearchHit => ({ kind, key: `${kind}:${open}`, title: 'T', detail: '', where, open, done: false });

  it('cleans what is typed and waits for two letters', () => {
    expect(cleanQuery('  patio   party ')).toBe('patio party');
    expect(cleanQuery('x'.repeat(100))).toHaveLength(80);
    expect([canSearch(''), canSearch('a'), canSearch('ab')]).toEqual([false, false, true]);
  });

  it('groups hits in a fixed order with counts, and says how many in all', () => {
    const groups = groupHits([hit('todo', '#a'), hit('project', '/p'), hit('todo', '#b')], ['todo']);
    expect(groups.map((group) => [group.title, group.hits.length, countText(group)])).toEqual([['Projects and events', 1, '1'], ['To-dos', 2, '2+']]);
    expect(totalText(groups)).toBe('3+ matches in 2 parts of the workspace');
    expect([allText(groups), allText(groupHits([hit('pin', '/x')], []))]).toEqual(['3+', '1']);
    expect(totalText(groupHits([hit('pin', 'https://x.test')], []))).toBe('1 match in 1 part of the workspace');
    expect(totalText([])).toBe('Nothing found.');
  });

  it('opens each hit the right way and writes dates out', () => {
    expect([openWay(hit('project', '/workspace/projects/3')), openWay(hit('todo', '#workspace-todos')), openWay(hit('pin', 'https://x.test')), openWay(hit('pin', '/market'))]).toEqual(['page', 'section', 'web', 'site']);
    expect([whereText(hit('event', '#x', '2027-04-10')), whereText(hit('project', '/p', 'Task in Patio'))]).toEqual(['April 10, 2027', 'Task in Patio']);
  });

  it('marks every place the words appear, whatever the capitals', () => {
    expect(marked('Lantern and lanterns', 'lantern')).toEqual([
      { text: 'Lantern', match: true },
      { text: ' and ', match: false },
      { text: 'lantern', match: true },
      { text: 's', match: false },
    ]);
    expect(marked('none here', 'x')).toEqual([{ text: 'none here', match: false }]);
    expect(marked('abc', '')).toEqual([{ text: 'abc', match: false }]);
  });
});
