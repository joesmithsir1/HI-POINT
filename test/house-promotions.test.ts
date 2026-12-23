import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { LIMITS, type CompanyChapter, type HousePromotion, type HousePromotionInput, type HousePromotions } from '../src/shared/api';
import { orderedDays } from '../src/worker/house-promotions';
import {
  calendarInput,
  dayNames,
  DEALS_PATH,
  everyDay,
  grouped,
  hours,
  nextRun,
  pinInput,
  scheduleText,
  shortDate,
  weekdayOf,
  weekFrom,
} from '../web/app/house-promotions';
import { matchRoute } from '../web/app/sections';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let gm: string;
let seeded: HousePromotions;

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const named = (report: HousePromotions, name: string): HousePromotion => report.promotions.find((promotion) => promotion.name === name)!;

function send(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> {
  return site.signedIn(gm, path, write(method, body));
}

async function report(): Promise<HousePromotions> {
  return (await site.signedIn(gm, '/api/house-promotions')).json();
}

const INPUT: HousePromotionInput = {
  kind: 'schedule',
  name: 'Test promotion',
  gives: '10% off',
  days: '15',
  startsAt: '16:00',
  endsAt: '18:30',
  who: 'Everyone',
  rules: 'One per visit.',
  source: 'Entered by hand',
};

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  seeded = await report();
});

afterAll(async () => {
  await database.close();
});

describe('the promotions Hi-Pointe publishes', () => {
  it('require signing in to read or change', async () => {
    expect((await site.request('/api/house-promotions')).status).toBe(401);
    expect((await site.request('/api/house-promotions', write('POST', INPUT))).status).toBe(401);
    expect((await site.request('/api/house-promotions/1', write('DELETE'))).status).toBe(401);
  });

  it('lists the 15 standing promotions from the store website in five groups, each with its source', () => {
    expect(grouped(seeded.promotions).map((group) => [group.title, group.promotions.map((promotion) => promotion.name)])).toEqual([
      ['On a schedule', ['Happy Hour', 'Solventless Sundays']],
      ['For certain customers', ['First visit', 'Military veterans', 'Seniors, students, teachers and industry workers']],
      ['Rewards program', ['Joining Hi-Pointe Cannabis Rewards', 'Second visit', 'Points on every purchase', 'Birthday']],
      ['Bulk flower', ['7 grams of flower', '14 grams of flower', '1 ounce of flower', 'Allotment Maxer']],
      ['Programs', ['Ticket to Toke', 'Live specials']],
    ]);
    for (const promotion of seeded.promotions) {
      expect(promotion.source, promotion.name).toMatch(/^Hi-Pointe Cannabis website, (Deals|Rewards) page, read December 20, 2026$/);
      expect([promotion.asOf, promotion.updatedAt, promotion.updatedBy]).toEqual(['2026-12-20', null, '']);
    }
  });

  it('records what each one gives, when it runs and who it is for', () => {
    const facts = (name: string): string[] => {
      const promotion = named(seeded, name);
      return [promotion.gives, promotion.days, promotion.startsAt, promotion.endsAt, promotion.who];
    };
    expect(facts('Happy Hour')).toEqual(['20% off', '0123456', '09:00', '11:59', 'Everyone']);
    expect(facts('Solventless Sundays')).toEqual(['25% off all solventless products', '0', '', '', 'Everyone']);
    expect(facts('First visit')).toEqual(['25% off the entire menu', '', '', '', 'First-time customers']);
    expect(facts('Military veterans').slice(0, 1)).toEqual(['25% off']);
    expect(facts('Seniors, students, teachers and industry workers').slice(0, 1)).toEqual(['15% off']);
    expect(seeded.promotions.filter((promotion) => promotion.kind === 'bulk').map((promotion) => promotion.gives)).toEqual([
      '5% off',
      '10% off',
      '20% off',
      '25% off 3 ounces of any flower, mixed and matched',
    ]);
    expect(named(seeded, 'Points on every purchase').rules).toContain('up to 50% of a transaction');
    expect(named(seeded, 'Ticket to Toke').gives).toBe('A pre-roll for one cent');
  });

  it('lists the seven rules that apply to every promotion, led by the one that discounts do not combine', () => {
    expect(seeded.rules).toHaveLength(7);
    expect(seeded.rules[0]!.rule).toMatch(/^Discounts do not combine\./);
    expect(seeded.rules.every((rule) => rule.asOf === '2026-12-20' && rule.source.startsWith('Hi-Pointe Cannabis website, Deals page'))).toBe(true);
  });

  it('never names where menu or competitor data comes from', () => {
    const words = JSON.stringify(seeded);
    expect(words).not.toMatch(/MenuIQ|Dutchie|Alpine|collected|scrap/i);
  });
});

