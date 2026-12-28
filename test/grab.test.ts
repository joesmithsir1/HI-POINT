import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { LIMITS, type Pin, type Project } from '../src/shared/api';
import type { ProjectSummary } from '../src/shared/api';
import { CURRENT_PROJECT_KEY, lastOpenedFirst } from '../web/app/current-project';
import { clean, clip, GRAB_AREA, GRAB_DRAWING, GRAB_SELECTOR, GRAB_SKIP, grabbed, grabText, hash, isFigure, isItem, TITLE_WITHIN, titleLine, type GrabLine } from '../web/app/grab';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const line = (text: string, size = 14, bold = false): GrabLine => ({ text, size, bold });

describe('what a grabbed thing is called', () => {
  it('tidies text and cuts it at a word', () => {
    expect(clean('  two \n  words\t here ')).toBe('two words here');
    expect(clip('short', 10)).toBe('short');
    expect(clip('abcde', 5)).toBe('abcde');
    expect(clip('one two three four five', 16)).toBe('one two three…');
    expect(clip('one two three four five', 14)).toBe('one two three…');
    expect(clip('one two three four five', 14).length).toBeLessThanOrEqual(14);
    expect(clip('abcdefghijklmnopqrstuvwxyz', 10)).toBe('abcdefghi…');
    expect(clip('one two, three four', 10)).toBe('one two…');
  });

  it('gives the same short key for the same text and a different one for different text', () => {
    expect(hash('/a|Title')).toMatch(/^[0-9a-f]{8}$/);
    expect(hash('/a|Title')).toBe(hash('/a|Title'));
    expect(hash('/a|Title')).not.toBe(hash('/b|Title'));
    expect(hash('')).toBe('811c9dc5');
    expect(hash('a')).toBe('e40c292c');
  });

  it('names a table row by its section and row header and lists every other cell under its column', () => {
    expect(
      grabText({
        kind: 'row',
        heading: ' Zip codes ',
        rowHeader: '63139',
        cells: [
          { header: 'Zip code', value: '63139' },
          { header: 'Consumers', value: ' 4,210 ' },
          { header: 'Miles', value: '0.4' },
          { header: 'Note', value: '' },
        ],
      }),
    ).toEqual({ title: 'Zip codes: 63139', detail: 'Consumers: 4,210. Miles: 0.4.' });
    expect(grabText({ kind: 'row', heading: '', rowHeader: '', cells: [{ header: 'Store', value: 'CODES' }, { header: '', value: '1,401' }] })).toEqual({ title: 'CODES', detail: '1,401.' });
    expect(grabText({ kind: 'row', heading: 'Same', rowHeader: 'Same', cells: [] })).toEqual({ title: 'Same', detail: '' });
    expect(grabText({ kind: 'row', heading: 'H', rowHeader: '', cells: [] }).title).toBe('');
    expect(grabbed({ kind: 'row', heading: 'H', rowHeader: '', cells: [] }, '/a')).toBeNull();
    expect(grabbed({ kind: 'pair', heading: 'H', group: '', label: ' ', value: '—' }, '/a')).toBeNull();
  });

  it('names one figure by its label and value, inside its card when it has one', () => {
    expect(grabText({ kind: 'pair', heading: 'Consumers by age', group: 'Aged 21 to 34', label: 'Vape', value: '39%' })).toEqual({ title: 'Aged 21 to 34: Vape: 39%', detail: 'Consumers by age.' });
    expect(grabText({ kind: 'pair', heading: 'Statewide sales', group: '', label: 'Dispensary sales, 2025', value: '$1.51 billion' })).toEqual({ title: 'Dispensary sales, 2025: $1.51 billion', detail: 'Statewide sales.' });
  });

  it('names a card by its heading and keeps the rest as sentences, without repeating the heading', () => {
    expect(grabText({ kind: 'card', heading: 'St. Louis teams', title: 'St. Louis Blues', lines: ['St. Louis Blues', 'Next game', 'at Florida Panthers.'] })).toEqual({
      title: 'St. Louis Blues',
      detail: 'St. Louis teams. Next game. at Florida Panthers.',
    });
    expect(grabText({ kind: 'card', heading: 'Same', title: 'Same', lines: [] })).toEqual({ title: 'Same', detail: '' });
    expect(grabText({ kind: 'section', title: 'Statewide sales', lines: ['Statewide sales', 'By year', 'Is it up?'] })).toEqual({ title: 'Statewide sales', detail: 'By year. Is it up?' });
  });

  it('tells a figure from words', () => {
    expect(['42,710', '83%', '$50.00', '314-422-2997', '4.8'].map(isFigure)).toEqual([true, true, true, true, true]);
    expect(['7 facts', '$1.51 billion', 'Aged 21 to 34', 'Open', ''].map(isFigure)).toEqual([false, false, false, false, false]);
  });

  it('reads a card with no heading the way a person does: the largest words, joined to a larger figure', () => {
    expect(titleLine([line('Within 3 months', 12), line('Dogtown table', 16, true), line('March 17, 2027', 12)])).toEqual({ words: 1, figure: -1 });
    expect(titleLine([line('Label', 12, true), line('Other', 12)])).toEqual({ words: 0, figure: -1 });
    expect(titleLine([line('Other', 12), line('Label', 12, true)])).toEqual({ words: 1, figure: -1 });
    expect(titleLine([line('Aged 21 to 34', 12, true), line('42,710', 24), line('45% of consumers here', 12)])).toEqual({ words: 0, figure: 1 });
    expect(titleLine([line('Dogtown United', 16), line('314-422-2997', 16, true)])).toEqual({ words: 0, figure: -1 });
    expect(titleLine([line('42,710', 24), line('83%', 12)])).toEqual({ words: 0, figure: -1 });
    expect(titleLine([])).toEqual({ words: -1, figure: -1 });
    const late = [...Array.from({ length: TITLE_WITHIN }, (_, index) => line(`Small ${index}`, 12)), line('Large but late', 40)];
    expect(titleLine(late)).toEqual({ words: 0, figure: -1 });
    expect(grabText({ kind: 'sized', heading: 'Consumers by age', lines: [line('Aged 21 to 34', 12, true), line('42,710', 24), line('45% of consumers here', 12), line('Vape: 39%', 0)] })).toEqual({
      title: 'Aged 21 to 34: 42,710',
      detail: 'Consumers by age. 45% of consumers here. Vape: 39%.',
    });
    expect(grabText({ kind: 'sized', heading: 'Upcoming events', lines: [line('Within 3 months', 12), line('Dogtown table', 16, true)] })).toEqual({ title: 'Dogtown table', detail: 'Upcoming events. Within 3 months.' });
    expect(grabText({ kind: 'sized', heading: 'H', lines: [] })).toEqual({ title: '', detail: '' });
  });

  it('makes something that can be saved, or nothing', () => {
    const item = grabbed({ kind: 'pair', heading: 'Statewide sales', group: '', label: 'Sales', value: '$1' }, '/missouri-market-data')!;
    expect(item).toEqual({ itemKey: `grab:${hash('/missouri-market-data|Sales: $1')}`, title: 'Sales: $1', detail: 'Statewide sales.', path: '/missouri-market-data' });
    expect(grabbed({ kind: 'pair', heading: 'Statewide sales', group: '', label: 'Sales', value: '$1' }, '/other')!.itemKey).not.toBe(item.itemKey);
    expect(grabbed({ kind: 'card', heading: 'H', title: '  ', lines: ['x'] }, '/a')).toBeNull();
    expect(grabbed({ kind: 'pair', heading: '', group: '', label: '', value: '' }, '/a')).toBeNull();
    expect(grabbed({ kind: 'section', title: 'T', lines: [] }, 'https://elsewhere.test/a')).toBeNull();
    expect(grabbed({ kind: 'section', title: 'T', lines: [] }, '//elsewhere.test/a')).toBeNull();
    const long = grabbed({ kind: 'section', title: 'word '.repeat(100), lines: ['more '.repeat(400)] }, '/a')!;
    expect(long.title.length).toBeLessThanOrEqual(LIMITS.title);
    expect(long.detail.length).toBeLessThanOrEqual(LIMITS.detail);
    expect(long.title.endsWith('…')).toBe(true);
  });
});

