import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LIMITS, type CalendarItem, type JournalEntry, type Workspace } from '../src/shared/api';
import { isClockTime, isIsoDate } from '../src/shared/dates';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const PASSWORD = 'correct-horse-battery';
const EVENT = { kind: 'event', title: 'Vendor day with Robust', onDate: '2027-01-14', atTime: '13:30', note: 'Set up by noon' };
let database: LocalDatabase;
let site: TestSite;
let gm: string;
let ceo: string;

beforeAll(async () => {
  database = await openLocalDatabase();
});

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', PASSWORD);
  await addAccount(database.db, 'ceo', PASSWORD);
  gm = sessionToken(await site.signIn('gm', PASSWORD));
  ceo = sessionToken(await site.signIn('ceo', PASSWORD));
});

async function workspace(token: string): Promise<Workspace> {
  return (await site.signedIn(token, '/api/workspace')).json();
}

describe('dates and times', () => {
  it('accept real calendar dates only', () => {
    expect(isIsoDate('2028-02-29')).toBe(true);
    for (const value of ['2027-02-29', '2027-13-01', '2027-00-10', '2027-1-5', '01/14/2027', '']) expect(isIsoDate(value)).toBe(false);
  });

  it('accept 24-hour times only', () => {
    expect(isClockTime('00:00')).toBe(true);
    expect(isClockTime('23:59')).toBe(true);
    for (const value of ['24:00', '9:30', '12:60', '1:30 PM', '']) expect(isClockTime(value)).toBe(false);
  });
});

describe('calendar items', () => {
  it('are added, listed by date then time, edited, marked done and removed', async () => {
    const created = await site.signedIn(gm, '/api/calendar', write('POST', EVENT));
    expect(created.status).toBe(201);
    const event = (await created.json()) as CalendarItem;
    expect(event).toMatchObject({ ...EVENT, createdAt: site.now, doneAt: null });

    await site.signedIn(gm, '/api/calendar', write('POST', { kind: 'reminder', title: 'Renew agent ID', onDate: '2027-01-14', atTime: null, note: '' }));
    await site.signedIn(gm, '/api/calendar', write('POST', { kind: 'event', title: 'Team meeting', onDate: '2027-01-14', atTime: '09:00' }));
    await site.signedIn(gm, '/api/calendar', write('POST', { kind: 'event', title: 'Earlier day', onDate: '2027-01-02' }));
    expect((await workspace(gm)).calendar.map((item) => item.title)).toEqual(['Earlier day', 'Renew agent ID', 'Team meeting', 'Vendor day with Robust']);

    const moved = (await (await site.signedIn(gm, `/api/calendar/${event.id}`, write('PATCH', { onDate: '2027-01-15', atTime: '' }))).json()) as CalendarItem;
    expect(moved).toMatchObject({ title: EVENT.title, onDate: '2027-01-15', atTime: null, note: EVENT.note });

    site.now += 30;
    const done = (await (await site.signedIn(gm, `/api/calendar/${event.id}`, write('PATCH', { done: true }))).json()) as CalendarItem;
    expect(done.doneAt).toBe(site.now);
    const renamed = (await (await site.signedIn(gm, `/api/calendar/${event.id}`, write('PATCH', { title: 'Vendor day' }))).json()) as CalendarItem;
    expect(renamed).toMatchObject({ title: 'Vendor day', doneAt: site.now });
    const reopened = (await (await site.signedIn(gm, `/api/calendar/${event.id}`, write('PATCH', { done: false }))).json()) as CalendarItem;
    expect(reopened.doneAt).toBeNull();

    expect((await site.signedIn(gm, `/api/calendar/${event.id}`, write('DELETE'))).status).toBe(204);
    expect((await workspace(gm)).calendar).toHaveLength(3);
  });

  it('belong to one account', async () => {
    const event = (await (await site.signedIn(gm, '/api/calendar', write('POST', EVENT))).json()) as CalendarItem;
    expect((await workspace(ceo)).calendar).toEqual([]);
    expect((await site.signedIn(ceo, `/api/calendar/${event.id}`, write('PATCH', { title: 'changed' }))).status).toBe(404);
    expect((await site.signedIn(ceo, `/api/calendar/${event.id}`, write('DELETE'))).status).toBe(404);
    expect((await workspace(gm)).calendar[0]).toMatchObject({ id: event.id, title: EVENT.title });
  });

  it.each([
    { ...EVENT, kind: 'party' },
    { ...EVENT, title: '' },
    { ...EVENT, onDate: '2027-02-30' },
    { ...EVENT, onDate: 'January 14, 2027' },
    { ...EVENT, atTime: '25:00' },
    { ...EVENT, atTime: 1330 },
    { ...EVENT, note: 'x'.repeat(LIMITS.calendarNote + 1) },
  ])('refuse %j', async (body) => {
    expect((await site.signedIn(gm, '/api/calendar', write('POST', body))).status).toBe(400);
    const event = (await (await site.signedIn(gm, '/api/calendar', write('POST', EVENT))).json()) as CalendarItem;
    const { kind, title, onDate, atTime, note } = body;
    expect((await site.signedIn(gm, `/api/calendar/${event.id}`, write('PATCH', { kind, title, onDate, atTime, note }))).status).toBe(400);
    expect((await workspace(gm)).calendar).toEqual([event]);
  });

  it('are removed with the account', async () => {
    await site.signedIn(gm, '/api/calendar', write('POST', EVENT));
    await site.signedIn(gm, '/api/journal', write('POST', { entryDate: '2027-01-14', text: 'Busy Friday' }));
    await database.db.prepare("DELETE FROM accounts WHERE username = 'gm'").run();
    const left = await database.db
      .prepare('SELECT (SELECT COUNT(*) FROM calendar_items) + (SELECT COUNT(*) FROM journal_entries) AS total')
      .first<{ total: number }>();
    expect(left!.total).toBe(0);
  });
});