describe('changing the promotions', () => {
  it('adds a promotion at the end with the name of the person who added it, and keeps a record', async () => {
    const response = await send('POST', '/api/house-promotions', INPUT);
    expect(response.status).toBe(201);
    const after: HousePromotions = await response.json();
    const added = after.promotions[after.promotions.length - 1]!;
    expect(after.promotions).toHaveLength(16);
    expect(added).toMatchObject({ ...INPUT, asOf: '', updatedBy: 'Name of gm' });
    expect(added.updatedAt).toBeGreaterThan(0);
    const change = await database.db.prepare('SELECT action, changed_by AS changedBy, before FROM house_promotion_changes WHERE promotion_id = ?1').bind(added.id).all();
    expect(change.results).toEqual([{ action: 'add', changedBy: 'Name of gm', before: '{}' }]);
  });

  it.each<[string, Record<string, unknown>]>([
    ['a group that does not exist', { kind: 'flash' }],
    ['no name', { name: '  ' }],
    ['no statement of what it gives', { gives: '' }],
    ['a name that is too long', { name: 'n'.repeat(LIMITS.promotionName + 1) }],
    ['rules that are too long', { rules: 'r'.repeat(LIMITS.promotionRules + 1) }],
    ['a day that does not exist', { days: '17' }],
    ['a day listed twice', { days: '11' }],
    ['days out of order', { days: '51' }],
    ['a start time with no end time', { endsAt: '' }],
    ['an end time with no start time', { startsAt: '' }],
    ['an end time before the start time', { endsAt: '15:00' }],
    ['a time that is not a clock time', { startsAt: '4pm' }],
    ['hours with no days', { days: '' }],
    ['a missing field', { who: undefined }],
  ])('refuses %s', async (_label, change) => {
    const before = await report();
    expect((await send('POST', '/api/house-promotions', { ...INPUT, ...change })).status).toBe(400);
    const id = before.promotions[0]!.id;
    expect((await send('PATCH', `/api/house-promotions/${id}`, { ...INPUT, ...change })).status).toBe(400);
    expect(await report()).toEqual(before);
  });

  it('edits a promotion and keeps the wording it replaced', async () => {
    const before = named(await report(), 'Happy Hour');
    const response = await send('PATCH', `/api/house-promotions/${before.id}`, { ...INPUT, kind: 'schedule', name: 'Happy Hour', gives: '25% off', days: '12345', startsAt: '09:00', endsAt: '11:00' });
    expect(response.status).toBe(200);
    const after = named(await response.json(), 'Happy Hour');
    expect([after.gives, after.days, after.endsAt, after.updatedBy, after.asOf]).toEqual(['25% off', '12345', '11:00', 'Name of gm', '2026-12-20']);
    const kept = await database.db.prepare("SELECT before FROM house_promotion_changes WHERE promotion_id = ?1 AND action = 'edit'").bind(before.id).first<{ before: string }>();
    expect(JSON.parse(kept!.before)).toMatchObject({ gives: '20% off', days: '0123456', endsAt: '11:59' });
  });

  it('removes a promotion from the list without deleting it', async () => {
    const target = named(await report(), 'Live specials');
    const response = await send('DELETE', `/api/house-promotions/${target.id}`);
    expect(response.status).toBe(200);
    expect(((await response.json()) as HousePromotions).promotions.some((promotion) => promotion.id === target.id)).toBe(false);
    const row = await database.db.prepare('SELECT name, removed_at AS removedAt FROM house_promotions WHERE id = ?1').bind(target.id).first<{ name: string; removedAt: number | null }>();
    expect(row!.name).toBe('Live specials');
    expect(row!.removedAt).toBeGreaterThan(0);
    const kept = await database.db.prepare("SELECT before FROM house_promotion_changes WHERE promotion_id = ?1 AND action = 'remove'").bind(target.id).first<{ before: string }>();
    expect(JSON.parse(kept!.before).name).toBe('Live specials');
    expect((await send('PATCH', `/api/house-promotions/${target.id}`, INPUT)).status).toBe(404);
    expect((await send('DELETE', `/api/house-promotions/${target.id}`)).status).toBe(404);
  });

  it('answers 404 for a promotion that does not exist and 405 for a method it does not take', async () => {
    expect((await send('PATCH', '/api/house-promotions/99999', INPUT)).status).toBe(404);
    expect((await send('DELETE', '/api/house-promotions')).status).toBe(405);
    expect((await send('POST', `/api/house-promotions/${seeded.promotions[1]!.id}`, INPUT)).status).toBe(405);
  });

  it('stops at the limit', async () => {
    const live = (await report()).promotions.length;
    for (let index = live; index < LIMITS.housePromotions; index += 1) {
      expect((await send('POST', '/api/house-promotions', { ...INPUT, name: `Filler ${index}` })).status).toBe(201);
    }
    expect((await send('POST', '/api/house-promotions', INPUT)).status).toBe(409);
  });

  it('accepts days only in order, each once', () => {
    expect([orderedDays(''), orderedDays('0'), orderedDays('0123456'), orderedDays('135')]).toEqual(['', '0', '0123456', '135']);
    expect([orderedDays('7'), orderedDays('00'), orderedDays('31'), orderedDays('01234567'), orderedDays('1 2')]).toEqual([null, null, null, null, null]);
  });
});