describe('a grabbed thing in the workspace', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let gm: string;
  const send = (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> => site.signedIn(gm, path, write(method, body));

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
    await addAccount(database.db, 'gm', 'correct-horse-battery');
    gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  });

  afterAll(async () => {
    await database.close();
  });

  it('saves as a pin, goes onto a project, and sits on its board once however often it is put there', async () => {
    const item = grabbed({ kind: 'row', heading: 'Zip codes', rowHeader: '63139', cells: [{ header: 'Consumers', value: '4,210' }] }, '/local-demographics')!;
    const pinned = await send('POST', '/api/pins', item);
    expect(pinned.ok).toBe(true);
    expect((await pinned.json()) as Pin).toMatchObject(item);
    const project = (await (await send('POST', '/api/projects', { kind: 'project', title: 'Board', goal: '', eventDate: '' })).json()) as Project;
    const panel = { kind: 'material', refKey: item.itemKey, title: item.title };
    expect((await send('POST', `/api/projects/${project.id}/panels`, panel)).status).toBe(404);
    expect((await send('POST', `/api/projects/${project.id}/materials`, item)).ok).toBe(true);
    for (let attempt = 0; attempt < 3; attempt += 1) expect((await send('POST', `/api/projects/${project.id}/panels`, panel)).ok).toBe(true);
    const after: Project = await (await site.signedIn(gm, `/api/projects/${project.id}`)).json();
    expect(after.panels.filter((entry) => entry.kind === 'material').map((entry) => [entry.refKey, entry.title])).toEqual([[item.itemKey, 'Zip codes: 63139']]);
    expect(after.materialList.map((material) => material.itemKey)).toEqual([item.itemKey]);
    expect((await send('POST', `/api/projects/${project.id}/panels`, { kind: 'note', title: 'One' })).ok).toBe(true);
    expect((await send('POST', `/api/projects/${project.id}/panels`, { kind: 'note', title: 'One' })).ok).toBe(true);
    const notes: Project = await (await site.signedIn(gm, `/api/projects/${project.id}`)).json();
    expect(notes.panels.filter((entry) => entry.kind === 'note')).toHaveLength(2);
  });
});

