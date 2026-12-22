import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { LIMITS, PICTURE_PATH, PICTURE_REF, pictureIdOf, type AccountName, type Picture, type Pin, type Project, type ShoppingItem } from '../src/shared/api';
import { ADDABLE, PANEL_TITLES } from '../web/app/board';
import { hash } from '../web/app/grab';
import {
  addressOf,
  BLANK_SHOPPING,
  draftOf,
  fitSide,
  lineCents,
  linkPin,
  parsePrice,
  pictureTitle,
  priceText,
  shoppingInput,
  shoppingSummary,
  shoppingTotals,
  SHRINK_QUALITIES,
  SHRINK_SIDES,
  shrinkPlan,
  siteOf,
  sizeText,
  storeSearches,
  titleOfAddress,
} from '../web/app/outside';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const item = (overrides: Partial<ShoppingItem>): ShoppingItem => ({ id: 1, name: 'Thing', url: '', priceCents: null, quantity: 1, note: '', boughtAt: null, addedBy: 'A', createdAt: 0, ...overrides });

describe('a pasted address', () => {
  it('is kept when it is a secure web address, with https added when left off', () => {
    expect(addressOf('  https://www.example.com/a?b=1  ')).toBe('https://www.example.com/a?b=1');
    expect(addressOf('www.example.com/page')).toBe('https://www.example.com/page');
    expect(addressOf('example.com')).toBe('https://example.com');
    expect(addressOf('HTTPS://Example.com/x')).toBe('HTTPS://Example.com/x');
    expect(addressOf('example.com:8443/x')).toBe('https://example.com:8443/x');
    for (const bad of ['', '   ', 'http://example.com', 'two words.com', 'example.com/two words', 'javascript:alert(1)', 'data:text/html,a.b', 'example.com:port/x', 'mailto:a@b.test', 'ftp://example.com', 'localhost', 'https://nodots', '/workspace', `example.com/${'x'.repeat(LIMITS.path)}`]) {
      expect(addressOf(bad), bad.slice(0, 30)).toBeNull();
    }
  });

  it('is named from its page words and its site', () => {
    expect(siteOf('https://www.Amazon.com/x')).toBe('amazon.com');
    expect(siteOf('https://shop.example.co.uk:8443/x')).toBe('shop.example.co.uk');
    expect(titleOfAddress('https://www.amazon.com/Lifetime-Folding-Table-6-foot/dp/B0000000?ref=x')).toBe('Lifetime Folding Table 6 foot, amazon.com');
    expect(titleOfAddress('https://www.stltoday.com/news/local/a-long-story_name%20here.html#top')).toBe('A long story name here, stltoday.com');
    expect(titleOfAddress('https://example.com/')).toBe('example.com');
    expect(titleOfAddress('https://example.com/p/12345')).toBe('example.com');
    expect(titleOfAddress('https://example.com/%E0%A4%A')).toBe('example.com');
  });

  it('becomes a pin that opens the address, keyed by the address', () => {
    expect(linkPin('example.com/big-spring-sale', '')).toEqual({ itemKey: `link:${hash('https://example.com/big-spring-sale')}`, title: 'Big spring sale, example.com', detail: 'example.com', path: 'https://example.com/big-spring-sale' });
    expect(linkPin('example.com/big-spring-sale', '  My   name ')!.title).toBe('My name');
    expect(linkPin('example.com/a', '')!.itemKey).not.toBe(linkPin('example.com/b', '')!.itemKey);
    expect(linkPin('http://example.com', 'x')).toBeNull();
    expect(linkPin('example.com/a', 'x'.repeat(400))!.title).toHaveLength(LIMITS.title);
  });
});