describe('reading a promotion', () => {
  const happy = (): HousePromotion => named(seeded, 'Happy Hour');
  const sunday = (): HousePromotion => named(seeded, 'Solventless Sundays');

  it('writes the days and hours in plain words', () => {
    expect(scheduleText(happy())).toBe('Every day, 9:00 AM to 11:59 AM');
    expect(scheduleText(sunday())).toBe('Every Sunday');
    expect(scheduleText(named(seeded, 'First visit'))).toBe('');
    expect([dayNames('15'), dayNames('135'), dayNames('6')]).toEqual(['Every Monday and Friday', 'Every Monday, Wednesday and Friday', 'Every Saturday']);
    expect([hours(happy()), hours(sunday())]).toEqual(['9:00 AM to 11:59 AM', '']);
  });

  it('lays out the next seven days from today, with what runs on each', () => {
    expect(weekdayOf('2026-12-20')).toBe(0);
    const week = weekFrom(seeded.promotions, '2026-12-20');
    expect(week.map((day) => [day.weekday, day.iso, day.isToday, day.promotions.map((promotion) => promotion.name)])).toEqual([
      ['Sunday', '2026-12-20', true, ['Happy Hour', 'Solventless Sundays']],
      ['Monday', '2026-12-21', false, ['Happy Hour']],
      ['Tuesday', '2026-12-22', false, ['Happy Hour']],
      ['Wednesday', '2026-12-23', false, ['Happy Hour']],
      ['Thursday', '2026-12-24', false, ['Happy Hour']],
      ['Friday', '2026-12-25', false, ['Happy Hour']],
      ['Saturday', '2026-12-26', false, ['Happy Hour']],
    ]);
    expect(weekFrom(seeded.promotions, '2026-12-30').map((day) => day.iso).slice(-2)).toEqual(['2027-01-04', '2027-01-05']);
    expect(everyDay(seeded.promotions)).toHaveLength(13);
    expect(shortDate('2026-12-20')).toBe('December 20');
  });

  it('finds the next date a promotion runs, today included', () => {
    expect(nextRun(sunday(), '2026-12-20')).toBe('2026-12-20');
    expect(nextRun(sunday(), '2026-12-21')).toBe('2026-12-27');
    expect(nextRun(happy(), '2026-12-31')).toBe('2026-12-31');
    expect(nextRun(named(seeded, 'First visit'), '2026-12-22')).toBe('2026-12-22');
  });

  it('pins a promotion to the Deals and rewards view, and puts it on the calendar as an event at its start time', () => {
    expect(DEALS_PATH).toBe('/hi-pointe#deals');
    expect(matchRoute('/hi-pointe')).toMatchObject({ kind: 'section' });
    expect(pinInput(happy())).toEqual({
      itemKey: `house-promotion:${happy().id}`,
      title: 'Happy Hour: 20% off',
      detail: 'Every day, 9:00 AM to 11:59 AM. Everyone',
      path: '/hi-pointe#deals',
    });
    expect(calendarInput(happy(), '2026-12-22')).toEqual({
      kind: 'event',
      title: 'Hi-Pointe promotion: Happy Hour, 20% off',
      onDate: '2026-12-22',
      atTime: '09:00',
      note: 'For: Everyone. Runs 9:00 AM to 11:59 AM. An online order must be picked up between 9:00 and 11:59 AM to get the discount.',
    });
    expect(calendarInput(sunday(), '2026-12-27').atTime).toBeNull();
  });

  it('saves the pin and the calendar event through the workspace', async () => {
    const pin = await send('POST', '/api/pins', pinInput(happy()));
    expect(pin.status).toBe(201);
    const event = await send('POST', '/api/calendar', calendarInput(happy(), '2026-12-22'));
    expect(event.status).toBe(201);
  });
});

