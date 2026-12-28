import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { LIMITS, type Plans, type Project, type ProjectShape } from '../src/shared/api';
import { blankSection, EMPTY_SHAPE, EVENT_TYPE, partsFor, SHAPE_PARTS, SHAPE_PURPOSES, SHAPE_REACHES, SHAPE_SCALES, SHAPE_TYPES, shapeChanges, YEARS_SCALE } from '../src/shared/project-shape';
import { addable, builtFrom, linksIn, projectPlaces, sortedIdeas } from '../web/app/plans';
import { matchRoute } from '../web/app/sections';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

type Built = Plans & { projectId: number };

let database: LocalDatabase;
let site: TestSite;
let tim: string;
let gm: string;

const send = (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, token = tim): Promise<Response> => site.signedIn(token, path, write(method, body));

async function change<T = Plans>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const response = await send(method, `/api/plans${path}`, body);
  expect([method, path, response.ok]).toEqual([method, path, true]);
  return response.json();
}

const idea = async (title: string, note = ''): Promise<number> => (await change('POST', '/ideas', { title, note })).ideas.find((entry) => entry.title === title)!.id;
const projectOf = async (id: number, token = tim): Promise<Project> => (await site.signedIn(token, `/api/projects/${id}`)).json();
const shaped = (part: Partial<ProjectShape>): ProjectShape => ({ ...EMPTY_SHAPE, ...part });

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  for (const name of ['tim', 'gm']) await addAccount(database.db, name, 'correct-horse-battery');
  tim = sessionToken(await site.signIn('tim', 'correct-horse-battery'));
  gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
});

afterAll(async () => {
  await database.close();
});

describe('ideas', () => {
  it('stand on their own until they are used, and are seen only by their owner', async () => {
    const id = await idea('Pianos', 'See https://example.com/a, and https://example.com/a');
    const plans = (await (await site.signedIn(tim, '/api/plans')).json()) as Plans;
    expect(sortedIdeas(plans).loose.map((entry) => entry.id)).toContain(id);
    expect(linksIn(plans.ideas[0]!.note)).toEqual(['https://example.com/a']);
    expect(((await (await site.signedIn(gm, '/api/plans')).json()) as Plans).ideas).toEqual([]);
    expect((await send('PATCH', `/api/plans/ideas/${id}`, { title: 'Taken', note: '' }, gm)).status).toBe(404);
    expect((await send('DELETE', `/api/plans/ideas/${id}`, undefined, gm)).status).toBe(404);
    expect((await send('POST', '/api/plans/ideas', { ideaIds: [id], title: 'Taken' }, gm)).status).toBe(404);
  });

  it('refuses an empty idea, an unknown one and too many at once', async () => {
    expect((await send('POST', '/api/plans/ideas', { title: '  ' })).status).toBe(400);
    expect((await send('POST', '/api/plans/ideas', { ideaIds: [99_999], title: 'None' })).status).toBe(404);
    expect((await send('POST', '/api/plans/ideas', { ideaIds: Array.from({ length: LIMITS.ideasPerBuild + 1 }, (_each, index) => index + 1), title: 'Many' })).status).toBe(400);
  });

  it('come together in one project, and one idea can feed more than one', async () => {
    const [snow, neighbors] = [await idea('Snow', 'Which streets'), await idea('Neighbors')];
    const first = await change<Built>('POST', '/ideas', { ideaIds: [snow, neighbors], title: 'Winter' });
    const second = await change<Built>('POST', '/ideas', { ideaIds: [snow], title: 'Salt' });
    expect(builtFrom(second.ideas, first.projectId)).toEqual(['Snow', 'Neighbors']);
    expect(second.ideas.find((entry) => entry.id === snow)!.projectIds).toEqual([first.projectId, second.projectId]);
    const project = await projectOf(first.projectId);
    expect(project.ideaList.map((entry) => [entry.text, entry.status])).toEqual([['Snow', 'kept'], ['Neighbors', 'kept']]);
    expect(project.sections.map((section) => [section.heading, section.body])).toEqual([['Snow', 'Which streets']]);
    await change('POST', '/ideas', { ideaIds: [snow], projectId: first.projectId });
    expect((await projectOf(first.projectId)).ideaList).toHaveLength(2);
    expect((await send('POST', '/api/plans/ideas', { ideaIds: [snow], projectId: 99_999 })).status).toBe(404);
  });
});