describe('the grab tool on the page', () => {
  it('takes rows, single figures, list entries, cards and whole sections, and leaves the bars, windows and forms alone', () => {
    for (const part of ['tbody tr', 'dl > div', 'li', 'figure', 'article', '[class$="-card"]', '[class$="-entry"]', '.plate']) expect(GRAB_SELECTOR.split(', '), part).toContain(part);
    expect(GRAB_SELECTOR.split(', ').at(-1)).toBe('.plate');
    for (const part of ['.masthead', 'nav', 'dialog', '.phone-bar', '.app-bar', '.grab-bar', 'form']) expect(GRAB_SKIP.split(', '), part).toContain(part);
  });

  it('is on every page of the main window, saves what is clicked instead of following it, and turns off with Escape', () => {
    expect(read('web/app/Shell.tsx')).toMatch(/<GrabTool on=\{grabbing\} setOn=\{setGrabbing\} \/>\s*<SaveWindow \/>/);
    expect(read('web/app/Shell.tsx')).toMatch(/<button class="tab tab-grab" type="button" aria-pressed=\{grabbing\} data-hint="Press this, then click anything[^"]*" onClick=\{\(\) => setGrabbing\(!grabbing\)\}>/);
    const tool = read('web/app/parts/GrabTool.tsx');
    expect(tool).toContain("document.addEventListener('click', press, true);");
    expect(tool).toContain("document.removeEventListener('click', press, true);");
    expect(tool).toMatch(/event\.preventDefault\(\);\s*event\.stopPropagation\(\);/);
    expect(tool).toContain('for (let from: Element | null = target; from !== null && item === null; from = grabOuter(from)) item = grabbed(grabSource(from), location.pathname + location.hash);');
    expect(tool).toContain("if (event.key === 'Escape' && document.querySelector('dialog[open]') === null) setOn(false);");
    expect(tool).toContain('askWhere({ title: item?.title ?? titleAt(target), item, drawing });');
    expect(tool).not.toMatch(/savePin|keepPicture/);
    expect(tool).toContain("document.documentElement.removeAttribute('data-grabbing');");
    expect(tool.match(/\busers?\b/gi)).toBeNull();
    const dom = read('web/app/grab-dom.ts');
    expect(dom).toContain("if (display === 'none') return;");
    expect(dom).toContain('const closed = node instanceof HTMLDetailsElement && !node.open;');
    expect(dom).toContain('const inPage = (element: Element | null): Element | null => (element === null || element.closest(GRAB_AREA) === null ? null : element);');
    expect(dom).toContain('if (element.matches(GRAB_SELECTOR) || oneOfMany(element)) return inPage(element);');
    expect(GRAB_AREA.split(', ')).toEqual(['main', '.stage']);
    const css = read('web/app/styles/grab.css');
    expect(css).toMatch(/\[data-grab-over\] \{\s*outline: 2px solid var\(--magenta\);/);
    expect(css).toMatch(/@media \(max-width: 699px\) \{\s*\.grab-bar \{\s*bottom: calc\(76px \+ env\(safe-area-inset-bottom\)\);/);
    expect(read('web/app/styles/index.css')).toContain("@import './grab.css';");
  });

  it('counts one of a set of tiles or cards as a thing of its own, and never a lone label or a whole page', () => {
    expect([isItem(['Consumers', '94,940']), isItem(['Consumers']), isItem([]), isItem(['word '.repeat(200), 'more'])]).toEqual([true, false, false, false]);
  });

  it('saves charts, maps, tables and cards as pictures, drawn on this device and kept as a small file', () => {
    expect(GRAB_DRAWING.split(', ')).toEqual(expect.arrayContaining(['.exportable', 'table', 'svg']));
    expect(read('web/app/parts/GrabTool.tsx')).toContain('const drawing = pictureTarget(event.target);');
    expect(read('web/app/save-store.ts')).toContain('const small = blob === null ? null : await shrinkPicture(blob);');
    const drawing = read('web/app/grab-picture.ts');
    expect(drawing).toContain("if (ground !== 'none' && !ground.includes('url('))");
    expect(drawing).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
    expect(read('web/app/pictures-store.ts')).toContain("return result.status === 409 ? 'full' : null;");
  });

  it('asks where a saved thing goes, saves nothing until a place is chosen, and can be undone', () => {
    const pin = read('web/app/parts/PinButton.tsx');
    expect(pin).toContain('onClick={() => askWhere({ title: item.title, item, drawing: null })}');
    expect(pin).not.toMatch(/savePin|addMaterial/);
    const page = read('web/app/parts/SaveWindow.tsx');
    for (const words of ['Where does this go?', 'You had this open last', 'Start a new project with it', 'Keep it for any project', 'Undo', 'Cancel']) expect(page, words).toContain(words);
    expect(page).toContain("{asked.item !== null && asked.drawing !== null && (");
    const app = read('web/app/main.tsx') + read('web/app/pages/DeskPage.tsx') + read('web/app/Shell.tsx') + read('web/app/parts/PhonePage.tsx');
    expect(app.match(/<SaveWindow \/>/g)).toHaveLength(4);
    expect(CURRENT_PROJECT_KEY).toBe('hp-grab-project');
    const project = (id: number, archived = false) => ({ id, archived }) as ProjectSummary;
    expect(lastOpenedFirst([project(1), project(2, true), project(3)], 3).map((entry) => entry.id)).toEqual([3, 1]);
    const store = read('web/app/projects-store.ts');
    expect(store).toMatch(/export async function putOnBoard\(projectId: number, item: PinInput, view\?: \{ x: number; y: number; w: number \}\): Promise<boolean> \{\s*if \(!\(await addMaterial\(projectId, item\)\)\) return false;\s*return changeProject\(projectId, 'POST', '\/panels', \{ kind: 'material', refKey: item\.itemKey, title: item\.title\.slice\(0, LIMITS\.panelTitle\), view \}\);/);
  });

  it('starts a project from an idea card, with the idea as the goal, the card as material and its contacts as partners', () => {
    const cards = read('web/app/parts/IdeaRolodex.tsx');
    expect(cards).toContain("const created = await createProject({ kind: 'project', title: card.title.slice(0, LIMITS.projectTitle), goal: card.idea.slice(0, LIMITS.projectGoal), eventDate: '' });");
    expect(cards).toContain('await addMaterial(created.id, pinOf(card));');
    expect(cards).toContain("for (const contact of linked) await changeProject(created.id, 'POST', '/partners', partnerInput(contact));");
    expect(cards).toContain('navigate(`/workspace/projects/${created.id}`);');
  });
});
