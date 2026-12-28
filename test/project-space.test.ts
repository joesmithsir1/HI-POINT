import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LIMITS, type Plans, type Project, type ProjectShape } from '../src/shared/api';
import { BASE_SPOTS, isFilled, startingSpots } from '../src/shared/project-space';
import { EMPTY_SHAPE, SHAPE_PARTS } from '../src/shared/project-shape';
import { initials, notPlaced, ringPlace, spotLook, spotPlaces } from '../web/app/space';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5]).toString('base64');

let database: LocalDatabase;
let site: TestSite;
let tim: string;
let gm: string;
let id: number;

const send = (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, token = tim): Promise<Response> => site.signedIn(token, path, write(method, body));
const status = async (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, token = tim): Promise<number> => (await send(method, `/api/projects/${id}${path}`, body, token)).status;
const read = async (projectId = id, token = tim): Promise<Project> => (await site.signedIn(token, `/api/projects/${projectId}`)).json();

async function change(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Project> {
  const response = await send(method, `/api/projects/${id}${path}`, body);
  expect([method, path, response.status]).toEqual([method, path, 200]);
  return response.json();
}

async function picture(token: string, title: string): Promise<number> {
  const response = await site.signedIn(token, '/api/pictures', write('POST', { title, width: 10, height: 10, data: JPEG }));
  return ((await response.json()) as Array<{ id: number }>)[0]!.id;
}

const spotOf = (project: Project, kind: string): number => project.spots.find((spot) => spot.kind === kind)!.spot;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  for (const name of ['tim', 'gm']) await addAccount(database.db, name, 'correct-horse-battery');
  tim = sessionToken(await site.signIn('tim', 'correct-horse-battery'));
  gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  id = ((await (await send('POST', '/api/projects', { kind: 'project', title: 'Pianos', goal: '', eventDate: '' })).json()) as Project).id;
});

afterAll(async () => {
  await database.close();
});