describe('long-term plans', () => {
  it('climb in steps that hold ideas and projects, and a project takes the place of the ideas it was built from', async () => {
    const [water, sponsor] = [await idea('Hand out water'), await idea('Sponsor an artist')];
    let plans = await change('POST', '', { title: 'Artists' });
    const plan = () => plans.plans.find((entry) => entry.title === 'Artists')!;
    plans = await change('POST', `/${plan().id}/steps`, { title: 'Get involved', period: 'The first year' });
    plans = await change('POST', `/${plan().id}/steps`, { title: 'More', period: '' });
    const [one, two] = plan().steps.map((step) => step.id);
    plans = await change('POST', `/steps/${one}/items`, { ideaId: water });
    plans = await change('POST', `/steps/${two}/items`, { ideaId: sponsor });
    expect(addable(plans, [], plan().steps[0]!).ideas.map((entry) => entry.id)).not.toContain(water);
    const built = await change<Built>('POST', '/ideas', { ideaIds: [sponsor, water], title: 'Paint Louis' });
    plans = built;
    expect(plan().steps.map((step) => step.items.map((item) => [item.ideaId, item.projectId]))).toEqual([[[null, built.projectId]], []]);
    plans = await change('POST', `/steps/${two}/items`, { projectId: built.projectId });
    expect(projectPlaces(plans.plans, built.projectId).map(({ step }) => step.title)).toEqual(['More']);
    plans = await change('PATCH', `/steps/${two}`, { move: 'earlier' });
    expect(plan().steps.map((step) => step.title)).toEqual(['More', 'Get involved']);
    expect((await send('PATCH', `/api/plans/steps/${two}`, { title: 'Taken', period: '' }, gm)).status).toBe(404);
    expect((await send('POST', `/api/plans/${plan().id}/steps`, { title: 'Taken' }, gm)).status).toBe(404);
    expect((await send('DELETE', `/api/plans/items/${plan().steps[0]!.items[0]!.id}`, undefined, gm)).status).toBe(404);
    plans = await change('DELETE', `/${plan().id}`);
    expect(plans.plans.some((entry) => entry.title === 'Artists')).toBe(false);
    expect((await projectOf(built.projectId)).title).toBe('Paint Louis');
  });
});

