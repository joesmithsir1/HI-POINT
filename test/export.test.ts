import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32 as nodeCrc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Project } from '../src/shared/api';
import { fileName, inGroups, packed, pages, paragraphsOf, projectOutline } from '../web/app/export/outline';
import { presentation, slidesOf } from '../web/app/export/powerpoint';
import { wordDocument } from '../web/app/export/word';
import { xmlText } from '../web/app/export/xml';
import { crc32, zipFiles } from '../web/app/export/zip';
import { unzip, xmlProblem } from './support/unzip';

const NOON_CENTRAL_DECEMBER_20_2026 = 1797789600;
const CREATED = '2026-12-20T18:00:00Z';
const logo = new Uint8Array(readFileSync(join(ROOT, 'web/app/export/hi-pointe-logo.png')));
const decoder = new TextDecoder();
const LONG = Array.from({ length: 30 }, (_, index) => `Sentence number ${index + 1} is filler text in the long section.`).join(' ');

const project: Project = {
  id: 7,
  kind: 'event',
  title: 'Test event: "quoted" title?',
  goal: 'First goal paragraph.\n\nSecond goal paragraph, with A & B.',
  stage: 'final',
  eventDate: '2027-04-17',
  ownerName: 'Owner Name',
  isOwner: true,
  archived: false,
  copiedFrom: '',
  copyUnseen: false,
  panels: [],
  shopping: [],
  milestones: [],
  costs: [],
  spots: [],
  things: [],
  shape: null,
  shapeChanges: [],
  budgetCents: null,
  createdAt: NOON_CENTRAL_DECEMBER_20_2026,
  updatedAt: NOON_CENTRAL_DECEMBER_20_2026,
  ideas: 0,
  materials: 2,
  tasksDone: 1,
  tasksTotal: 3,
  memberNames: ['Owner Name', 'Member Name'],
  members: [
    { accountId: 1, name: 'Owner Name', isOwner: true, isSelf: true },
    { accountId: 2, name: 'Member Name', isOwner: false, isSelf: false },
  ],
  partners: [{ id: 1, name: 'Partner Name', organization: 'Org & Sons <Test>', role: 'Food', contact: '555-0100' }],
  ideaList: [],
  materialList: [
    { id: 1, itemKey: 'a', title: 'Fact title', detail: 'Fact detail', path: '/competitors', note: ' Note text. ', addedBy: 'Owner Name', createdAt: 1 },
    { id: 2, itemKey: 'b', title: 'Fact with a title only', detail: '', path: '/local-demographics', note: '', addedBy: 'Owner Name', createdAt: 2 },
  ],
  sections: [
    { id: 1, heading: 'First section', body: `First line.\nSame paragraph.\n\n${LONG}` },
    { id: 2, heading: 'Empty section', body: '   ' },
  ],
  tasks: [
    { id: 1, text: 'Finished task', ownerName: 'Member Name', dueOn: '2027-03-01', status: 'done', doneAt: NOON_CENTRAL_DECEMBER_20_2026, createdAt: 1 },
    { id: 2, text: 'Open task', ownerName: '', dueOn: '', status: 'not_started', doneAt: null, createdAt: 2 },
    { id: 3, text: 'Task with \u0007a bell', ownerName: 'Owner Name', dueOn: '2027-03-20', status: 'waiting', doneAt: null, createdAt: 3 },
  ],
};
const outline = projectOutline(project, NOON_CENTRAL_DECEMBER_20_2026);
const text = (files: Map<string, Uint8Array>, name: string): string => decoder.decode(files.get(name)!);