describe('the project space', () => {
  it('gives every new project its spots, all empty', async () => {
    const project = await read();
    expect(project.spots.map((spot) => spot.name)).toEqual(BASE_SPOTS.map((spot) => spot.name));
    expect(project.spots.map((spot) => isFilled(project, spot))).toEqual(BASE_SPOTS.map(() => false));
    expect(project.things).toEqual([]);
  });

  it('takes its spots from the answers in Start a project, and follows them when they change', async () => {
    const shape = (parts: string[]): ProjectShape => ({ ...EMPTY_SHAPE, parts });
    const started = (await (await send('POST', '/api/plans/ideas', { ideaIds: [], title: 'Shaped', shape: shape(['Artists', 'Music', 'Balloons']) })).json()) as Plans & { projectId: number };
    const names = async (): Promise<string[]> => (await read(started.projectId)).spots.map((spot) => spot.name);
    expect(await names()).toEqual(['Who', 'Where', 'What we do', 'How people hear', 'What it costs', 'Music', 'Balloons']);
    await send('POST', `/api/projects/${started.projectId}/shape`, shape(['Artists', 'Balloons', 'Something free or discounted', 'Food and drink']));
    expect(await names()).toEqual(['Who', 'Where', 'What we do', 'How people hear', 'What it costs', 'Balloons', 'Promotion', 'Food and drink']);
    const balloons = (await read(started.projectId)).spots.find((spot) => spot.name === 'Balloons')!.spot;
    await send('POST', `/api/projects/${started.projectId}/things`, { kind: 'words', title: 'Red ones', spot: balloons });
    await send('POST', `/api/projects/${started.projectId}/shape`, shape([]));
    expect(await names()).toContain('Balloons');
    expect(await names()).not.toContain('Food and drink');
    for (const part of SHAPE_PARTS) expect(startingSpots(shape([part.label])).length, part.label).toBeGreaterThanOrEqual(5);
  });

  it('places words, saved things and pictures, moves them, and takes them off without losing them', async () => {
    const where = spotOf(await read(), 'where');
    const hear = spotOf(await read(), 'hear');
    let project = await change('POST', '/things', { kind: 'words', title: 'Our store', spot: where });
    expect(isFilled(project, project.spots.find((spot) => spot.kind === 'where')!)).toBe(true);
    await change('POST', '/materials', { itemKey: 'fact:one', title: 'A fact', detail: 'About it', path: '/hi-pointe' });
    expect(notPlaced(await read()).map((item) => item.title)).toEqual(['A fact']);
    project = await change('POST', '/things', { kind: 'material', refKey: 'fact:one', title: 'A fact', spot: where });
    expect(notPlaced(project)).toEqual([]);
    const thing = project.things.find((entry) => entry.refKey === 'fact:one')!;
    project = await change('PATCH', `/things/${thing.id}`, { spot: hear });
    expect(spotLook(project, project.spots.find((spot) => spot.kind === 'hear')!).words).toEqual(['A fact']);
    project = await change('PATCH', `/things/${thing.id}`, { spot: null });
    expect(notPlaced(project).map((item) => item.title)).toEqual(['A fact']);
    await change('POST', '/things', { kind: 'material', refKey: 'fact:one', title: 'A fact', spot: where });
    project = await change('DELETE', `/materials/${project.materialList[0]!.id}`);
    expect(project.things.map((entry) => entry.title)).toEqual(['Our store']);
  });

  it('keeps one picture in the middle, and lets the people on the project see it and nobody else', async () => {
    const [first, second, theirs] = [await picture(tim, 'First'), await picture(tim, 'Second'), await picture(gm, 'Theirs')];
    await change('POST', '/things', { kind: 'picture', refKey: `picture:${first}`, title: 'First', spot: 0 });
    let project = await change('POST', '/things', { kind: 'picture', refKey: `picture:${second}`, title: 'Second', spot: 0 });
    expect(project.things.filter((thing) => thing.spot === 0).map((thing) => thing.title)).toEqual(['Second']);
    expect(notPlaced(project).map((item) => item.title)).toEqual(['First']);
    expect(await status('POST', '/things', { kind: 'picture', refKey: `picture:${theirs}`, title: 'Theirs', spot: null })).toBe(404);
    const see = async (): Promise<number> => (await site.signedIn(gm, `/api/pictures/${second}/image`)).status;
    expect(await see()).toBe(404);
    const accounts = (await (await site.signedIn(tim, '/api/accounts')).json()) as Array<{ id: number; name: string }>;
    await change('POST', '/members', { accountId: accounts.find((account) => account.name === 'Name of gm')!.id });
    expect(await see()).toBe(200);
    await change('DELETE', `/members/${accounts.find((account) => account.name === 'Name of gm')!.id}`);
    await site.signedIn(tim, `/api/pictures/${second}`, write('DELETE'));
    project = await read();
    expect(project.things.some((thing) => thing.refKey === `picture:${second}`)).toBe(false);
  });

  it('fills Who, What we do and What it costs from the people, the kept ideas and the costs', async () => {
    await change('POST', '/partners', { name: 'Joe Jackson and Morgan Cameron' });
    let project = await change('POST', '/ideas', { text: 'Leave one at the park' });
    expect(isFilled(project, project.spots.find((spot) => spot.kind === 'do')!)).toBe(false);
    await change('PATCH', `/ideas/${project.ideaList[0]!.id}`, { status: 'kept' });
    project = await change('POST', '/costs', { name: 'Moving', amountCents: 45000 });
    const look = (kind: string) => spotLook(project, project.spots.find((spot) => spot.kind === kind)!);
    expect(look('who').faces.map((face) => face.initials)).toEqual(['JJ']);
    expect(look('do').words).toEqual(['Leave one at the park']);
    expect(look('cost').words).toEqual(['$450.00']);
    expect(initials('The Hi-Pointe Theatre')).toBe('HP');
  });

  it('adds, renames and removes spots, and what was on a removed one goes back to the edge', async () => {
    let project = await change('POST', '/spots', { name: 'Tuning' });
    const tuning = project.spots.at(-1)!;
    expect(tuning).toMatchObject({ kind: 'other', name: 'Tuning' });
    await change('POST', '/things', { kind: 'words', title: 'Every spring', spot: tuning.spot });
    project = await change('PATCH', `/spots/${tuning.spot}`, { name: 'Care' });
    expect(project.spots.at(-1)!.name).toBe('Care');
    project = await change('DELETE', `/spots/${tuning.spot}`);
    expect(notPlaced(project).map((item) => item.title)).toContain('Every spring');
    project = await change('DELETE', `/spots/${spotOf(project, 'promotion')}`);
    expect(project.spots.some((spot) => spot.kind === 'promotion')).toBe(false);
    project = await change('POST', '/spots', { name: 'Promotion' });
    expect(project.spots.at(-1)!.kind).toBe('promotion');
  });

  it('refuses a stranger, an unknown spot, words in the middle and an unknown kind', async () => {
    const project = await read();
    expect(await status('POST', '/things', { kind: 'words', title: 'No', spot: 999 })).toBe(400);
    expect(await status('POST', '/things', { kind: 'words', title: 'No', spot: 0 })).toBe(400);
    expect(await status('POST', '/things', { kind: 'map', title: 'No' })).toBe(400);
    expect(await status('POST', '/things', { kind: 'material', refKey: 'fact:none', title: 'No' })).toBe(404);
    expect(await status('POST', '/spots', { name: '' })).toBe(400);
    expect(await status('PATCH', '/spots/999', { name: 'No' })).toBe(404);
    expect(await status('POST', '/things', { kind: 'words', title: 'No' }, gm)).toBe(404);
    expect(await status('DELETE', `/things/${project.things[0]!.id}`, undefined, gm)).toBe(404);
  });

  it('goes along when a project is copied', async () => {
    const before = await read();
    const copy = (await (await send('POST', `/api/projects/${id}/copy`, {})).json()) as Project;
    expect(copy.spots).toEqual(before.spots);
    expect(copy.things.map((thing) => [thing.spot, thing.title])).toEqual(before.things.map((thing) => [thing.spot, thing.title]));
  });

  it('lays the spots out around the middle without one covering another, and lights the part of the ring beside each', () => {
    for (let count = 1; count <= LIMITS.spotsPerProject; count += 1) {
      const places = spotPlaces(count);
      expect(places).toHaveLength(count);
      expect(new Set(places.map((at) => `${at.x > 50}:${at.y.toFixed(3)}`)).size).toBe(count);
      expect(new Set(places.map((_at, index) => ringPlace(index, count))).size).toBe(count);
    }
    expect([0, 1, 2, 3, 4, 5].map((index) => ringPlace(index, 6))).toEqual([5, 4, 3, 0, 1, 2]);
  });
});
