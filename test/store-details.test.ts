import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { AreaDispensary, CompanyDirectory, Organization } from '../src/shared/api';
import { spanOf } from '../src/shared/store-hours';
import { barOn, detailsInput, groupedDetails, matches, nearby, openState, percentOfAxis, serviceCounts, servicesLine, weekRows } from '../web/app/store-services';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const LATE_WEEK = ['8:00 AM to 10:00 PM', '8:00 AM to 10:00 PM', '8:00 AM to 10:00 PM', '8:00 AM to 10:00 PM', '8:00 AM to 2:00 AM', '8:00 AM to 2:00 AM', 'Closed'];
const ANSWERS = { driveThrough: 'yes', delivery: 'no', deliveryArea: '', onlinePickup: 'not stated' } as const;

function store(id: number, hours: string[] | null, change: Partial<AreaDispensary> = {}): AreaDispensary {
  return {
    id,
    license: `DIS${id}`,
    nameOnStateRecord: '',
    tradesAs: `Store ${id}`,
    ownershipGroup: '',
    operator: '',
    growsOwnFlower: '',
    address: '',
    city: '',
    county: '',
    phone: '',
    milesFromHiPointe: null,
    details: { hours, hoursConfirmed: true, ...ANSWERS, asOf: '2026-12-21', updatedAt: null, updatedBy: '' },
    ...change,
  };
}

describe('store hours and services', () => {
  it('counts a store open past midnight as open early the next morning', () => {
    const late = store(1, LATE_WEEK);
    expect(openState(late, 'Saturday', 60)).toBe('Open now');
    expect(openState(late, 'Sunday', 60)).toBe('Open now');
    expect(openState(late, 'Sunday', 3 * 60)).toBe('Closed now');
    expect(openState(late, 'Monday', 60)).toBe('Closed now');
    expect(openState(store(2, null), 'Monday', 600)).toBe('');
    expect(barOn(LATE_WEEK, 'Saturday')).toEqual({ from: 480, to: 1560 });
    expect(barOn(LATE_WEEK, 'Sunday')).toBe('closed');
    expect(barOn(Array(7).fill('Open 24 hours'), 'Monday')).toEqual({ from: 360, to: 1620 });
    expect(barOn(Array(7).fill('3:00 AM to 5:00 AM'), 'Monday')).toBe('closed');
    expect(barOn(LATE_WEEK, 'Funday')).toBeNull();
    expect(percentOfAxis(360)).toBe(0);
    expect(percentOfAxis(1620)).toBe(100);
    expect(percentOfAxis(60)).toBe(0);
    expect(percentOfAxis(990)).toBe(50);
  });

  it('counts each service only where the store says yes, and late or early hours from the hours', () => {
    const stores = [store(1, LATE_WEEK), store(2, Array(7).fill('9:00 AM to 9:00 PM'), { details: { ...store(2, null).details!, hours: Array(7).fill('7:00 AM to 9:00 PM'), delivery: 'yes', driveThrough: 'not stated', onlinePickup: 'yes' } }), store(3, null, { details: null })];
    expect(serviceCounts(stores, 'Monday', 7 * 60 + 30).map((tile) => [tile.filter, tile.count])).toEqual([
      ['open', 1],
      ['drive', 1],
      ['delivery', 1],
      ['pickup', 1],
      ['late', 1],
      ['early', 1],
    ]);
    expect(matches(stores[2]!, 'open', 'Monday', 600)).toBe(false);
    expect(matches(store(4, Array(7).fill('8:00 AM to 10:00 PM')), 'late', 'Monday', 600)).toBe(false);
    expect(matches(store(5, Array(7).fill('8:00 AM to 10:01 PM')), 'late', 'Monday', 600)).toBe(true);
    expect(matches(store(6, Array(7).fill('8:00 AM to 10:00 PM')), 'early', 'Monday', 600)).toBe(false);
    expect(servicesLine(stores[0]!)).toBe('Drive-through');
    expect(servicesLine(stores[1]!)).toBe('Delivery, Online order for pickup');
  });

  it('writes the week as one line when every day is the same', () => {
    expect(weekRows(Array(7).fill('8:00 AM to 8:00 PM'))).toEqual([['Every day', '8:00 AM to 8:00 PM']]);
    expect(weekRows(LATE_WEEK)).toHaveLength(7);
    expect(weekRows(LATE_WEEK)[6]).toEqual(['Sunday', 'Closed']);
  });

  it('puts Hi-Pointe first, then the stores within 2.5 miles nearest first', () => {
    const list = [store(5, null, { milesFromHiPointe: 2.6 }), store(4, null, { milesFromHiPointe: 1.2 }), store(6, null, { license: 'DIS000210' }), store(7, null, { milesFromHiPointe: 0.9 }), store(8, null)];
    expect(nearby(list).map((entry) => entry.id)).toEqual([6, 7, 4]);
  });

  it('checks each day before saving and names the day that is wrong', () => {
    expect(detailsInput(true, [...LATE_WEEK.slice(0, 6), '9 to 5'], ANSWERS)).toEqual({ problem: 'Sunday: write the hours like 8:00 AM to 10:00 PM, or Closed, or Open 24 hours.' });
    expect(detailsInput(true, LATE_WEEK.slice(0, 6), ANSWERS)).toEqual({ problem: 'Give hours for all seven days.' });
    expect(detailsInput(false, [], ANSWERS)).toEqual({ input: { ...ANSWERS, hours: null } });
    expect(detailsInput(true, LATE_WEEK.map((day) => ` ${day} `), { ...ANSWERS, delivery: 'yes', deliveryArea: ' 63117 ' })).toEqual({
      input: { ...ANSWERS, delivery: 'yes', deliveryArea: '63117', hours: LATE_WEEK },
    });
    expect(detailsInput(true, LATE_WEEK, { ...ANSWERS, deliveryArea: 'kept only with delivery' })).toEqual({ input: { ...ANSWERS, hours: LATE_WEEK } });
  });

  it('groups a company’s owners, partnerships and events in that order', () => {
    const detail = (id: number, companyId: number, kind: 'leader' | 'partnership' | 'event') => ({ id, companyId, kind, what: `w${id}`, detail: '', asOf: '2026-12-21' });
    const grouped = groupedDetails([detail(1, 3, 'event'), detail(2, 3, 'leader'), detail(3, 4, 'partnership'), detail(4, 3, 'event'), detail(5, 3, 'partnership')], 3);
    expect(grouped.map(([kind, items]) => [kind, items.map((item) => item.id)])).toEqual([
      ['leader', [2]],
      ['partnership', [5]],
      ['event', [1, 4]],
    ]);
    expect(groupedDetails([], 3)).toEqual([]);
  });
});

