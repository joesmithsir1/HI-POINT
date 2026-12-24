import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { LIMITS, type AreaEvent, type AreaEventInput, type WorkList } from '../src/shared/api';
import { calendarInput, countdown, daysUntil, facts, inOrder, listEntry, pinInput, split } from '../web/app/area-events';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let gm: string;
let seeded: AreaEvent[];
let cannabis: AreaEvent[];

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const named = (events: AreaEvent[], start: string): AreaEvent => events.find((event) => event.name.startsWith(start))!;

function send(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> {
  return site.signedIn(gm, path, write(method, body));
}

async function events(): Promise<AreaEvent[]> {
  return (await site.signedIn(gm, '/api/events')).json();
}

const INPUT: AreaEventInput = {
  name: 'Test event',
  held: 'One Saturday',
  startsOn: '2027-05-01',
  endsOn: '2027-05-02',
  place: 'Forest Park',
  attendance: '500',
  audience: 'Neighbors',
  about: 'A test.',
  organizer: 'A test organizer',
  cost: 'Free',
  link: 'https://example.org/event',
  source: 'Entered by hand',
  cannabis: false,
};

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  const every = await events();
  seeded = every.filter((event) => !event.cannabis);
  cannabis = every.filter((event) => event.cannabis);
});

afterAll(async () => {
  await database.close();
});

