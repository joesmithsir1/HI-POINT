import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { AreaEvent, IdeaDeck } from '../src/shared/api';
import { monthsAhead } from '../web/app/area-events';
import { priceSplitSvg, splitHeight, SPLIT_WIDE } from '../web/app/export/price-split-svg';
import { wrapLines } from '../web/app/export/wrap';
import { MARKET_SECTIONS, sectionHash, sectionOfHash } from '../web/app/market/figures';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const event = (id: number, startsOn: string, endsOn = ''): AreaEvent =>
  ({ id, name: `Event ${id}`, held: '', startsOn, endsOn, place: '', attendance: '', audience: '', about: '', organizer: '', cost: '', link: '', source: '', asOf: '', updatedAt: null, updatedBy: '' }) as AreaEvent;

describe('pictures first', () => {
  it('opens the market data section named in the address, and writes it back', () => {
    expect(MARKET_SECTIONS.map((section) => sectionOfHash(sectionHash(section)))).toEqual(MARKET_SECTIONS);
    expect(sectionOfHash('#market-all')).toBe('all');
    expect(sectionOfHash('#market-nothing')).toBeNull();
    expect(sectionOfHash('#districts')).toBeNull();
    expect(sectionOfHash('')).toBeNull();
    expect(read('web/app/pages/MarketPage.tsx')).toContain("path={`${path}${sectionHash('sales')}`}");
    expect(read('web/app/parts/GrabTool.tsx')).toContain('grabbed(grabSource(from), location.pathname + location.hash)');
  });

  it('lays the next 12 months out from this month, across the new year, with only events still to come', () => {
    const months = monthsAhead([event(1, '2027-02-06'), event(2, '2027-03-17'), event(3, '2026-12-01'), event(4, '2026-12-20', '2026-12-30'), event(5, ''), event(6, '2027-12-01'), event(7, '2027-02-01')], '2026-12-21', 12);
    expect(months.map((month) => month.label)).toEqual(['Dec 2026', 'Jan 2027', 'Feb 2027', 'Mar 2027', 'Apr 2027', 'May 2027', 'Jun 2027', 'Jul 2027', 'Aug 2027', 'Sep 2027', 'Oct 2027', 'Nov 2027']);
    expect(months.map((month) => month.events.map((entry) => `${entry.id}:${entry.day}`))).toEqual([['4:20'], [], ['7:1', '1:6'], ['2:17'], [], [], [], [], [], [], [], []]);
  });

  it('draws the three-part price comparison to scale as a picture', () => {
    const svg = priceSplitSvg('Hi-Pointe Cannabis and CODES', 'Note & more', [
      { label: 'Hi-Pointe lists for less', value: 3, color: '#0a0a0a' },
      { label: 'Same list price', value: 0, color: '#9a9a9a' },
      { label: 'CODES lists for less', value: 9, color: '#a3005a' },
    ]);
    expect(svg).toContain(`width="${SPLIT_WIDE}"`);
    expect(svg).toContain('Note &amp; more');
    expect([...svg.matchAll(/>(\d+) of 12</g)].map((found) => found[1])).toEqual(['3', '0', '9']);
    const widths = [...svg.matchAll(/height="56"/g)].length === 2 ? [...svg.matchAll(/width="([\d.]+)" height="56"/g)].map((found) => Number(found[1])) : [];
    expect(widths).toEqual([267, 807]);
    expect(wrapLines('one two three four', 9)).toEqual(['one two', 'three', 'four']);
    expect(wrapLines('', 9)).toEqual([]);
    const long = 'word '.repeat(40);
    expect(splitHeight(long, 'short')).toBe(splitHeight('short', 'short') + (wrapLines(long, 64).length - 1) * 34);
    expect(priceSplitSvg(long, 'n', [{ label: 'a', value: 1, color: '#000' }]).match(/font-size="30"/g)).toHaveLength(wrapLines(long, 64).length);
  });

  it('leads the events and the market data with a picture', () => {
    const events = read('web/app/parts/AreaEvents.tsx');
    expect(events.indexOf('events-ahead')).toBeLessThan(events.indexOf('<div class="reference-grid">'));
    const market = read('web/app/pages/MarketPage.tsx');
    expect(market.indexOf('<MarketGrowth market={market}')).toBeLessThan(market.indexOf('<SalesByYear market={market} />'));
    expect(read('web/app/pages/DemographicsPage.tsx')).toContain('picture={() => pictureOfSvg(svg.current!, pictureTitle, dots === undefined ? measure.basis : DOTS_NOTE, mapKey(svg.current!))}');
  });
});

