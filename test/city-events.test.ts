import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NEWS_SOURCES } from '../src/worker/news';
import type { AreaEvent, CityEvent, CityEvents, SiteStatus, Updates } from '../src/shared/api';
import { heldText } from '../src/shared/event-dates';
import { DAILY_UPDATE, EVENT_PAGES, EVENT_RETRY_SECONDS, matches, nearStore, readEventPage } from '../src/worker/city-events';
import { dueJob, EVENT_JOBS, JOBS, runJob, STATE_JOBS } from '../src/worker/daily-reads';
import { cityEvents, listedDates, parkEvents } from '../src/worker/event-pages';
import { cityCalendarInput, cityPinInput, dayGroups, dayStrip, eventFinding, eventGroups, ofKind, whenText } from '../web/app/city-events';
import { handText, lateText, partText } from '../web/app/update-list';
import { cityPage, parkPage, type CityListing } from './support/calendar-pages';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

const TODAY = '2026-12-23';
const NOW = Date.parse('2026-12-23T16:10:00Z') / 1000;
const DAY = 86_400;

const FESTIVALS: CityListing[] = [
  { slug: 'garden-glow', name: 'Garden Glow', venue: 'Missouri Botanical Garden', cost: '$6 – $25', when: 'November 13, 2026 - January 2, 2027', kinds: ['festivals-special-events', 'holiday-fun', 'outdoor-recreation'] },
  { slug: 'way-of-lights', name: 'Way of Lights', venue: 'The National Shrine of Our Lady of the Snows', when: 'November 20 - December 31' },
  { slug: 'wild-lights-5/2026-12-23', name: 'Wild Lights', venue: 'Saint Louis Zoo', when: 'December 23 @ 5:00 pm - 8:30 pm', repeats: true, kinds: ['family-friendly', 'festivals-special-events'] },
  { slug: 'schlaflys-35th-anniversary', name: 'Schlafly’s 35th Anniversary', venue: 'Schlafly Tap Room', cost: 'Free', when: 'December 26', kinds: ['festivals-special-events', 'food-drink', 'music'] },
  { slug: 'boat-show', name: 'St. Louis Boat, Fishing & Sport Show', venue: 'America’s Center & The Dome', when: 'February 19, 2027 @ 10:00 am - 8:00 pm', repeats: true },
  { slug: 'robert-french-film-festival', name: 'Robert French Film Festival', venue: 'Hi-Pointe Theatre', when: 'April 9, 2027 - April 13, 2027' },
];
const PARK = [
  { slug: '2026/mo-history-noon-years-eve', name: 'Noon Year’s Eve', date: 'Thursday, December 31, 2026', from: '10:00 AM', to: '1:00 PM', address: 'Missouri History Museum 5700 Lindell Boulevard University City, MO, 63130 United States' },
  { slug: '2026/frostbite-race-series-dec-26', name: 'Frostbite Series: 2M/10M', date: 'Saturday, December 26, 2026', from: '8:00 AM', to: '11:00 AM', address: 'Dennis & Judith Jones Visitor and Education Center 5595 Grand Drive in Forest Park St. Louis, Mo 63112' },
  { slug: '2026/zoo-wild-lights', name: 'Wild Lights', date: 'Friday, November 20, 2026', from: '5:00 PM', to: '8:30 PM', lastDate: 'Wednesday, December 30, 2026', address: 'Saint Louis Zoo 1 Government Drive St. Louis, MO, 63110 United States' },
];

const reply = (body: string, status = 200) => async (): Promise<Response> => new Response(body, { status, headers: { 'Content-Type': 'text/html' } });
const page = (job: string): (typeof EVENT_PAGES)[number] => EVENT_PAGES.find((each) => each.job === job)!;