describe('journal entries', () => {
  it('are added, listed newest first, edited and removed', async () => {
    const first = (await (await site.signedIn(gm, '/api/journal', write('POST', { entryDate: '2027-01-13', text: 'Slow morning, strong evening.' }))).json()) as JournalEntry;
    const second = (await (await site.signedIn(gm, '/api/journal', write('POST', { entryDate: '2027-01-14', text: 'Vendor day went well.' }))).json()) as JournalEntry;
    expect(first).toMatchObject({ entryDate: '2027-01-13', text: 'Slow morning, strong evening.', createdAt: site.now });
    expect((await workspace(gm)).journal.map((entry) => entry.id)).toEqual([second.id, first.id]);

    const edited = (await (await site.signedIn(gm, `/api/journal/${first.id}`, write('PATCH', { text: 'Slow morning.' }))).json()) as JournalEntry;
    expect(edited).toMatchObject({ id: first.id, entryDate: '2027-01-13', text: 'Slow morning.' });
    expect((await site.signedIn(gm, `/api/journal/${first.id}`, write('DELETE'))).status).toBe(204);
    expect((await workspace(gm)).journal.map((entry) => entry.id)).toEqual([second.id]);
  });

  it('belong to one account', async () => {
    const entry = (await (await site.signedIn(gm, '/api/journal', write('POST', { entryDate: '2027-01-13', text: 'Private note' }))).json()) as JournalEntry;
    expect((await workspace(ceo)).journal).toEqual([]);
    expect((await site.signedIn(ceo, `/api/journal/${entry.id}`, write('PATCH', { text: 'changed' }))).status).toBe(404);
    expect((await site.signedIn(ceo, `/api/journal/${entry.id}`, write('DELETE'))).status).toBe(404);
    expect((await workspace(gm)).journal[0]).toMatchObject({ text: 'Private note' });
  });

  it.each([
    { entryDate: '2027-01-13', text: '' },
    { entryDate: '2027-01-13', text: 'x'.repeat(LIMITS.journalText + 1) },
    { entryDate: '2027-02-31', text: 'A day that does not exist' },
    { text: 'No date' },
  ])('refuse %j', async (body) => {
    expect((await site.signedIn(gm, '/api/journal', write('POST', body))).status).toBe(400);
    expect((await workspace(gm)).journal).toEqual([]);
  });

  it('show the most recent entries only', async () => {
    const statements = Array.from({ length: LIMITS.journalEntriesShown + 5 }, (_, index) =>
      database.db
        .prepare("INSERT INTO journal_entries (account_id, entry_date, text, created_at) SELECT id, '2027-01-01', ?1, 1 FROM accounts WHERE username = 'gm'")
        .bind(`entry ${index}`),
    );
    await database.db.batch(statements);
    const journal = (await workspace(gm)).journal;
    expect(journal).toHaveLength(LIMITS.journalEntriesShown);
    expect(journal[0]!.text).toBe(`entry ${LIMITS.journalEntriesShown + 4}`);
  });
});