function expectSoundPackage(files: Map<string, Uint8Array>): void {
  for (const [name, data] of files) {
    if (name.endsWith('.xml') || name.endsWith('.rels')) expect([name, xmlProblem(decoder.decode(data))]).toEqual([name, null]);
  }
  for (const [, part] of text(files, '[Content_Types].xml').matchAll(/PartName="\/([^"]+)"/g)) expect(files.has(part!), part).toBe(true);
  for (const [name] of files) {
    if (!name.endsWith('.rels')) continue;
    const folder = name.replace(/_rels\/[^/]+$/, '');
    for (const [, target] of text(files, name).matchAll(/Target="([^"]+)"/g)) {
      const parts = `${folder}${target}`.split('/');
      const resolved: string[] = [];
      for (const part of parts) part === '..' ? resolved.pop() : resolved.push(part);
      expect(files.has(resolved.join('/')), `${name} points to ${target}`).toBe(true);
    }
  }
}

describe('the zip container', () => {
  it('stores every file whole, with a checksum that matches and names in UTF-8', () => {
    const files = unzip(zipFiles([['a/één.xml', '<a/>'], ['b.bin', new Uint8Array([0, 1, 2, 255])], ['empty', new Uint8Array()]]));
    expect([...files.keys()]).toEqual(['a/één.xml', 'b.bin', 'empty']);
    expect(decoder.decode(files.get('a/één.xml')!)).toBe('<a/>');
    expect([...files.get('b.bin')!]).toEqual([0, 1, 2, 255]);
    expect(crc32(logo)).toBe(nodeCrc32(logo));
  });
});

describe('text placed in a file', () => {
  it('is escaped, and characters a file cannot hold are dropped', () => {
    expect(xmlText('Org & Sons <Test> "quoted"')).toBe('Org &amp; Sons &lt;Test&gt; &quot;quoted&quot;');
    expect(xmlText('Task \u0007with\u0000 a bell\ttoday \u{1F389}')).toBe('Task with a bell\ttoday \u{1F389}');
  });
});

describe('the outline both files are made from', () => {
  it('carries the title, date, people and the day it was prepared, with dates written out', () => {
    expect(outline).toMatchObject({
      title: 'Test event: "quoted" title?',
      kindLine: 'Event, April 17, 2027',
      goal: ['First goal paragraph.', 'Second goal paragraph, with A & B.'],
      preparedBy: 'Owner Name, Member Name',
      preparedOn: 'December 20, 2026',
      taskSummary: '1 of 3 done',
    });
    expect(projectOutline({ ...project, kind: 'project', eventDate: '' }, NOON_CENTRAL_DECEMBER_20_2026).kindLine).toBe('Project');
  });

  it('lists open tasks before finished ones, with who, when and whether each is done', () => {
    expect(outline.tasks).toEqual([
      { text: 'Open task', who: '', due: '', status: 'Not started', done: false },
      { text: 'Task with \u0007a bell', who: 'Owner Name', due: 'March 20, 2027', status: 'Waiting', done: false },
      { text: 'Finished task', who: 'Member Name', due: 'March 1, 2027', status: 'Done December 20, 2026', done: true },
    ]);
  });

  it('lists the owner, the members and then the outside partners', () => {
    expect(outline.people).toEqual([
      { name: 'Owner Name', role: 'Project owner', organization: '', contact: '' },
      { name: 'Member Name', role: 'Project member', organization: '', contact: '' },
      { name: 'Partner Name', role: 'Food', organization: 'Org & Sons <Test>', contact: '555-0100' },
    ]);
  });

  it('breaks section text into paragraphs at blank lines and leaves out a section with no text', () => {
    expect(outline.sections.map((section) => section.heading)).toEqual(['First section']);
    expect(outline.sections[0]!.paragraphs).toEqual(['First line. Same paragraph.', LONG]);
    expect(paragraphsOf('One.\r\n\r\n\r\nTwo.\n \nThree.')).toEqual(['One.', 'Two.', 'Three.']);
    expect(outline.facts).toEqual([
      { title: 'Fact title', detail: 'Fact detail', note: 'Note text.' },
      { title: 'Fact with a title only', detail: '', note: '' },
    ]);
  });

  it('names the file after the whole title, without characters a file name cannot hold', () => {
    expect(fileName('Test event: "quoted" title?', 'Plan', 'docx')).toBe('Test event quoted title - Plan.docx');
    expect(fileName('  ../..  ', 'Presentation', 'pptx')).toBe('Project - Presentation.pptx');
    expect(fileName('A'.repeat(200), 'Plan', 'docx')).toBe(`${'A'.repeat(80)} - Plan.docx`);
  });
});