describe('reading the calendar pages', () => {
  it('reads the listing and never the featured strip, a heading, a picture or a date inside a description', () => {
    const read = cityEvents(cityPage([...FESTIVALS.slice(0, 5), { slug: 'no-date', name: 'No date yet', venue: 'Soulard', when: 'To be announced', about: 'Last held March 9, 2027.' }, FESTIVALS[5]!]), TODAY);
    expect(read.map((event) => event.key)).toEqual(['garden-glow', 'way-of-lights', 'wild-lights-5', 'schlaflys-35th-anniversary', 'boat-show', 'robert-french-film-festival']);
    expect(read[0]).toEqual({
      key: 'garden-glow', name: 'Garden Glow', place: 'Missouri Botanical Garden', cost: '$6 to $25', startsOn: '2026-11-13', endsOn: '2027-01-02', hours: '', repeats: false,
      kinds: ['festivals-special-events', 'holiday-fun', 'outdoor-recreation'], link: 'https://explorestlouis.com/event/garden-glow/',
    });
    expect(read[2]).toMatchObject({ startsOn: TODAY, endsOn: TODAY, hours: '5:00 PM to 8:30 PM', repeats: true, link: 'https://explorestlouis.com/event/wild-lights-5/2026-12-23/' });
    expect(read[3]).toMatchObject({ name: 'Schlafly’s 35th Anniversary', cost: 'Free', startsOn: '2026-12-26', hours: '' });
    expect(read[4]).toMatchObject({ name: 'St. Louis Boat, Fishing & Sport Show', place: 'America’s Center & The Dome', cost: '', startsOn: '2027-02-19' });
    expect(read[5]!.kinds).toEqual(['festivals-special-events']);
    expect(cityEvents('<html><main>Nothing here. December 24</main></html>', TODAY)).toEqual([]);
  });

  it('works out each way the calendar writes a date', () => {
    const cases: Array<[string, string, string, string]> = [
      ['February 6, 2027 @ 7:00 pm - 11:00 pm', '2027-02-06', '2027-02-06', '7:00 PM to 11:00 PM'],
      ['February 5, 2027 @ 7:00 pm', '2027-02-05', '2027-02-05', '7:00 PM'],
      ['January 16, 2027 - January 17, 2027', '2027-01-16', '2027-01-17', ''],
      ['November 24, 2026 - January 24, 2027', '2026-11-24', '2027-01-24', ''],
      ['December 26 @ 9:00 am - December 27 @ 3:30 pm', '2026-12-26', '2026-12-27', ''],
      ['December 5 - December 27', '2026-12-05', '2026-12-27', ''],
    ];
    for (const [text, startsOn, endsOn, hours] of cases) expect(listedDates(text, TODAY), text).toEqual({ startsOn, endsOn, hours });
    expect(listedDates('January 16 - 17, 2027', '2027-01-02')).toEqual({ startsOn: '2027-01-16', endsOn: '2027-01-17', hours: '' });
    expect(listedDates('December 31', '2027-01-01')).toEqual({ startsOn: '2026-12-31', endsOn: '2026-12-31', hours: '' });
    for (const text of ['December 2026', 'No date here', 'February 30, 2027', 'March 9, 2027 - March 2, 2027']) expect(listedDates(text, TODAY), text).toBeNull();
  });

  it('reads the Forest Park calendar once per event, with its hours and the name of the place', () => {
    expect(parkEvents(parkPage(PARK))).toEqual([
      { key: 'mo-history-noon-years-eve', name: 'Noon Year’s Eve', place: 'Missouri History Museum', cost: '', startsOn: '2026-12-31', endsOn: '2026-12-31', hours: '10:00 AM to 1:00 PM', repeats: false, kinds: [], link: 'https://www.forestparkforever.org/calendar/2026/mo-history-noon-years-eve' },
      { key: 'frostbite-race-series-dec-26', name: 'Frostbite Series: 2M/10M', place: 'Dennis & Judith Jones Visitor and Education Center', cost: '', startsOn: '2026-12-26', endsOn: '2026-12-26', hours: '8:00 AM to 11:00 AM', repeats: false, kinds: [], link: 'https://www.forestparkforever.org/calendar/2026/frostbite-race-series-dec-26' },
      { key: 'zoo-wild-lights', name: 'Wild Lights', place: 'Saint Louis Zoo', cost: '', startsOn: '2026-11-20', endsOn: '2026-12-30', hours: '', repeats: false, kinds: [], link: 'https://www.forestparkforever.org/calendar/2026/zoo-wild-lights' },
    ]);
  });

  it('knows which places are near the store and which names are the same yearly event', () => {
    for (const place of ['Saint Louis Zoo', 'The Muny Grounds in Forest Park', 'Hi-Pointe Theatre', 'Pat Connolly’s', 'Saint Louis Science Center']) expect(nearStore(place), place).toBe(true);
    for (const place of ['America’s Center & The Dome', 'Contemporary Art Museum St. Louis', 'Schlafly Tap Room', '']) expect(nearStore(place), place).toBe(false);
    expect(matches('2027 Saint Louis Art Fair', 'st louis art fair')).toBe(true);
    expect(matches('Laumeier Art Fair', 'st louis art fair')).toBe(false);
    expect(matches('St. Patrick’s Day Parade', 'patricks dogtown')).toBe(false);
    expect(matches('PrideFest St. Charles', 'pridefest -charles')).toBe(false);
    expect(matches('Anything', '')).toBe(false);
  });
});