describe('a shopping list', () => {
  it('reads a typed price as dollars and cents', () => {
    expect(['12', '12.5', '12.50', '$1,299.99', ' 0.05 ', '0'].map(parsePrice)).toEqual([1200, 1250, 1250, 129999, 5, 0]);
    expect(['', 'twelve', '12.505', '-3', '1.2.3', '12 dollars', '1000001'].map(parsePrice)).toEqual([null, null, null, null, null, null, null]);
    expect(parsePrice('1000000')).toBe(LIMITS.priceCents);
    expect(priceText(129999)).toBe('$1,299.99');
    expect(priceText(5)).toBe('$0.05');
    expect(priceText(0)).toBe('$0.00');
  });

  it('adds up what is listed, what is spent and what is left', () => {
    const items = [item({ priceCents: 6499, quantity: 2, boughtAt: 5 }), item({ id: 2, priceCents: 1250, quantity: 4 }), item({ id: 3 }), item({ id: 4, boughtAt: 9 })];
    expect(lineCents(items[0]!)).toBe(12998);
    expect(lineCents(items[2]!)).toBeNull();
    const totals = shoppingTotals(items);
    expect(totals).toEqual({ items: 4, bought: 2, listedCents: 17998, spentCents: 12998, leftCents: 5000, unpriced: 2, percent: 50 });
    expect(shoppingSummary(totals)).toBe('2 of 4 bought, $129.98 spent of $179.98 listed, 2 with no price');
    expect(shoppingSummary(shoppingTotals([item({ priceCents: 100 })]))).toBe('0 of 1 bought, $0.00 spent of $1.00 listed');
    expect(shoppingTotals([])).toEqual({ items: 0, bought: 0, listedCents: 0, spentCents: 0, leftCents: 0, unpriced: 0, percent: 0 });
  });

  it('offers a store search for a named item and none for a blank one', () => {
    expect(storeSearches('Folding table & chairs')).toEqual([
      { store: 'Amazon', address: 'https://www.amazon.com/s?k=Folding%20table%20%26%20chairs' },
      { store: 'Google Shopping', address: 'https://www.google.com/search?tbm=shop&q=Folding%20table%20%26%20chairs' },
    ]);
    expect(storeSearches('   ')).toEqual([]);
  });

  it('checks what was typed before it is sent', () => {
    expect(shoppingInput(BLANK_SHOPPING)).toEqual({ problem: 'Enter what to buy.' });
    expect(shoppingInput({ ...BLANK_SHOPPING, name: 'A', price: 'ten' })).toEqual({ problem: 'Enter the price as dollars and cents, such as 24.99.' });
    expect(shoppingInput({ ...BLANK_SHOPPING, name: 'A', quantity: '1.5' })).toEqual({ problem: 'Enter how many as a whole number.' });
    expect(shoppingInput({ ...BLANK_SHOPPING, name: 'A', quantity: '0' })).toEqual({ problem: 'Enter how many as a whole number.' });
    expect(shoppingInput({ ...BLANK_SHOPPING, name: 'A', quantity: '10000' })).toEqual({ problem: 'Enter how many as a whole number.' });
    expect(shoppingInput({ ...BLANK_SHOPPING, name: 'A', link: 'http://x.test' })).toEqual({ problem: 'The store link must be a web address, such as https://www.example.com/item.' });
    expect(shoppingInput({ name: ' Table ', price: '$64.99', quantity: ' 2 ', link: 'store.example.com/t', note: ' wide ' })).toEqual({
      input: { name: 'Table', url: 'https://store.example.com/t', priceCents: 6499, quantity: 2, note: 'wide' },
    });
    expect(shoppingInput({ ...BLANK_SHOPPING, name: 'A', quantity: '' })).toEqual({ input: { name: 'A', url: '', priceCents: null, quantity: 1, note: '' } });
    expect(draftOf(item({ name: 'T', priceCents: 6499, quantity: 2, url: 'https://s.test/t', note: 'n' }))).toEqual({ name: 'T', price: '64.99', quantity: '2', link: 'https://s.test/t', note: 'n' });
    expect(draftOf(item({})).price).toBe('');
    expect(draftOf(item({ priceCents: 6450 })).price).toBe('64.50');
  });
});

