import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { LIMITS, OWN_IDEAS_THEME, type IdeaCard, type IdeaDeck } from '../src/shared/api';
import { anotherCard, cardsBehind, ideasOnHand, placeOf, searchCards, SET_ASIDE_TAB, tabsOf, turn } from '../web/app/rolodex';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
let database: LocalDatabase;
let site: TestSite;
let gm: string;

async function deck(): Promise<IdeaDeck> {
  const response = await site.signedIn(gm, '/api/idea-cards');
  expect(response.status).toBe(200);
  return response.json();
}

function send(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> {
  return site.signedIn(gm, path, write(method, body));
}

async function total(sql: string): Promise<number> {
  return (await database.db.prepare(sql).first<{ total: number }>())!.total;
}

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', PASSWORD);
  gm = sessionToken(await site.signIn('gm', PASSWORD));
});

afterAll(async () => {
  await database.close();
});

describe('the idea cards that come with the site', () => {
  it('are not served without signing in', async () => {
    expect((await site.request('/api/idea-cards')).status).toBe(401);
  });

  it('are 64 cards under nine subjects, with a place for cards people add', async () => {
    const { themes, cards } = await deck();
    expect(themes).toEqual([
      'The deli counter',
      'Pre-rolls and vapes',
      'Solventless and the house brands',
      'Prices and offers',
      'Medical patients',
      'The neighborhood',
      'Events and partners',
      'Reviews, staff and the name',
      'The shelf',
      OWN_IDEAS_THEME,
    ]);
    expect(cards).toHaveLength(64);
    expect(cards.every((card) => card.addedBy === null && !card.setAside)).toBe(true);
    expect(cards.filter((card) => card.origin === 'Shelved ideas list')).toHaveLength(12);
    expect(new Set(cards.map((card) => card.title)).size).toBe(64);
  });

  it('each say what the idea is and what it rests on, and link to a page of the site', async () => {
    for (const card of (await deck()).cards) {
      expect([card.title, card.idea.length > 20, card.basis.length > 40]).toEqual([card.title, true, true]);
      expect([card.title, /^\/(hi-pointe|competitors|competitors\/reviews|local-demographics|missouri-market-data|missouri-regulations)$/.test(card.path)]).toEqual([card.title, true]);
      expect(card.title.length).toBeLessThanOrEqual(LIMITS.ideaCardTitle);
      for (const line of [card.idea, card.basis, card.rule]) if (line !== '') expect(line).toMatch(/[.]$/);
    }
  });

  it('name no source for menu figures and use the site wording', async () => {
    for (const card of (await deck()).cards) {
      const words = [card.title, card.idea, card.basis, card.rule].join(' ');
      expect(words).not.toMatch(/MenuIQ|Headset|collected|scrap/i);
      expect(words).not.toMatch(/\busers?\b|\bvendors?\b|\bnormal\b|\bmedian price|\baverage price/i);
      expect(words).not.toMatch(/\b\d{4}-\d{2}-\d{2}\b|\bUTC\b/);
    }
  });

  it('carry menu figures that match the menus loaded for December 19, 2026', async () => {
    const basis = new Map((await deck()).cards.map((card) => [card.title, card.basis]));
    expect(await total("SELECT COUNT(*) AS total FROM products WHERE store_id = 1 AND category = 'Pre-Rolls' AND form = 'Single pre-rolls' AND weight_or_size = '1 g'")).toBe(19);
    expect(await total("SELECT COUNT(*) AS total FROM products WHERE store_id = 1 AND category = 'Pre-Rolls'")).toBe(58);
    expect(basis.get('A better-selling pre-roll shelf')).toContain('Pre-rolls are 12% of the products Hi-Pointe lists');
    expect(await total("SELECT COUNT(*) AS total FROM products WHERE store_id = 1 AND category = 'Flower' AND weight_or_size = '28 g' AND is_single = 1 AND list_cents >= 25000")).toBe(34);
    expect(await total("SELECT MAX(list_cents) AS total FROM products WHERE store_id > 1 AND category = 'Flower' AND weight_or_size = '28 g' AND is_single = 1")).toBe(24999);
    expect(basis.get("Outside-brand ounces inside the area's range")).toContain('34 Hi-Pointe 28 g listings are at $250 to $370');
    expect(await total("SELECT COUNT(*) AS total FROM products WHERE store_id = 1 AND category = 'Concentrates' AND form = 'Hash'")).toBe(20);
    expect(await total("SELECT COUNT(*) AS total FROM products WHERE store_id = 4 AND category = 'Concentrates' AND form = 'Live rosin'")).toBe(50);
    expect(await total("SELECT COUNT(*) AS total FROM products WHERE store_id = 1 AND category = 'Edibles' AND form = 'Drink'")).toBe(28);
    expect(await total("SELECT MIN(list_cents) AS total FROM products WHERE store_id = 1 AND category = 'Vape' AND weight_or_size = '1 g' AND extract_tier = 'Distillate' AND is_single = 1")).toBe(3200);
    expect(await total("SELECT COUNT(*) AS total FROM products WHERE store_id = 1 AND category = 'Flower' AND form = 'Whole flower' AND weight_or_size = '84 g'")).toBe(45);
    const missing = await database.db
      .prepare('SELECT brand FROM products WHERE store_id > 1 AND brand NOT IN (SELECT brand FROM products WHERE store_id = 1) GROUP BY brand HAVING COUNT(DISTINCT store_id) = 5 ORDER BY brand')
      .all<{ brand: string }>();
    expect(missing.results.map((row) => row.brand).join(', ')).toBe('Curio Wellness, Galactic, Jeeter, Sinse Cannabis, Vlasic Labs');
    expect(basis.get('The five brands every neighbor lists')).toContain('Curio Wellness, Galactic, Jeeter, Sinse Cannabis and Vlasic Labs');
  });
});