describe('what the site keeps', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let token: string;

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
    await addAccount(database.db, 'gm', 'correct-horse-battery');
    token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  });

  afterAll(async () => {
    await database.close();
  });

  beforeEach(async () => {
    await database.db.batch(['city_events', 'scheduled_reads', 'news_checks'].map((table) => database.db.prepare(`DELETE FROM ${table}`)));
    site.now = NOW;
  });

  const load = async <T>(path: string): Promise<T> => (await site.signedIn(token, path)).json() as Promise<T>;
  const known = async (name: string): Promise<AreaEvent> => (await load<AreaEvent[]>('/api/events')).find((event) => event.name.startsWith(name))!;
  const keep = (job: string, body: string, today = TODAY): Promise<void> => readEventPage(database.db, reply(body), page(job), today, NOW);

  it('lists what is on, joins the same event from two calendars, and leaves out what has ended', async () => {
    expect(await load<CityEvents>('/api/city-events')).toEqual({ readOn: null, events: [] });
    await keep('events-festivals-1', cityPage([...FESTIVALS, { slug: 'kwanzaa-celebration-2026', name: 'Kwanzaa Celebration 2026', venue: 'Saint Louis Art Museum', cost: 'Free', when: 'December 27 @ 10:00 am - 3:00 pm' }, { slug: 'over', name: 'Over', when: 'December 1 - December 22' }]));
    await keep('events-forest-park', parkPage([...PARK, { slug: '2026/slam-kwanzaa', name: 'Kwanzaa Celebration', date: 'Sunday, December 27, 2026', from: '10:00 AM', to: '3:00 PM', address: 'Saint Louis Art Museum 1 Fine Arts Drive St. Louis' }]));
    const report = await load<CityEvents>('/api/city-events');
    expect(report.readOn).toBe(TODAY);
    expect(report.events.map((event) => event.name)).not.toContain('Over');
    const kwanzaa = report.events.filter((event) => event.name.startsWith('Kwanzaa'));
    expect(kwanzaa).toHaveLength(1);
    expect(kwanzaa[0]).toMatchObject({ cost: 'Free', festival: true, nearStore: true, hours: '10:00 AM to 3:00 PM' });
    expect(report.events.find((event) => event.name === 'Schlafly’s 35th Anniversary')).toMatchObject({ festival: true, music: true, food: true, family: false, nearStore: false });
    site.now = Date.parse('2027-01-20T18:00:00Z') / 1000;
    token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    expect((await load<CityEvents>('/api/city-events')).events.map((event) => event.name)).toEqual(['St. Louis Boat, Fishing & Sport Show', 'Robert French Film Festival']);
  });

  it('drops an event its calendar has stopped listing, but never on a failed or empty read', async () => {
    const names = async (): Promise<string[]> => (await database.db.prepare('SELECT name FROM city_events ORDER BY name').all<{ name: string }>()).results.map((row) => row.name);
    await keep('events-festivals-1', cityPage(FESTIVALS));
    const before = await names();
    await expect(readEventPage(database.db, reply('no', 403), page('events-festivals-1'), '2026-12-28', NOW)).rejects.toThrow('explorestlouis.com answered 403');
    await expect(readEventPage(database.db, reply('<main></main>'), page('events-festivals-1'), '2026-12-28', NOW)).rejects.toThrow('the calendar listed no events');
    expect(await names()).toEqual(before);
    await readEventPage(database.db, reply('gone', 404), page('events-festivals-6'), '2026-12-28', NOW);
    expect(await names()).toEqual(before);
    await keep('events-festivals-1', cityPage(FESTIVALS.slice(4)), '2026-12-24');
    expect(await names()).toEqual(before.filter((name) => name !== 'Wild Lights'));
    await keep('events-festivals-1', cityPage(FESTIVALS.slice(4)), '2026-12-25');
    expect(await names()).toEqual(['Robert French Film Festival', 'St. Louis Boat, Fishing & Sport Show']);
  });

  it('fills in a yearly event when its new date is published, keeps the old entry, and never replaces a date a person set', async () => {
    expect(await known('St. Louis Earth Day')).toMatchObject({ startsOn: '2027-04-24', held: 'Saturday, April 24, 2027, 10:00 AM to 5:00 PM' });
    expect((await known('Paint Louis')).startsOn).toBe('');
    const mardiGras = await known('Soulard Mardi Gras');
    const listing: CityListing[] = [
      { slug: 'paint-louis-2027', name: 'Paint Louis 2027', venue: 'Flood Wall', when: 'September 3, 2027 - September 5, 2027' },
      { slug: 'bud-light-grand-parade', name: 'Bud Light Grand Parade', venue: 'Soulard', when: 'February 6, 2027 @ 11:00 am' },
      { slug: 'st-patricks-day-parade', name: 'St. Patrick’s Day Parade', venue: 'Downtown St. Louis', when: 'March 13, 2027 @ 12:00 pm' },
    ];
    await keep('events-festivals-1', cityPage(listing));
    expect(await known('Paint Louis')).toMatchObject({
      held: 'Friday, September 3 to Sunday, September 5, 2027', startsOn: '2027-09-03', endsOn: '2027-09-05', link: 'https://explorestlouis.com/event/paint-louis-2027/',
      source: 'Explore St. Louis, read December 23, 2026', asOf: TODAY, updatedAt: NOW, updatedBy: DAILY_UPDATE,
    });
    expect(await known('Soulard Mardi Gras')).toEqual(mardiGras);
    expect((await known('St. Patrick')).startsOn).toBe('2027-03-17');
    const change = await database.db.prepare('SELECT changed_by AS changedBy, before FROM area_event_changes ORDER BY id DESC LIMIT 1').first<{ changedBy: string; before: string }>();
    expect(change?.changedBy).toBe(DAILY_UPDATE);
    expect(JSON.parse(change!.before)).toMatchObject({ name: 'Paint Louis', startsOn: '' });

    await database.db.prepare("UPDATE area_events SET starts_on = '2027-09-10', ends_on = '2027-09-12', updated_by = 'Jordan' WHERE name = 'Paint Louis'").run();
    await keep('events-festivals-1', cityPage(listing));
    expect((await known('Paint Louis')).startsOn).toBe('2027-09-10');
  });

  it('reads the calendars after the leagues and the menus, one page a run, and waits six hours after a failure', async () => {
    expect(EVENT_PAGES).toHaveLength(12);
    expect(new Set(EVENT_PAGES.map((each) => each.job)).size).toBe(12);
    const done = database.db.prepare('INSERT INTO scheduled_reads (job, last_ok_on, last_ok_at, last_tried_at) VALUES (?1, ?2, ?3, ?3)');
    expect((await dueJob(database.db, NOW))?.name).toBe(JOBS[0]!.name);
    await database.db.batch(JOBS.map((job) => done.bind(job.name, TODAY, NOW - 600)));
    expect((await dueJob(database.db, NOW))?.name).toBe('events-forest-park');
    const afternoon = NOW + 5 * 3600;
    expect((await dueJob(database.db, afternoon, { address: 'https://menus.example', key: 'k' }))?.name).toMatch(/^menu-/);
    await database.db.batch([...EVENT_JOBS.slice(1), ...STATE_JOBS].map((job) => done.bind(job.name, TODAY, NOW - 600)));
    expect(await runJob(database.db, EVENT_JOBS[0]!, NOW, reply('no', 403))).toBe(false);
    expect(await dueJob(database.db, NOW + EVENT_RETRY_SECONDS - 60)).toBeNull();
    expect((await dueJob(database.db, NOW + EVENT_RETRY_SECONDS))?.name).toBe('events-forest-park');
  });

  it('lists when each part last updated, without naming where menus come from or why one failed', async () => {
    const seed = database.db.prepare('INSERT INTO scheduled_reads (job, last_ok_on, last_ok_at, last_tried_at, last_error) VALUES (?1, ?2, ?3, ?4, ?5)');
    await database.db.batch([
      seed.bind('menu-hi-pointe', TODAY, NOW - 100, NOW - 100, ''),
      seed.bind('blues-schedule', '2026-12-19', NOW - 4 * DAY, NOW - 60, 'secret-host answered 500'),
      ...EVENT_JOBS.filter((job) => job.name.startsWith('events-food')).map((job, index) => seed.bind(job.name, TODAY, NOW - 500 + index, NOW - 500 + index, '')),
      seed.bind('events-music-1', TODAY, NOW - 50, NOW - 50, ''),
      database.db.prepare('INSERT INTO news_checks (source_id, attempted_at, ok, items_found, error) VALUES (?1, ?2, 0, 0, ?3)').bind(NEWS_SOURCES[0]!.id, NOW - 30, 'x'),
    ]);
    const response = await site.signedIn(token, '/api/updates');
    const body = await response.text();
    expect(body).not.toMatch(/secret-host|menuiq|answered/i);
    const updates = JSON.parse(body) as Updates;
    expect(updates.groups.map((group) => [group.title, group.parts.length])).toEqual([['Store menus', 10],
      ['State of Missouri', 2], ['St. Louis events', 4], ['St. Louis teams', 6], ['Industry news', 3]]);
    const part = (title: string, name: string): Updates['groups'][number]['parts'][number] => updates.groups.find((group) => group.title === title)!.parts.find((each) => each.name === name)!;
    expect(part('Store menus', 'Hi-Pointe Cannabis')).toMatchObject({ lastAt: NOW - 100, loadedOn: '2026-12-19', late: true });
    expect(part('St. Louis teams', 'Blues schedule and scores')).toMatchObject({ lastAt: NOW - 4 * DAY, late: true });
    expect(partText(part('St. Louis teams', 'Blues schedule and scores'))).toBe('December 19, 2026 at 10:10 AM Central. Tries since then did not work');
    expect(part('St. Louis events', 'Food and drink events')).toMatchObject({ lastAt: NOW - 500, late: false });
    expect(part('St. Louis events', 'Music events').lastAt).toBeNull();
    expect(part('St. Louis events', 'Forest Park events')).toMatchObject({ lastAt: null, triedAt: null, late: false });
    expect(partText(part('St. Louis events', 'Forest Park events'))).toBe('Waiting for the first update');
    expect(partText(part('Store menus', 'Hi-Pointe Cannabis'))).toBe('December 23, 2026 at 10:08 AM Central. No newer menu than December 19, 2026');
    expect(partText(part('Industry news', NEWS_SOURCES[0]!.name))).toContain('The last try did not work: December 23, 2026');
    expect(lateText(updates)).toMatch(/^\d+ of 25 parts that update themselves are more than two days behind/);
    expect(updates.byHand).toContainEqual({ name: 'Missouri cannabis sales', basis: 'Through', on: '2026-11' });
    expect(updates.byHand).toHaveLength(9);
    expect([handText('Through', '2026-11'), handText('Read', '2026-12-18')]).toEqual(['Through November 2026', 'Read December 18, 2026']);
    const status = await load<SiteStatus>('/api/status');
    expect(status.daily).toEqual({ ok: false, tried: 4, current: 3 });
  });
});