describe('making a picture smaller', () => {
  it('fits the long side and keeps the shape', () => {
    expect(fitSide({ width: 4000, height: 3000 }, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitSide({ width: 3000, height: 4000 }, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitSide({ width: 600, height: 400 }, 1600)).toEqual({ width: 600, height: 400 });
    expect(fitSide({ width: 1600, height: 1600 }, 1600)).toEqual({ width: 1600, height: 1600 });
    expect(fitSide({ width: 10000, height: 3 }, 1600)).toEqual({ width: 1600, height: 1 });
  });

  it('tries the largest size first, each quality in turn, then smaller sizes', () => {
    const plan = shrinkPlan({ width: 4000, height: 3000 }, LIMITS.pictureSide);
    expect(plan).toHaveLength(SHRINK_SIDES.length * SHRINK_QUALITIES.length);
    expect(plan[0]).toEqual({ width: 1600, height: 1200, quality: 0.86 });
    expect(plan[SHRINK_QUALITIES.length - 1]).toEqual({ width: 1600, height: 1200, quality: 0.56 });
    expect(plan[SHRINK_QUALITIES.length]).toEqual({ width: 1280, height: 960, quality: 0.86 });
    expect(plan.at(-1)).toEqual({ width: 480, height: 360, quality: 0.56 });
    for (let index = 1; index < plan.length; index += 1) expect(plan[index]!.width * 1000 - plan[index]!.quality).toBeLessThan(plan[index - 1]!.width * 1000 - plan[index - 1]!.quality + 1000);
    expect(shrinkPlan({ width: 600, height: 400 }, 1600)[0]).toEqual({ width: 600, height: 400, quality: 0.86 });
  });

  it('states a size and names a picture from its file', () => {
    expect([999, 1000, 277335, 2729276].map(sizeText)).toEqual(['999 bytes', '1 KB', '277 KB', '2,729 KB']);
    expect(pictureTitle('IMG_2041-front_window.JPEG')).toBe('IMG 2041 front window');
    expect(pictureTitle('.jpg')).toBe('Picture');
    expect(pictureTitle(`${'x'.repeat(400)}.png`)).toHaveLength(LIMITS.title);
    expect([PICTURE_REF(12), PICTURE_PATH(12)]).toEqual(['picture:12', '/api/pictures/12/image']);
    expect(['picture:12', 'picture:0', 'picture:x', 'grab:12', 'picture:12 '].map(pictureIdOf)).toEqual([12, null, null, null, null]);
  });
});

describe('links, shopping and pictures on the server', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let gm: string;
  let owner: string;
  let accounts: AccountName[];
  let project: Project;
  const idOf = (name: string): number => accounts.find((account) => account.name === name)!.id;
  const send = (token: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> => site.signedIn(token, path, write(method, body));
  const detail = async (token: string, id: number): Promise<Project> => (await site.signedIn(token, `/api/projects/${id}`)).json();
  const jpeg = (length: number, fill = 7): string => Buffer.from(Uint8Array.from({ length }, (_, index) => (index < 3 ? [0xff, 0xd8, 0xff][index]! : (index * fill) % 251))).toString('base64');
  const pictures = async (token: string): Promise<Picture[]> => (await site.signedIn(token, '/api/pictures')).json();

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
    for (const name of ['gm', 'owner']) await addAccount(database.db, name, 'correct-horse-battery');
    gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    owner = sessionToken(await site.signIn('owner', 'correct-horse-battery'));
    accounts = await (await site.signedIn(gm, '/api/accounts')).json();
    project = (await (await send(gm, 'POST', '/api/projects', { kind: 'project', title: 'Patio', goal: '', eventDate: '' })).json()) as Project;
  });

  afterAll(async () => {
    await database.close();
  });

  it('keeps a pasted link as a pin that can go onto a board', async () => {
    const pin = linkPin('www.example.com/string-lights-48-foot', '')!;
    const saved = await send(gm, 'POST', '/api/pins', pin);
    expect(saved.ok).toBe(true);
    expect((await saved.json()) as Pin).toMatchObject({ title: 'String lights 48 foot, example.com', path: 'https://www.example.com/string-lights-48-foot' });
    expect((await send(gm, 'POST', `/api/projects/${project.id}/materials`, pin)).ok).toBe(true);
    expect((await send(gm, 'POST', `/api/projects/${project.id}/panels`, { kind: 'material', refKey: pin.itemKey, title: pin.title })).ok).toBe(true);
    expect((await detail(gm, project.id)).materialList[0]!.path).toBe('https://www.example.com/string-lights-48-foot');
  });

  it('keeps a shopping list on a project: add, change, tick and remove', async () => {
    site.now = 1_800_000_000;
    expect((await detail(gm, project.id)).shopping).toEqual([]);
    expect((await send(gm, 'POST', `/api/projects/${project.id}/shopping`, { name: ' Folding table ', priceCents: 6499, quantity: 2, url: 'https://store.example.com/t', note: 'wide' })).ok).toBe(true);
    expect((await send(gm, 'POST', `/api/projects/${project.id}/shopping`, { name: 'Lights' })).ok).toBe(true);
    const [table, lights] = (await detail(gm, project.id)).shopping;
    expect(table).toMatchObject({ name: 'Folding table', priceCents: 6499, quantity: 2, url: 'https://store.example.com/t', note: 'wide', boughtAt: null, addedBy: 'Name of gm', createdAt: 1_800_000_000 });
    expect(lights).toMatchObject({ name: 'Lights', priceCents: null, quantity: 1, url: '', note: '' });
    const bad: unknown[] = [{}, { name: '' }, { name: 'A', url: 'http://x.test' }, { name: 'A', url: '/workspace' }, { name: 'A', priceCents: -1 }, { name: 'A', priceCents: 12.5 }, { name: 'A', priceCents: LIMITS.priceCents + 1 }, { name: 'A', quantity: 0 }, { name: 'A', quantity: LIMITS.quantity + 1 }, { name: 'A', note: 5 }];
    for (const body of bad) expect((await send(gm, 'POST', `/api/projects/${project.id}/shopping`, body)).status, JSON.stringify(body)).toBe(400);
    site.now = 1_800_000_900;
    expect((await send(gm, 'PATCH', `/api/projects/${project.id}/shopping/${lights!.id}`, { priceCents: 1999, quantity: 3, bought: true })).ok).toBe(true);
    expect((await detail(gm, project.id)).shopping[1]).toMatchObject({ name: 'Lights', priceCents: 1999, quantity: 3, boughtAt: 1_800_000_900 });
    expect((await send(gm, 'PATCH', `/api/projects/${project.id}/shopping/${lights!.id}`, { priceCents: null, bought: false, url: 'https://s.example.com/l' })).ok).toBe(true);
    expect((await detail(gm, project.id)).shopping[1]).toMatchObject({ priceCents: null, quantity: 3, boughtAt: null, url: 'https://s.example.com/l' });
    for (const body of [{ bought: 'yes' }, { quantity: 0 }, { url: 'http://x.test' }, { name: '' }, {}]) expect((await send(gm, 'PATCH', `/api/projects/${project.id}/shopping/${lights!.id}`, body)).status, JSON.stringify(body)).toBe(400);
    expect((await send(owner, 'POST', `/api/projects/${project.id}/shopping`, { name: 'Sneak' })).status).toBe(404);
    expect((await send(owner, 'PATCH', `/api/projects/${project.id}/shopping/${table!.id}`, { bought: true })).status).toBe(404);
    expect((await send(gm, 'DELETE', `/api/projects/${project.id}/shopping/${lights!.id}`)).ok).toBe(true);
    expect((await send(gm, 'DELETE', `/api/projects/${project.id}/shopping/${lights!.id}`)).status).toBe(404);
    expect((await detail(gm, project.id)).shopping.map((entry) => entry.name)).toEqual(['Folding table']);
  });

  it('puts the shopping list on the board and carries it with a copy of the project', async () => {
    expect((await send(gm, 'POST', `/api/projects/${project.id}/panels`, { kind: 'shopping' })).ok).toBe(true);
    expect((await send(gm, 'POST', `/api/projects/${project.id}/panels`, { kind: 'shopping', refKey: 'x' })).status).toBe(400);
    expect((await detail(gm, project.id)).panels.filter((panel) => panel.kind === 'shopping')).toHaveLength(1);
    await send(gm, 'PATCH', `/api/projects/${project.id}/shopping/${(await detail(gm, project.id)).shopping[0]!.id}`, { bought: true });
    expect((await send(gm, 'POST', `/api/projects/${project.id}/send`, { accountId: idOf('Name of owner') })).status).toBe(201);
    const copies: Array<{ id: number }> = await (await site.signedIn(owner, '/api/projects')).json();
    const copy = await detail(owner, copies[0]!.id);
    expect(copy.shopping.map(({ id: _, ...entry }) => entry)).toEqual((await detail(gm, project.id)).shopping.map(({ id: _, ...entry }) => entry));
    expect(copy.panels.map((panel) => panel.kind).sort()).toEqual(['material', 'shopping']);
    expect(ADDABLE).toContain('shopping');
    expect(ADDABLE).not.toContain('picture');
    expect([PANEL_TITLES.shopping, PANEL_TITLES.picture]).toEqual(['Shopping list', 'Picture']);
  });

  it('keeps a picture for its owner only, and serves back exactly what was saved', async () => {
    site.now = 1_800_002_000;
    const data = jpeg(5000);
    const added = await send(gm, 'POST', '/api/pictures', { title: ' Front window ', width: 1600, height: 1200, data });
    expect(added.status).toBe(201);
    const [picture] = (await added.json()) as Picture[];
    expect(picture).toEqual({ id: picture!.id, title: 'Front window', note: '', width: 1600, height: 1200, size: 5000, createdAt: 1_800_002_000 });
    const image = await site.signedIn(gm, PICTURE_PATH(picture!.id));
    expect([image.status, image.headers.get('Content-Type'), image.headers.get('Cache-Control'), image.headers.get('X-Content-Type-Options')]).toEqual([200, 'image/jpeg', 'private, max-age=86400', 'nosniff']);
    expect(Buffer.from(await image.arrayBuffer()).toString('base64')).toBe(data);
    expect(await pictures(owner)).toEqual([]);
    expect((await site.signedIn(owner, PICTURE_PATH(picture!.id))).status).toBe(404);
    expect((await send(owner, 'PATCH', `/api/pictures/${picture!.id}`, { title: 'Taken' })).status).toBe(404);
    expect((await send(owner, 'DELETE', `/api/pictures/${picture!.id}`)).status).toBe(404);
    expect((await site.signedIn(gm, `/api/pictures/${picture!.id}`)).status).toBe(404);
    expect((await send(gm, 'POST', PICTURE_PATH(picture!.id), {})).status).toBe(405);
    expect((await send(gm, 'PATCH', `/api/pictures/${picture!.id}`, { title: 'Window', note: 'Morning light' })).ok).toBe(true);
    expect((await pictures(gm))[0]).toMatchObject({ title: 'Window', note: 'Morning light', size: 5000 });
    expect((await send(gm, 'PATCH', `/api/pictures/${picture!.id}`, { note: '' })).ok).toBe(true);
    expect((await pictures(gm))[0]).toMatchObject({ title: 'Window', note: '' });
    for (const body of [{}, { title: '' }, { note: 5 }]) expect((await send(gm, 'PATCH', `/api/pictures/${picture!.id}`, body)).status).toBe(400);
  });

  it('refuses anything that is not a small JPEG with a name and a size', async () => {
    const good = { title: 'A', width: 10, height: 10, data: jpeg(64) };
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]).toString('base64');
    const cases: unknown[] = [
      { ...good, title: '' },
      { ...good, width: 0 },
      { ...good, height: LIMITS.pictureSide + 1 },
      { ...good, width: 10.5 },
      { ...good, data: png },
      { ...good, data: 'not base64!!' },
      { ...good, data: '' },
      { ...good, data: jpeg(64).slice(0, -1) },
      { ...good, data: 5 },
      { ...good, data: jpeg(LIMITS.pictureBytes + 1) },
      { title: 'A', width: 10, height: 10 },
    ];
    for (const body of cases) expect((await send(gm, 'POST', '/api/pictures', body)).status, JSON.stringify(body).slice(0, 70)).toBe(400);
    expect((await send(gm, 'POST', '/api/pictures', { ...good, data: jpeg(LIMITS.pictureBytes) })).status).toBe(201);
    expect(await pictures(gm)).toHaveLength(2);
  });

  it('shows a picture on a board to the people on that project, and to no one else', async () => {
    const mine = (await pictures(gm)).find((picture) => picture.title === 'Window')!;
    const panel = { kind: 'picture', refKey: PICTURE_REF(mine.id), title: mine.title };
    expect((await send(gm, 'POST', `/api/projects/${project.id}/panels`, { kind: 'picture' })).status).toBe(400);
    expect((await send(gm, 'POST', `/api/projects/${project.id}/panels`, { kind: 'picture', refKey: 'grab:1' })).status).toBe(400);
    expect((await send(gm, 'POST', `/api/projects/${project.id}/panels`, { kind: 'picture', refKey: PICTURE_REF(999_999) })).status).toBe(404);
    for (let attempt = 0; attempt < 2; attempt += 1) expect((await send(gm, 'POST', `/api/projects/${project.id}/panels`, panel)).ok).toBe(true);
    const placed = (await detail(gm, project.id)).panels.filter((entry) => entry.kind === 'picture');
    expect(placed.map((entry) => [entry.refKey, entry.title])).toEqual([[PICTURE_REF(mine.id), 'Window']]);
    expect((await site.signedIn(owner, PICTURE_PATH(mine.id))).status).toBe(404);
    expect((await send(gm, 'POST', `/api/projects/${project.id}/members`, { accountId: idOf('Name of owner') })).ok).toBe(true);
    expect((await site.signedIn(owner, PICTURE_PATH(mine.id))).status).toBe(200);
    expect((await send(owner, 'POST', `/api/projects/${project.id}/panels`, { ...panel, title: 'Again' })).status).toBe(404);
    const other = (await pictures(gm)).find((picture) => picture.id !== mine.id)!;
    expect((await site.signedIn(owner, PICTURE_PATH(other.id))).status).toBe(404);
    expect((await send(gm, 'DELETE', `/api/projects/${project.id}/panels/${placed[0]!.id}`)).ok).toBe(true);
    expect((await site.signedIn(owner, PICTURE_PATH(mine.id))).status).toBe(404);
  });

  it('takes a removed picture off every board, and stops at the limit', async () => {
    const mine = (await pictures(gm)).find((picture) => picture.title === 'Window')!;
    await send(gm, 'POST', `/api/projects/${project.id}/panels`, { kind: 'picture', refKey: PICTURE_REF(mine.id), title: mine.title });
    expect((await send(gm, 'DELETE', `/api/pictures/${mine.id}`)).ok).toBe(true);
    expect((await detail(gm, project.id)).panels.filter((entry) => entry.kind === 'picture')).toEqual([]);
    expect((await site.signedIn(gm, PICTURE_PATH(mine.id))).status).toBe(404);
    expect((await send(gm, 'DELETE', `/api/pictures/${mine.id}`)).status).toBe(404);
    const have = (await pictures(gm)).length;
    const rows = Array.from({ length: LIMITS.picturesPerAccount - have }, (_, index) => `(${idOf('Name of gm')}, 'Filler ${index}', 1, 1, 3, x'ffd8ff', 1)`);
    await database.db.prepare(`INSERT INTO pictures (owner_id, title, width, height, size, data, created_at) VALUES ${rows.join(', ')}`).run();
    expect((await send(gm, 'POST', '/api/pictures', { title: 'One too many', width: 10, height: 10, data: jpeg(64) })).status).toBe(409);
    expect(await pictures(gm)).toHaveLength(LIMITS.picturesPerAccount);
  });
});