describe('starting a project', () => {
  it('works with nothing but a name', async () => {
    const { projectId } = await change<Built>('POST', '/ideas', { ideaIds: [], title: 'Just a name', goal: '', eventDate: '', shape: EMPTY_SHAPE, longTerm: false });
    expect(await projectOf(projectId)).toMatchObject({ title: 'Just a name', shape: null, shapeChanges: [], sections: [], stage: 'brainstorm' });
  });

  it('keeps every answer, opens a page and the rules for each piece, and can begin a long-term plan', async () => {
    const pianos = await idea('Painted pianos', 'Where');
    const shape = shaped({ type: EVENT_TYPE, scale: YEARS_SCALE, reach: 'St. Louis', purposes: ['Support artists', 'My own reason'], parts: ['Artists', 'A public event', 'Balloons'] });
    const built = await change<Built>('POST', '/ideas', { ideaIds: [pianos], title: 'Pianos on the street', goal: 'Because', eventDate: '2027-06-21', shape, longTerm: true });
    const project = await projectOf(built.projectId);
    expect(project).toMatchObject({ kind: 'event', goal: 'Because', eventDate: '2027-06-21', shape });
    expect(project.shapeChanges.map((entry) => entry.text)).toEqual(['Started']);
    expect(project.sections.map((section) => section.heading)).toEqual(['Painted pianos', 'Artists', 'A public event', 'Balloons']);
    expect(project.sections[2]!.body).toBe('Where:\n\nWhen:\n\nHow many people:\n\nPermits:');
    expect(project.materialList.map((material) => material.path)).toEqual(['/organizations', '/missouri-regulations/city-of-st-louis/public-events']);
    expect(projectPlaces(built.plans, built.projectId).map(({ plan }) => plan.title)).toEqual(['Pianos on the street']);
  });

  it('can change shape at any time, keeps what was written, and records how it grew', async () => {
    const { projectId } = await change<Built>('POST', '/ideas', { ideaIds: [], title: 'Grows', shape: shaped({ scale: 'One day', parts: ['Music', 'Food and drink'] }) });
    const before = await projectOf(projectId);
    const food = before.sections.find((section) => section.heading === 'Food and drink')!;
    await send('PATCH', `/api/projects/${projectId}/sections/${food.id}`, { heading: food.heading, body: 'Tacos' });
    const response = await send('POST', `/api/projects/${projectId}/shape`, shaped({ scale: 'A year', parts: ['Artists'] }));
    expect(response.status).toBe(200);
    const after = (await response.json()) as Project;
    expect(after.sections.map((section) => section.heading)).toEqual(['Food and drink', 'Artists']);
    expect(after.shapeChanges[0]!.text).toBe('Length: from One day to A year\nPieces added: Artists\nPieces taken out: Music, Food and drink');
    await send('POST', `/api/projects/${projectId}/shape`, shaped({ scale: 'A year', parts: ['Artists'] }));
    expect((await projectOf(projectId)).shapeChanges).toHaveLength(2);
    expect((await send('POST', `/api/projects/${projectId}/shape`, { type: 'x' })).status).toBe(400);
    expect((await send('POST', `/api/projects/${projectId}/shape`, EMPTY_SHAPE, gm)).status).toBe(404);
    const copy = (await (await send('POST', `/api/projects/${projectId}/copy`, {})).json()) as Project;
    expect(copy.shape).toEqual(after.shape);
  });

  it('refuses a bad date or shape and starts nothing', async () => {
    const count = async () => (await database.db.prepare('SELECT COUNT(*) AS n FROM projects').first<{ n: number }>())!.n;
    const before = await count();
    for (const wrong of [{ eventDate: 'soon' }, { shape: { type: 1 } }, { shape: shaped({ parts: Array.from({ length: LIMITS.shapeChoices + 1 }, (_each, index) => String(index)) }) }, { longTerm: 'yes' }, { title: '' }])
      expect((await send('POST', '/api/plans/ideas', { ideaIds: [], title: 'Bad', ...wrong })).status, JSON.stringify(wrong)).toBe(400);
    expect(await count()).toBe(before);
  });

  it('offers choices that fit, and every rule it links to is a page on this site', () => {
    for (const options of [SHAPE_TYPES, SHAPE_SCALES, SHAPE_REACHES, SHAPE_PURPOSES, SHAPE_PARTS]) {
      expect(new Set(options.map((option) => option.label)).size).toBe(options.length);
      for (const option of options) expect(option.label.length).toBeLessThanOrEqual(LIMITS.shapeLabel);
    }
    for (const part of SHAPE_PARTS) {
      expect(blankSection(part.label)).toMatch(/:$/);
      if (part.material !== undefined) expect(matchRoute(part.material.path).kind, part.material.path).toBe('section');
    }
    expect(shapeChanges(EMPTY_SHAPE, EMPTY_SHAPE)).toEqual([]);
    for (const type of [...SHAPE_TYPES.map((option) => option.label), '', 'My own kind']) expect(partsFor(type).map((part) => part.label).sort(), type).toEqual(SHAPE_PARTS.map((part) => part.label).sort());
    expect(partsFor(EVENT_TYPE)[0]!.label).toBe('A public event');
    expect(matchRoute('/workspace/plans').kind).toBe('plans');
    expect(matchRoute('/workspace/start').kind).toBe('start');
  });

  it('asks one thing at a time, starting with what he wants to do, and brings up saved ideas last', () => {
    const page = readFileSync(join(ROOT, 'web/app/pages/StartProjectPage.tsx'), 'utf8');
    const asked = ['What do you want to do?', '<KindField', '<LengthField', '<ReachField', '<PurposeField', 'why do this?', '<PartsField', 'Does an idea you saved belong in it?'].map((question) => page.indexOf(question, page.indexOf('const pages')));
    expect(asked.every((at) => at > 0)).toBe(true);
    expect(asked).toEqual([...asked].sort((a, b) => a - b));
    expect(page.slice(asked[0], asked[1])).not.toContain('ideas');
  });
});