describe('working with the cards', () => {
  it('adds a card of your own under a subject, after the cards that came with the site', async () => {
    const added = await send('POST', '/api/idea-cards', { theme: OWN_IDEAS_THEME, title: '  First idea  ', idea: '' });
    expect(added.status).toBe(201);
    const cards = ((await added.json()) as IdeaDeck).cards;
    expect(cards).toHaveLength(65);
    expect(cards.at(-1)).toMatchObject({ theme: OWN_IDEAS_THEME, title: 'First idea', idea: '', basis: '', addedBy: 'Name of gm', setAside: false });
  });

  it('refuses a card with no title, a title too long, or a subject that does not exist', async () => {
    for (const body of [
      { theme: OWN_IDEAS_THEME, title: '   ', idea: '' },
      { theme: OWN_IDEAS_THEME, title: 'x'.repeat(LIMITS.ideaCardTitle + 1), idea: '' },
      { theme: OWN_IDEAS_THEME, title: 'Second idea', idea: 'x'.repeat(LIMITS.ideaCardText + 1) },
      { theme: 'Not a subject', title: 'Second idea', idea: '' },
      { title: 'Second idea' },
    ]) {
      expect((await send('POST', '/api/idea-cards', body)).status).toBe(400);
    }
    expect((await deck()).cards).toHaveLength(65);
  });

  it('sets a card aside and brings it back, without removing it', async () => {
    const first = (await deck()).cards[0]!;
    const aside = (await (await send('PATCH', `/api/idea-cards/${first.id}`, { setAside: true })).json()) as IdeaDeck;
    expect(aside.cards.find((card) => card.id === first.id)!.setAside).toBe(true);
    expect(aside.cards).toHaveLength(65);
    const back = (await (await send('PATCH', `/api/idea-cards/${first.id}`, { setAside: false })).json()) as IdeaDeck;
    expect(back.cards.find((card) => card.id === first.id)!.setAside).toBe(false);
    expect((await send('PATCH', `/api/idea-cards/${first.id}`, { setAside: 'yes' })).status).toBe(400);
    expect((await send('PATCH', '/api/idea-cards/999999', { setAside: true })).status).toBe(404);
  });

  it('deletes a card a person added, and never a card that came with the site', async () => {
    const cards = (await deck()).cards;
    expect((await send('DELETE', `/api/idea-cards/${cards[0]!.id}`)).status).toBe(403);
    const removed = await send('DELETE', `/api/idea-cards/${cards.at(-1)!.id}`);
    expect(removed.status).toBe(200);
    expect(((await removed.json()) as IdeaDeck).cards).toHaveLength(64);
    expect((await send('DELETE', `/api/idea-cards/${cards.at(-1)!.id}`)).status).toBe(404);
  });

  it('refuses a change that does not come from the site itself', async () => {
    const response = await site.signedIn(gm, '/api/idea-cards', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.example' }, body: JSON.stringify({ theme: OWN_IDEAS_THEME, title: 'Third idea' }) });
    expect(response.status).toBe(403);
  });
});

describe('turning the rolodex', () => {
  const card = (id: number, theme: string, setAside = false): IdeaCard => ({ id, theme, title: `Card ${id}`, idea: '', basis: '', rule: '', path: '', origin: '', addedBy: null, setAside, pictureId: null });
  const sample: IdeaDeck = { themes: ['First', 'Second', OWN_IDEAS_THEME], cards: [card(1, 'First'), card(2, 'First', true), card(3, 'Second'), card(4, 'First')] };

  it('files cards behind their subject and keeps set-aside cards in their own tab', () => {
    expect(cardsBehind(sample, 'First').map((entry) => entry.id)).toEqual([1, 4]);
    expect(cardsBehind(sample, SET_ASIDE_TAB).map((entry) => entry.id)).toEqual([2]);
    expect(tabsOf(sample)).toEqual([
      { theme: 'First', cards: 2 },
      { theme: 'Second', cards: 1 },
      { theme: OWN_IDEAS_THEME, cards: 0 },
      { theme: SET_ASIDE_TAB, cards: 1 },
    ]);
    expect(tabsOf({ ...sample, cards: [card(1, 'First')] }).map((tab) => tab.theme)).toEqual(['First', 'Second', OWN_IDEAS_THEME]);
    expect(ideasOnHand(sample)).toBe(3);
  });

  it('goes round from the last card to the first and back', () => {
    expect([turn(0, 3, 1), turn(2, 3, 1), turn(0, 3, -1), turn(1, 3, -1), turn(0, 0, 1)]).toEqual([1, 0, 2, 0, 0]);
  });

  it('picks any other card, never the one showing', () => {
    for (const random of [0, 0.2, 0.5, 0.8, 0.999999]) {
      for (let index = 0; index < 5; index += 1) {
        const picked = anotherCard(index, 5, random);
        expect(picked).not.toBe(index);
        expect(picked).toBeGreaterThanOrEqual(0);
        expect(picked).toBeLessThan(5);
      }
    }
    expect(new Set([0, 0.3, 0.6, 0.9].map((random) => anotherCard(2, 5, random))).size).toBe(4);
    expect([anotherCard(0, 1, 0.5), anotherCard(0, 0, 0.5), anotherCard(0, 2, 0.9)]).toEqual([0, 0, 1]);
  });

  it('finds cards by every word typed, in the title, the idea, what it rests on, the rule or the subject, set-aside cards included', () => {
    const deck: IdeaDeck = {
      themes: ['First', 'Second', OWN_IDEAS_THEME],
      cards: [
        { ...card(1, 'First'), title: 'Alpha plan', idea: 'About bravo and charlie.' },
        { ...card(2, 'First', true), title: 'Delta', basis: 'Rests on BRAVO figures.' },
        { ...card(3, 'Second'), title: 'Echo', rule: 'Rule text with foxtrot.' },
        { ...card(4, 'First'), title: 'Golf' },
      ],
    };
    expect(searchCards(deck, 'bravo').map((entry) => entry.id)).toEqual([1, 2]);
    expect(searchCards(deck, '  Bravo   ALPHA ').map((entry) => entry.id)).toEqual([1]);
    expect(searchCards(deck, 'foxtrot').map((entry) => entry.id)).toEqual([3]);
    expect(searchCards(deck, 'second').map((entry) => entry.id)).toEqual([3]);
    expect(searchCards(deck, 'bravo zulu')).toEqual([]);
    expect(searchCards(deck, '   ')).toEqual([]);
  });

  it('knows which tab and which place a found card is at', () => {
    expect(placeOf(sample, sample.cards[3]!)).toEqual({ theme: 'First', index: 1 });
    expect(placeOf(sample, sample.cards[1]!)).toEqual({ theme: SET_ASIDE_TAB, index: 0 });
    expect(placeOf(sample, sample.cards[2]!)).toEqual({ theme: 'Second', index: 0 });
  });

  it('has a search box on the rolodex that turns to the card chosen', () => {
    const part = readFileSync(join(ROOT, 'web/app/parts/IdeaRolodex.tsx'), 'utf8');
    expect(part).toContain('<input id="rolodex-search" type="search"');
    expect(part).toContain('const found = searchCards(deck, typed);');
    expect(part).toMatch(/function openCard\(wanted: IdeaCard\): void \{\s*const place = placeOf\(deck!, wanted\);\s*setTheme\(place\.theme\);\s*show\(place\.index, 'forward'\);/);
    expect(part).toContain('onClick={() => openCard(match)}');
  });
});