describe('where the promotions show', () => {
  it('adds Deals and rewards to the Hi-Pointe tab only, opened by its address, and the list to the workspace', () => {
    const store = read('web/app/pages/StorePage.tsx');
    expect(store).toContain("store.isHiPointe ? [['company', 'Company'], ['deals', 'Deals and rewards'], ...TABS] : store.menuCapturedOn === null ? TABS.slice(0, 1) : TABS;");
    expect(store).toContain("useState<Tab>(store.isHiPointe && hash === DEALS_HASH ? 'deals' : tabs[0]![0])");
    expect(store).toContain("{tab === 'deals' && <HousePromotions />}");
    expect(read('web/app/pages/DeskPage.tsx')).toContain("case 'promotions':\n      return <HousePromotions compact />;");
    expect(read('web/app/router.tsx')).toContain("if (path !== location.pathname + location.search + location.hash) {");
  });

  it('opens with the seven-day picture, then the groups, then the rules, and lets a promotion be pinned, dated and edited', () => {
    const part = read('web/app/parts/HousePromotions.tsx');
    expect(part.indexOf('<Week promotions')).toBeGreaterThan(-1);
    expect(part.indexOf('{!compact && <Week promotions')).toBeLessThan(part.indexOf('offer-groups-title'));
    expect(part.indexOf('offer-groups-title')).toBeLessThan(part.indexOf('{!compact && report.rules.length > 0 && rules}'));
    expect(part).toContain('<PinButton item={pinInput(promotion)} />');
    expect(part).toContain('addCalendarItem(calendarInput(promotion, onDate))');
    expect(part).toContain('{!compact && <HousePromotionEditor edit={edit} onClose={() => setEdit(null)} />}');
    expect(part).not.toMatch(/MenuIQ|Dutchie/);
  });

  it('fits six views in the Hi-Pointe tab strip, three to a row on a phone', () => {
    const css = read('web/app/styles/store.css');
    expect(css).toMatch(/\.segmented\.store-tabs\[data-count='6'\] \{\s*grid-template-columns: repeat\(6, minmax\(0, 1fr\)\);/);
    expect(css).toMatch(/\.segmented\.store-tabs\[data-count='6'\] \{\s*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
    expect(read('web/app/styles/index.css')).toContain("@import './house-promotions.css';");
    const offers = read('web/app/styles/house-promotions.css');
    expect(offers).toMatch(/\.offer-fold > summary \{[^}]*font-weight: 600;/);
    expect(offers).toMatch(/\.offer-fold \.offer \.company-more:not\(\[open\]\) \.company-more-mark \{\s*background: none;/);
  });
});

describe('the company facts taken from the store website on December 20, 2026', () => {
  let chapters: CompanyChapter[];
  const labels = (slug: string): string[] => chapters.find((chapter) => chapter.slug === slug)!.items.map((item) => item.label);
  const item = (slug: string, label: string) => chapters.find((chapter) => chapter.slug === slug)!.items.find((candidate) => candidate.label === label)!;

  beforeAll(async () => {
    chapters = await (await site.signedIn(gm, '/api/company')).json();
  });

  it('adds visiting, ordering and product facts after the facts already there', () => {
    expect(labels('store').slice(-12)).toEqual(['Parking', 'Getting there', 'Transit', 'Entrance', 'Identification', 'Picking up an online order', 'Returns', 'Tax as the website states it', 'Holiday hours', 'Appointments', 'Not sold', 'Other goods']);
    expect(labels('brands').slice(-8)).toEqual(['How Lush Labs rosin is made', 'Solventless formats', 'Rosin storage, as the website advises', 'Lush Gardens farming', '1st Smoke formats', 'Flower sizes at the deli counter', 'Other brands on the shelf', 'Testing']);
    expect(labels('marketing').slice(-6)).toEqual(['Playlist Live season', 'Website journal', 'Neighborhood pages on the website', 'Guides on the website', 'Facebook', 'Local partners']);
    expect(item('store', 'Identification').detail).toContain("A driver's license");
    expect(item('store', 'Tax as the website states it').value).toBe('Medical 4%. Adult-use 6% state plus 3% City of St. Louis');
  });

  it('lists the six steps of making rosin and the six journal posts with their dates', () => {
    expect(item('brands', 'How Lush Labs rosin is made').rows.map((row) => row.name)).toHaveLength(6);
    expect(item('brands', 'How Lush Labs rosin is made').rows[0]!.name).toBe('Fresh frozen plants are stirred slowly in ice and water.');
    expect(item('marketing', 'Website journal').rows.map((row) => [row.name, row.place])).toEqual([
      ["A local's guide to the Hi-Pointe neighborhood", 'September 7, 2026'],
      ['Solventless rosin, explained by the people who press it', 'September 21, 2026'],
      ['How the Missouri medical card works, from certification to renewal', 'September 28, 2026'],
      ['What cannabis tax you pay at the register in St. Louis', 'October 5, 2026'],
      ['Missouri cannabis laws explained for 2026', 'October 12, 2026'],
      ['Is weed legal in St. Louis and Missouri? The short answer and the fine print', 'November 26, 2026'],
    ]);
  });

  it('brings the loyalty and discount facts up to date, only where nobody has edited them', () => {
    expect(item('store', 'Loyalty program').value).toBe('Hi-Pointe Cannabis Rewards: free to join, 20% off for joining and 3% back on every purchase');
    expect(item('store', 'Standing discounts on the website').value).toContain('25% off solventless on Sundays');
    const sql = read('migrations/0040_company_website_december_20_2026.sql');
    expect(sql.match(/WHERE id = 3[12] AND updated_at IS NULL AND value = '/g)).toHaveLength(2);
    expect(chapters.filter((chapter) => ['store', 'brands', 'marketing'].includes(chapter.slug)).map((chapter) => chapter.asOf)).toEqual(['2026-12-20', '2026-12-20', '2026-12-20']);
  });
});