describe('St. Louis events', () => {
  it('require signing in to read or change', async () => {
    expect((await site.request('/api/events')).status).toBe(401);
    expect((await site.request('/api/events', write('POST', INPUT))).status).toBe(401);
    expect((await site.request('/api/events/1', write('DELETE'))).status).toBe(401);
  });

  it('lists the 11 events loaded on December 20, 2026, each with a source and a secure link', () => {
    expect(seeded.map((event) => event.name)).toEqual([
      'Soulard Mardi Gras: Bud Light Grand Parade',
      "St. Patrick's Day in Dogtown: parade and Irish festival",
      'St. Louis Earth Day Festival',
      'Shakespeare in the Park',
      'Shakespeare in the Streets: Dogtown',
      'The Muny, 2027 season',
      'PrideFest St. Louis',
      'MATI (Music at the Intersection)',
      'Paint Louis',
      'Great Forest Park Balloon Race',
      'Saint Louis Art Fair',
    ]);
    for (const event of seeded) {
      expect(event.source, event.name).not.toBe('');
      expect(event.link, event.name).toMatch(/^https:\/\/\S+$/);
      expect([event.asOf, event.updatedAt, event.updatedBy], event.name).toEqual([event.name === 'St. Louis Earth Day Festival' ? '2026-12-23' : '2026-12-20', null, '']);
      for (const value of [event.held, event.place, event.attendance, event.audience, event.about, event.organizer, event.cost]) {
        expect(value.length, event.name).toBeGreaterThan(0);
        expect(value.length, event.name).toBeLessThanOrEqual(LIMITS.listText);
      }
    }
  });

  it('lists the cannabis events in the area apart from the large city events, each with a source and a secure link', () => {
    expect(cannabis).toHaveLength(38);
    expect(cannabis.filter((event) => event.startsOn !== '')).toHaveLength(13);
    for (const event of cannabis) {
      expect(event.link, event.name).toMatch(/^https:\/\/\S+$/);
      expect(event.asOf, event.name).toBe('2026-12-23');
      for (const value of [event.held, event.place, event.attendance, event.audience, event.about, event.organizer, event.cost, event.source]) {
        expect(value.length, event.name).toBeGreaterThan(0);
        expect(value.length, event.name).toBeLessThanOrEqual(LIMITS.listText);
      }
    }
    expect(new Set([...seeded, ...cannabis].map((event) => event.name)).size).toBe(49);
    expect(cannabis.map((event) => event.name)).toEqual(expect.arrayContaining(['The Loop 420 Street Fest', 'Best Buds infused dinner series', 'CannaCon Midwest']));
  });

  it('gives a date only to the six events whose 2027 dates are published', () => {
    expect(seeded.filter((event) => event.startsOn !== '').map((event) => [event.name.split(':')[0], event.startsOn, event.endsOn])).toEqual([
      ['Soulard Mardi Gras', '2027-02-06', '2027-02-06'],
      ["St. Patrick's Day in Dogtown", '2027-03-17', '2027-03-17'],
      ['St. Louis Earth Day Festival', '2027-04-24', '2027-04-24'],
      ['The Muny, 2027 season', '2027-06-14', ''],
      ['MATI (Music at the Intersection)', '2027-07-15', '2027-07-18'],
      ['Great Forest Park Balloon Race', '2027-09-17', '2027-09-18'],
    ]);
    for (const event of seeded.filter((candidate) => candidate.startsOn === '')) expect(event.held, event.name).toMatch(/not found|not announced/);
  });

  it('states attendance only where the organizer or a named publication gave a figure', () => {
    expect(named(seeded, 'Great Forest Park').attendance).toMatch(/^More than 100,000/);
    expect(named(seeded, 'Saint Louis Art Fair').attendance).toMatch(/^130,000/);
    expect(named(seeded, "St. Patrick's Day").attendance).toBe('In the tens of thousands, according to Dogtown United');
    expect(named(seeded, 'St. Louis Earth Day').attendance).toBe('Not stated');
  });

  it('puts dated events first, soonest first, then the ones with no date, and separates events already held', () => {
    expect(inOrder(seeded).map((event) => event.id)).toEqual([1, 2, 3, 6, 8, 10, 4, 5, 7, 9, 11]);
    expect(inOrder([...seeded].reverse()).map((event) => event.id)).toEqual([1, 2, 3, 6, 8, 10, 11, 9, 7, 5, 4]);
    const early = split(seeded, '2026-12-20');
    expect([early.upcoming.length, early.undated.length, early.past.length]).toEqual([6, 5, 0]);
    const later = split(seeded, '2027-07-16');
    expect(later.past.map((event) => event.id)).toEqual([1, 2, 3, 6]);
    expect(later.upcoming.map((event) => event.id)).toEqual([8, 10]);
    expect(split(seeded, '2027-07-19').upcoming.map((event) => event.id)).toEqual([10]);
  });

  it('counts the days to an event', () => {
    const parade = named(seeded, 'Soulard');
    expect(daysUntil(parade, '2026-12-20')).toBe(48);
    expect(daysUntil(parade, '2027-02-06')).toBe(0);
    expect(daysUntil(named(seeded, 'Paint Louis'), '2026-12-20')).toBeNull();
    expect([countdown(48), countdown(1), countdown(0), countdown(-1), countdown(null)]).toEqual(['In 48 days', 'Tomorrow', 'Today', 'Started', 'Date not set']);
  });

  it('shows only the facts that have a value', () => {
    expect(facts(named(seeded, 'Soulard')).map(([label]) => label)).toEqual(['Where', 'Attendance', 'Who attends', 'Organizer', 'Cost']);
    expect(facts({ ...seeded[0]!, attendance: '', cost: '' }).map(([label]) => label)).toEqual(['Where', 'Who attends', 'Organizer']);
  });

  it('adds every event to an events list in the workspace as it stands', async () => {
    const made: WorkList[] = await (await send('POST', '/api/lists', { kind: 'events', title: 'Events of interest' })).json();
    const list = made.find((candidate) => candidate.kind === 'events')!;
    for (const event of seeded) {
      expect((await send('POST', `/api/lists/${list.id}/items`, listEntry(event))).status, event.name).toBe(201);
    }
    const dogtown = listEntry(named(seeded, "St. Patrick's Day"));
    expect(dogtown.contact).toBe('Ancient Order of Hibernians (parade) and Dogtown United (festival)');
    expect(dogtown.note).toBe('Cost: Free');
    expect(listEntry({ ...seeded[0]!, cost: '' }).note).toBe('');
  });

  it('puts a dated event on the calendar on its first day and offers no calendar entry for one with no date', async () => {
    const parade = calendarInput(named(seeded, 'Soulard'))!;
    expect([parade.kind, parade.title, parade.onDate, parade.atTime]).toEqual(['event', 'Soulard Mardi Gras: Bud Light Grand Parade', '2027-02-06', null]);
    expect(parade.note).toContain('Saturday, February 6, 2027, 11:00 AM');
    expect(calendarInput(named(seeded, 'Paint Louis'))).toBeNull();
    for (const event of seeded.filter((candidate) => candidate.startsOn !== '')) {
      expect((await send('POST', '/api/calendar', calendarInput(event))).status, event.name).toBe(201);
    }
  });

  it('pins an event under its own key', async () => {
    expect(pinInput(seeded[1]!).itemKey).toBe('area-event:2');
    expect((await send('POST', '/api/pins', pinInput(seeded[1]!))).status).toBe(201);
  });

  it('adds an event, with the name of the person and the time', async () => {
    const response = await send('POST', '/api/events', INPUT);
    expect(response.status).toBe(201);
    const added = named(await response.json(), 'Test event');
    expect(added).toEqual({ ...INPUT, id: added.id, asOf: '', updatedAt: site.now, updatedBy: 'Name of gm' });
  });

  it.each<[string, Partial<Record<keyof AreaEventInput, unknown>>]>([
    ['no name', { name: ' ' }],
    ['a name that is too long', { name: 'x'.repeat(LIMITS.listText + 1) }],
    ['a place that is too long', { place: 'x'.repeat(LIMITS.listText + 1) }],
    ['a link that is not secure', { link: 'http://example.org' }],
    ['a link with a space', { link: 'https://example.org/a b' }],
    ['a first day that is not a date', { startsOn: '2027-02-30' }],
    ['a last day before the first day', { endsOn: '2027-04-30' }],
    ['a last day with no first day', { startsOn: '' }],
    ['a missing field', { cost: undefined }],
    ['a field that is not text', { about: 4 }],
  ])('refuses an event with %s', async (_label, change) => {
    expect((await send('POST', '/api/events', { ...INPUT, ...change })).status).toBe(400);
    expect((await send('PATCH', '/api/events/1', { ...INPUT, ...change })).status).toBe(400);
  });

  it('edits an event and keeps the wording it replaced', async () => {
    const before = named(await events(), 'Paint Louis');
    const response = await send('PATCH', `/api/events/${before.id}`, { ...INPUT, name: 'Paint Louis 2027', startsOn: '2027-09-03', endsOn: '2027-09-05' });
    expect(response.status).toBe(200);
    const after = named(await response.json(), 'Paint Louis 2027');
    expect([after.id, after.startsOn, after.endsOn, after.updatedBy, after.asOf]).toEqual([before.id, '2027-09-03', '2027-09-05', 'Name of gm', '2026-12-20']);
    const change = await database.db
      .prepare("SELECT changed_by AS changedBy, action, before FROM area_event_changes WHERE event_id = ?1 AND action = 'edit'")
      .bind(before.id)
      .first<{ changedBy: string; action: string; before: string }>();
    expect(change!.changedBy).toBe('Name of gm');
    expect(JSON.parse(change!.before).name).toBe('Paint Louis');
    expect(JSON.parse(change!.before).held).toBe(before.held);
  });

  it('removes an event from the list and keeps the row and what it said', async () => {
    const target = named(await events(), 'Test event');
    const response = await send('DELETE', `/api/events/${target.id}`);
    expect(response.status).toBe(200);
    expect(((await response.json()) as AreaEvent[]).some((event) => event.id === target.id)).toBe(false);
    const row = await database.db.prepare('SELECT name, removed_at AS removedAt FROM area_events WHERE id = ?1').bind(target.id).first<{ name: string; removedAt: number }>();
    expect(row).toEqual({ name: 'Test event', removedAt: site.now });
    const change = await database.db.prepare("SELECT before FROM area_event_changes WHERE event_id = ?1 AND action = 'remove'").bind(target.id).first<{ before: string }>();
    expect(JSON.parse(change!.before).name).toBe('Test event');
    expect((await send('PATCH', `/api/events/${target.id}`, INPUT)).status).toBe(404);
    expect((await send('DELETE', `/api/events/${target.id}`)).status).toBe(404);
  });

  it('answers a path or a method it does not handle', async () => {
    expect((await send('DELETE', '/api/events')).status).toBe(405);
    expect((await send('POST', '/api/events/1', INPUT)).status).toBe(405);
    expect((await site.signedIn(gm, '/api/events/0')).status).toBe(404);
    expect((await site.signedIn(gm, '/api/events/1/extra')).status).toBe(404);
  });

  it('stops at the limit on the number of events', async () => {
    const live = (await events()).length;
    const rows = Array.from({ length: LIMITS.areaEvents - live }, (_unused, index) =>
      database.db.prepare("INSERT INTO area_events (position, name, held, starts_on, ends_on, place, attendance, audience, about, organizer, cost, link, source, as_of) VALUES (?1, ?2, '', '', '', '', '', '', '', '', '', '', '', '')").bind(1000 + index, `Filler ${index}`),
    );
    await database.db.batch(rows);
    const response = await send('POST', '/api/events', INPUT);
    expect(response.status).toBe(409);
  });
});