describe('the events page', () => {
  const event = (change: Partial<CityEvent>): CityEvent => ({ key: 'a', name: 'A', place: 'P', cost: '', startsOn: TODAY, endsOn: TODAY, hours: '', repeats: false, festival: false, music: false, food: false, family: false, nearStore: false, link: 'https://x.test', ...change });
  const list = [
    event({ key: '1', hours: '7:30 PM to 9:00 PM', nearStore: true }),
    event({ key: '2', startsOn: '2026-12-26', endsOn: '2026-12-27', music: true }),
    event({ key: '3', startsOn: '2026-12-31', endsOn: '2026-12-31' }),
    event({ key: '4', startsOn: '2027-01-22', endsOn: '2027-01-23', festival: true }),
    event({ key: '5', startsOn: '2026-11-13', endsOn: '2027-01-02' }),
  ];

  it('groups by when, with long runs kept apart', () => {
    expect(eventGroups(list, TODAY).map((group) => [group.title, group.events.map((each) => each.key).join()])).toEqual([
      ['Today, December 23, 2026', '1'],
      ['Later this week, through December 27, 2026', '2'],
      ['Next week, December 28, 2026 to January 3, 2027', '3'],
      ['Later in January 2027', '4'],
      ['Running for more than a week', '5'],
    ]);
    expect(ofKind(list, 'music').map((each) => each.key)).toEqual(['2']);
    expect(eventFinding(list, TODAY)).toBe('3 events are listed from December 23, 2026 to January 5, 2027. 1 is near the store.');
  });

  it('counts each of the next 14 days, and leaves long runs out of the count', () => {
    const strip = dayStrip(list, TODAY);
    expect(strip).toHaveLength(14);
    for (const each of strip.filter((day) => day.count > 0)) expect(dayGroups(list, each.iso)[0]!.events, each.iso).toHaveLength(each.count);
    expect(dayGroups(list, '2026-12-26').map((group) => [group.title, group.events.map((found) => found.key).join()])).toEqual([['Saturday, December 26, 2026', '2'], ['Running for more than a week', '5']]);
    expect(strip.slice(0, 5).map((each) => [each.weekday, each.day, each.count])).toEqual([['Wed', 'Dec 23', 1], ['Thu', 'Dec 24', 0], ['Fri', 'Dec 25', 0], ['Sat', 'Dec 26', 1], ['Sun', 'Dec 27', 1]]);
  });

  it('says when in plain words and carries the time to the calendar', () => {
    expect(whenText(list[4]!, TODAY)).toBe('Open now, through January 2, 2027');
    expect(heldText('2026-12-31', '2027-01-01', '')).toBe('Thursday, December 31, 2026 to Friday, January 1, 2027');
    expect(cityCalendarInput(list[0]!, TODAY)).toMatchObject({ onDate: TODAY, atTime: '19:30', kind: 'event' });
    expect(cityCalendarInput(list[4]!, TODAY)).toMatchObject({ onDate: TODAY, atTime: null });
    expect(cityPinInput(list[0]!)).toMatchObject({ itemKey: 'city-event:1', path: '/st-louis-events' });
  });
});