describe('where they show', () => {
  it('saves links beside the pinned items, with a project and a desk button on every pinned item', () => {
    const page = read('web/app/parts/WorkspaceDrawers.tsx');
    expect(page).toMatch(/<h2>Pinned items and links<\/h2>\s*<SaveLink \/>/);
    expect(page).toContain("run: (projectId) => putOnBoard(projectId, item) },");
    expect(read('web/app/pages/DeskPage.tsx')).toMatch(/case 'pictures':\s*return <Pictures \/>;/);
    const form = read('web/app/parts/SaveLink.tsx');
    expect(form).toContain('const pin = linkPin(address, title);');
    expect(form).toContain("if (findPin(pins, pin.itemKey) !== undefined) return setStatus('That link is already saved below.');");
  });

  it('puts the shopping list on the project page and the project desk, and the picture on the desk', () => {
    expect(read('web/app/pages/ProjectPage.tsx')).toMatch(/<h2>Shopping list<\/h2>\s*<ShoppingList id="project-shopping" project=\{project\} change=\{change\} \/>/);
    const board = read('web/app/parts/ProjectPanels.tsx');
    expect(board).toContain("if (panel.kind === 'shopping') return <ShoppingList id={`panel-${panel.id}-shopping`} project={project} change={change} />;");
    expect(board).toContain("if (panel.kind === 'picture') return <PicturePanel panel={panel} />;");
    expect(board).toContain('<img class="board-picture" src={PICTURE_PATH(id)} alt={panel.title} draggable={false} onError={() => setMissing(true)} />');
    const list = read('web/app/parts/Shopping.tsx');
    expect(list).toContain("void change('PATCH', `/shopping/${item.id}`, { bought: event.currentTarget.checked })");
    expect(list).toContain('target="_blank" rel="noopener noreferrer"');
    expect(read('web/app/styles/index.css')).toContain("@import './outside.css';");
  });

  it('makes each picture smaller in the browser, as a JPEG on white, without a picture address the site would block', () => {
    const shrink = read('web/app/picture-shrink.ts');
    expect(shrink).toContain('return await createImageBitmap(file);');
    expect(shrink).toContain("canvas.toBlob(resolve, 'image/jpeg', quality)");
    expect(shrink).toContain("context.fillStyle = '#ffffff';");
    expect(shrink).toContain('if (blob !== null && blob.size <= LIMITS.pictureBytes) return');
    expect(shrink).not.toContain('createObjectURL');
    const part = read('web/app/parts/Pictures.tsx');
    expect(part).toContain('accept="image/*" multiple');
    expect(part).toContain("run: (projectId) => changeProject(projectId, 'POST', '/panels', { kind: 'picture', refKey: PICTURE_REF(picture.id), title: picture.title.slice(0, LIMITS.panelTitle) }),");
    expect(`${part}${read('web/app/parts/Shopping.tsx')}${read('web/app/parts/SaveLink.tsx')}`.match(/\busers?\b/gi)).toBeNull();
  });
});