describe('the events reference page', () => {
  const view = read('web/app/parts/AreaEvents.tsx');
  const panel = read('web/app/parts/SidePanel.tsx');
  const store = read('web/app/lists-store.ts');

  it('is its own page, reached from the reference panel', () => {
    expect(read('web/app/pages/ReferencePages.tsx')).toMatch(/export function EventsPage\(\{ path \}: \{ path: string \}\) \{[\s\S]*return \(\s*<div class="reference-page">\s*<AreaEvents \/>/);
    expect(read('web/app/pages/SectionPage.tsx')).toContain("{section.id === 'st-louis-events' && <EventsPage path={path} />}");
    expect(panel).not.toContain('AreaEvents');
  });

  it('adds to the list named Events of interest, making it when there is none', () => {
    expect(store).toContain("export const EVENTS_OF_INTEREST = 'Events of interest';");
    expect(store).toContain("addToList('events', EVENTS_OF_INTEREST, entry)");
    expect(store).toMatch(/changeLists\('POST', `\/\$\{list\.id\}\/items`, entry\)/);
    expect(view).toContain('addToEventsOfInterest(listEntry(event))');
  });

  it('offers the calendar only for an event with a date and says what happened after each press', () => {
    expect(view).toMatch(/\{dated !== null && \(\s*<button[^>]*onClick=\{\(\) => void toCalendar\(\)\}/);
    expect(view).toContain('Added to your calendar.');
    expect(view).toContain('setStatus(listAddText(result));');
    expect(view).toMatch(/class="area-event-status" role="status"/);
  });

  it('groups the events under three titles, each on its own plate, and loads the stylesheet', () => {
    expect(view).toMatch(/<section class="plate panel-kind" key=\{title\} aria-label=\{title\}>[\s\S]*?<div class="reference-grid">[\s\S]*?plate\(title, list\)/);
    for (const title of ['With a date, soonest first', 'Held each year, date not yet published', 'Already held']) expect(view).toContain(`'${title}'`);
    expect(read('web/app/styles/index.css')).toContain("@import './area-events.css';");
  });
});