describe('figures that say something about the business', () => {
  const pages = ['web/app/pages', 'web/app/parts'].flatMap((folder) => readdirSync(join(ROOT, folder)).filter((name) => name.endsWith('.tsx')).map((name) => `${folder}/${name}`));

  it('never counts the site’s own entries, facts, cards or sections in a figure', () => {
    const counted = pages.flatMap((page) => [...read(page).matchAll(/figure=\{(?:String|count)\([^{}]*\.length[^{}]*\)\}/g)].map((found) => `${page}: ${found[0]}`));
    expect(counted).toEqual([
      'web/app/pages/HeadToHeadPage.tsx: figure={String(match.lowerPriced.length)}',
      'web/app/pages/HeadToHeadPage.tsx: figure={String(match.strains.shared.length)}',
    ]);
  });

  it('draws no chart of how many rules sit under each topic, on the regulations page or in scenario mode', () => {
    for (const page of ['web/app/pages/RegulationsPage.tsx', 'web/app/parts/Scenario.tsx']) expect(read(page)).not.toMatch(/style=\{\{ width|fact-tiles|entries fall|Where the rules come from/);
  });

  it('opens the regulations on the areas, each with what its rules mean', () => {
    expect(read('web/app/pages/RegulationsPage.tsx')).toMatch(/<Screen id="areas"[\s\S]*?<ul class="chapter-grid">[\s\S]*?<span class="chapter-point">\{area\.point\}<\/span>[\s\S]*?<Screen id="state-now"/);
  });
});

describe('a picture on an idea card', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let gm: string;
  let owner: string;
  const jpeg = Buffer.from(Uint8Array.from({ length: 400 }, (_, index) => (index < 3 ? [0xff, 0xd8, 0xff][index]! : index % 251))).toString('base64');
  const deck = async (token: string): Promise<IdeaDeck> => (await site.signedIn(token, '/api/idea-cards')).json();

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
    for (const name of ['gm', 'owner']) await addAccount(database.db, name, 'correct-horse-battery');
    gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    owner = sessionToken(await site.signIn('owner', 'correct-horse-battery'));
  });

  afterAll(async () => {
    await database.close();
  });

  it('puts only your own picture on a card, shows it to everyone, and lets anyone take it off', async () => {
    const card = (await deck(gm)).cards[0]!;
    expect(card.pictureId).toBeNull();
    const added = await site.signedIn(gm, '/api/pictures', write('POST', { title: 'Window', width: 10, height: 10, data: jpeg }));
    const pictureId = ((await (await site.signedIn(gm, '/api/pictures')).json()) as Array<{ id: number }>)[0]!.id;
    expect(added.status).toBeLessThan(300);
    expect((await site.signedIn(owner, `/api/pictures/${pictureId}/image`)).status).toBe(404);
    expect((await site.signedIn(owner, `/api/idea-cards/${card.id}`, write('PATCH', { pictureId }))).status).toBe(404);
    const put = await site.signedIn(gm, `/api/idea-cards/${card.id}`, write('PATCH', { pictureId }));
    expect(((await put.json()) as IdeaDeck).cards.find((entry) => entry.id === card.id)!.pictureId).toBe(pictureId);
    expect((await site.signedIn(owner, `/api/pictures/${pictureId}/image`)).status).toBe(200);
    expect((await deck(owner)).cards.find((entry) => entry.id === card.id)!.pictureId).toBe(pictureId);
    const off = await site.signedIn(owner, `/api/idea-cards/${card.id}`, write('PATCH', { pictureId: null }));
    expect(((await off.json()) as IdeaDeck).cards.find((entry) => entry.id === card.id)!.pictureId).toBeNull();
    expect((await site.signedIn(owner, `/api/pictures/${pictureId}/image`)).status).toBe(404);
  });

  it('clears the card when the picture is deleted, and refuses what it cannot read', async () => {
    const card = (await deck(gm)).cards[1]!;
    const pictureId = ((await (await site.signedIn(gm, '/api/pictures')).json()) as Array<{ id: number }>)[0]!.id;
    await site.signedIn(gm, `/api/idea-cards/${card.id}`, write('PATCH', { pictureId }));
    expect((await site.signedIn(gm, `/api/pictures/${pictureId}`, write('DELETE'))).status).toBeLessThan(300);
    expect((await deck(gm)).cards.find((entry) => entry.id === card.id)!.pictureId).toBeNull();
    for (const body of [{ pictureId: 'one' }, { pictureId: 0 }, { pictureId: 1.5 }, { pictureId: 1, setAside: true }, {}]) expect((await site.signedIn(gm, `/api/idea-cards/${card.id}`, write('PATCH', body))).status, JSON.stringify(body)).toBe(400);
    expect((await site.signedIn(gm, '/api/idea-cards/999999', write('PATCH', { pictureId: null }))).status).toBe(404);
  });
});