describe('fitting text on slides', () => {
  it('splits long text at the end of a sentence, fills each slide, and loses nothing', () => {
    const parts = pages(['Short opening.', LONG], 800, 6);
    expect(parts.length).toBe(3);
    expect(parts[0]![0]).toBe('Short opening.');
    expect(parts[0]!.length).toBe(2);
    for (const part of parts) {
      expect(part.join('').length).toBeLessThanOrEqual(800);
      for (const piece of part) expect(piece.endsWith('.')).toBe(true);
    }
    expect(parts.flat().join(' ')).toBe(`Short opening. ${LONG}`);
  });

  it('puts no more than the allowed number of paragraphs on a slide', () => {
    expect(pages(['a', 'b', 'c', 'd', 'e'], 800, 2)).toEqual([['a', 'b'], ['c', 'd'], ['e']]);
    expect(pages([], 800, 6)).toEqual([]);
  });

  it('splits text with no sentence ends between words, and a single unbroken run by length', () => {
    const words = Array.from({ length: 60 }, () => 'word').join(' ');
    const split = pages([words], 100, 6);
    expect(split.every((part) => part.join('').length <= 100)).toBe(true);
    expect(split.flat().join(' ')).toBe(words);
    expect(pages(['x'.repeat(250)], 100, 6).flat().join('')).toBe('x'.repeat(250));
  });

  it('groups items by the room they take and by count', () => {
    expect(packed([3, 3, 3, 9, 1], (height) => height, 6)).toEqual([[3, 3], [3], [9], [1]]);
    expect(inGroups([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

describe('the Word document', () => {
  const files = unzip(wordDocument(outline, logo, CREATED));
  const body = text(files, 'word/document.xml');

  it('is a complete package: every part listed is there, every link resolves, and every part is sound', () => {
    expect([...files.keys()]).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'docProps/core.xml',
      'word/document.xml',
      'word/_rels/document.xml.rels',
      'word/styles.xml',
      'word/settings.xml',
      'word/footer1.xml',
      'word/footer2.xml',
      'word/media/logo.png',
    ]);
    expectSoundPackage(files);
    expect([...files.get('word/media/logo.png')!]).toEqual([...logo]);
  });

  it('holds the title, the goal, every section, fact, task and person, in that order', () => {
    const order = [
      'Event, April 17, 2027',
      'Test event: &quot;quoted&quot; title?',
      'Second goal paragraph, with A &amp; B.',
      'Prepared by ',
      'December 20, 2026',
      'First section',
      'Sentence number 30 is filler text in the long section.',
      'Supporting facts',
      'Fact title',
      'Note text.',
      'Fact with a title only',
      'Tasks',
      '1 of 3 done',
      'Open task',
      'Task with a bell',
      'Finished task',
      'Done December 20, 2026',
      'People',
      'Project owner',
      'Org &amp; Sons &lt;Test&gt;',
      '555-0100',
    ];
    const places = order.map((piece) => body.indexOf(piece.startsWith('Sentence') ? `${piece}<` : `>${piece}<`));
    expect(places.every((place) => place >= 0), JSON.stringify(order.filter((_, index) => places[index]! < 0))).toBe(true);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  it('puts the title and page number in the footer of every page after the cover', () => {
    expect(text(files, 'word/footer1.xml')).toContain('>Test event: &quot;quoted&quot; title?<');
    expect(text(files, 'word/footer1.xml')).toContain(' PAGE ');
    expect(body).toContain('<w:footerReference w:type="first" r:id="rId5"/>');
    expect(body).toContain('<w:titlePg/>');
    expect(text(files, 'word/footer2.xml')).not.toContain('<w:t');
  });

  it('leaves out the facts and tasks headings when there are none', () => {
    const bare = text(unzip(wordDocument(projectOutline({ ...project, materialList: [], tasks: [] }, NOON_CENTRAL_DECEMBER_20_2026), logo, CREATED)), 'word/document.xml');
    expect(bare).not.toContain('>Supporting facts<');
    expect(bare).not.toContain('>Tasks<');
    expect(bare).toContain('>People<');
  });
});

describe('the PowerPoint presentation', () => {
  const files = unzip(presentation(outline, logo, CREATED));
  const slideNames = [...files.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  const slides = slideNames.map((name) => text(files, name));
  const titles = slides.map((slide) => /name="Title"[\s\S]*?<a:t>([^<]*)<\/a:t>(?:[\s\S]*?<a:t>([^<]*)<\/a:t>)?/.exec(slide)!);

  it('is a complete package: every part listed is there, every link resolves, and every part is sound', () => {
    expectSoundPackage(files);
    expect(slideNames.length).toBe(slidesOf(outline).length);
    expect(text(files, 'ppt/presentation.xml').match(/<p:sldId /g)!.length).toBe(slideNames.length);
    expect(text(files, 'ppt/_rels/presentation.xml.rels').match(/\/slide"/g)!.length).toBe(slideNames.length);
    expect(text(files, '[Content_Types].xml').match(/presentationml\.slide\+xml/g)!.length).toBe(slideNames.length);
  });

  it('opens with the logo, the date, the title and a short goal, and uses the logo nowhere else', () => {
    expect(slides[0]).toContain('<p:pic>');
    expect(titles[0]!.slice(1)).toEqual(['Event, April 17, 2027', 'Test event: &quot;quoted&quot; title?']);
    expect(slides[0]).toContain('First goal paragraph. Second goal paragraph, with A &amp; B.');
    expect(slides[0]).toContain('Prepared by Owner Name, Member Name, December 20, 2026');
    expect(slideNames.map((name) => text(files, name.replace('slides/', 'slides/_rels/') + '.rels').includes('/image"'))).toEqual([true, ...slideNames.slice(1).map(() => false)]);
  });

  it('gives each section its own slides, continues long text on the next one, and keeps every sentence', () => {
    expect(titles.map((title) => title[1])).toEqual([
      'Event, April 17, 2027',
      'First section',
      'First section, continued',
      'First section, continued',
      'Supporting facts',
      'Tasks',
      'Timeline',
      'People',
    ]);
    const all = slides.join('');
    for (let number = 1; number <= 30; number += 1) expect(all.split(`Sentence number ${number} is filler text in the long section.`).length, String(number)).toBe(2);
  });

  it('numbers every slide after the first and repeats the title in its footer', () => {
    expect(slides[0]).not.toContain('name="Slide number"');
    slides.slice(1).forEach((slide, index) => {
      expect(slide).toContain(`<a:t>${index + 2} of ${slides.length}</a:t>`);
      expect(slide).toContain('name="Footer"');
    });
  });

  it('moves a long goal to its own slide, and continues tasks past seven rows on another slide', () => {
    const long = { ...project, goal: LONG, tasks: Array.from({ length: 9 }, (_, index) => ({ id: index, text: `Task ${index + 1}`, ownerName: '', dueOn: '', status: 'not_started' as const, doneAt: null, createdAt: index })) };
    const made = unzip(presentation(projectOutline(long, NOON_CENTRAL_DECEMBER_20_2026), logo, CREATED));
    const each = [...made.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map((name) => text(made, name));
    expect(each[0]).not.toContain('Sentence number 1 ');
    expect(each[1]).toContain('<a:t>What this is for</a:t>');
    const taskSlides = each.filter((slide) => slide.includes('name="Tasks"'));
    expect(taskSlides.map((slide) => slide.match(/<a:t>Task \d+<\/a:t>/g)!.length)).toEqual([7, 2]);
    expect(taskSlides[1]).toContain('<a:t>Tasks, continued</a:t>');
  });
});