describe('hours, services and company details on the site', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let token: string;
  let directory: CompanyDirectory;

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
    await addAccount(database.db, 'gm', 'correct-horse-battery');
    token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    directory = (await (await site.signedIn(token, '/api/companies')).json()) as CompanyDirectory;
  });

  afterAll(async () => {
    await database.close();
  });

  it('serves hours and services for every dispensary, with hours that all read', () => {
    expect(directory.dispensaries.every((dispensary) => dispensary.details !== null)).toBe(true);
    const known = directory.dispensaries.filter((dispensary) => dispensary.details!.hours !== null);
    expect(known).toHaveLength(76);
    for (const dispensary of known) for (const day of dispensary.details!.hours!) expect(spanOf(day), `${dispensary.tradesAs}: ${day}`).not.toBeNull();
    expect(directory.dispensaries.filter((dispensary) => dispensary.details!.hours !== null && !dispensary.details!.hoursConfirmed)).toHaveLength(11);
    expect(directory.dispensaries.every((dispensary) => ['2026-12-21', '2026-12-23'].includes(dispensary.details!.asOf))).toBe(true);
  });

  it('gives Hi-Pointe its own hours and ordering, and every other placed store its straight-line distance', () => {
    const home = directory.dispensaries.find((dispensary) => dispensary.license === 'DIS000210')!;
    expect(home.milesFromHiPointe).toBeNull();
    expect(home.details).toMatchObject({ hoursConfirmed: true, delivery: 'no', onlinePickup: 'yes', hours: ['8:00 AM to 8:00 PM', '8:00 AM to 8:00 PM', '8:00 AM to 8:00 PM', '8:00 AM to 10:00 PM', '8:00 AM to 10:00 PM', '8:00 AM to 10:00 PM', '8:00 AM to 8:00 PM'] });
    expect(nearby(directory.dispensaries).map((dispensary) => [dispensary.tradesAs, dispensary.milesFromHiPointe])).toEqual([
      ['Hi-Pointe Cannabis', null],
      ['Root 66', 0.97],
      ['CODES', 0.99],
      ['SWADE', 1.6],
      ['Kind Goods', 1.77],
      ['Good Day Farm', 1.91],
      ['Key Cannabis', 2.2],
      ['Good Day Farm', 2.36],
    ]);
    expect(directory.dispensaries.filter((dispensary) => dispensary.milesFromHiPointe === null)).toHaveLength(12);
  });

  it('serves company owners, partnerships and events, with no source named anywhere', () => {
    const count = (kind: string): number => directory.details.filter((detail) => detail.kind === kind).length;
    expect([count('leader'), count('partnership'), count('event')]).toEqual([35, 61, 41]);
    expect(directory.details.every((detail) => directory.companies.some((company) => company.id === detail.companyId))).toBe(true);
    const served = JSON.stringify([directory.details, directory.dispensaries.map((dispensary) => dispensary.details)]);
    expect(served).not.toMatch(/leafly|weedmaps|greenway|independent|kmox|riverfront|record_?source|recordSource|https?:|input file|article|calendar page|page published/i);
    for (const file of ['web/app/parts/StoreHours.tsx', 'web/app/store-services.ts']) expect(read(file)).not.toMatch(/leafly|weedmaps|greenway|menuiq/i);
  });

  it('saves an edit with the editor’s name, marks the hours as checked and keeps what it replaced', async () => {
    const target = directory.dispensaries.find((dispensary) => dispensary.license === 'DIS000210')!;
    site.now = 1_800_000_000;
    const response = await site.signedIn(token, `/api/companies/dispensaries/${target.id}`, write('PATCH', { hours: LATE_WEEK, ...ANSWERS, deliveryArea: 'ignored' }));
    expect(response.status).toBe(200);
    const after = ((await response.json()) as CompanyDirectory).dispensaries.find((dispensary) => dispensary.id === target.id)!;
    expect(after.details).toEqual({ hours: LATE_WEEK, hoursConfirmed: true, ...ANSWERS, asOf: '2027-01-15', updatedAt: 1_800_000_000, updatedBy: 'Name of gm' });
    const kept = await database.db.prepare('SELECT changed_by AS changedBy, before FROM dispensary_detail_changes WHERE dispensary_id = ?1').bind(target.id).all<{ changedBy: string; before: string }>();
    expect(kept.results).toHaveLength(1);
    expect(kept.results[0]!.changedBy).toBe('Name of gm');
    expect(JSON.parse(kept.results[0]!.before)).toMatchObject({ online_pickup: 'yes', hours: JSON.stringify(target.details!.hours) });

    const cleared = await site.signedIn(token, `/api/companies/dispensaries/${target.id}`, write('PATCH', { hours: null, ...ANSWERS }));
    expect(((await cleared.json()) as CompanyDirectory).dispensaries.find((dispensary) => dispensary.id === target.id)!.details!.hours).toBeNull();
  });

  it('refuses hours it cannot read, unknown answers and stores that do not exist', async () => {
    const send = (path: string, body: unknown) => site.signedIn(token, path, write('PATCH', body));
    expect((await send('/api/companies/dispensaries/1', { hours: [...LATE_WEEK.slice(0, 6), '9 to 5'], ...ANSWERS })).status).toBe(400);
    expect((await send('/api/companies/dispensaries/1', { hours: LATE_WEEK.slice(0, 6), ...ANSWERS })).status).toBe(400);
    expect((await send('/api/companies/dispensaries/1', { hours: LATE_WEEK, ...ANSWERS, delivery: 'maybe' })).status).toBe(400);
    expect((await send('/api/companies/dispensaries/1', { hours: LATE_WEEK, ...ANSWERS, deliveryArea: 'x'.repeat(301) })).status).toBe(400);
    expect((await send('/api/companies/dispensaries/99999', { hours: LATE_WEEK, ...ANSWERS })).status).toBe(404);
    expect((await send('/api/companies/stores/1', { hours: LATE_WEEK, ...ANSWERS })).status).toBe(404);
    expect((await site.signedIn(token, '/api/companies/dispensaries/1', write('DELETE'))).status).toBe(405);
    expect((await site.request('/api/companies/dispensaries/1', write('PATCH', { hours: null, ...ANSWERS }))).status).toBe(401);
    expect((await site.signedIn(token, '/api/companies/dispensaries/1', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.test' }, body: JSON.stringify({ hours: null, ...ANSWERS }) })).status).toBe(403);
  });

  it('lists St. Louis Public Radio among the organizations, with its source', async () => {
    const organizations = (await (await site.signedIn(token, '/api/organizations')).json()) as Organization[];
    expect(organizations.find((organization) => organization.name === 'St. Louis Public Radio')).toMatchObject({ kind: 'publication', email: 'news@stlpr.org', link: 'https://stlpr.org/contact', phone: '314-516-5968' });
  });
});

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
