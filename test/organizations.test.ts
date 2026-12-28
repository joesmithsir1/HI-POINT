import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { LIMITS, ORGANIZATION_KINDS, type AreaDispensary, type Company, type Organization, type OrganizationInput, type WorkList } from '../src/shared/api';
import { companyPin, dispensaryPin } from '../web/app/company-directory';
import { COLLABORATOR_KINDS, KIND_TITLES, contactText, emails, grouped, linked, listEntry, phoneHref, pinInput, search, tieCounts } from '../web/app/organizations';
import { matchRoute } from '../web/app/sections';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let gm: string;
let seeded: Organization[];

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const named = (organizations: Organization[], start: string): Organization => organizations.find((organization) => organization.name.startsWith(start))!;

function send(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> {
  return site.signedIn(gm, path, write(method, body));
}

async function organizations(): Promise<Organization[]> {
  return (await site.signedIn(gm, '/api/organizations')).json();
}

const INPUT: OrganizationInput = {
  kind: 'business',
  name: 'Test business',
  about: 'A test.',
  place: '1 Test St, St. Louis',
  phone: '314-555-0100',
  email: 'hello@example.org',
  link: 'https://example.org',
  source: 'Entered by hand',
  tie: 'tied',
  tieText: 'A test connection.',
  wayIn: 'Ask.',
};

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  seeded = await organizations();
});

afterAll(async () => {
  await database.close();
});

describe('business and community organizations', () => {
  it('require signing in to read or change', async () => {
    expect((await site.request('/api/organizations')).status).toBe(401);
    expect((await site.request('/api/organizations', write('POST', INPUT))).status).toBe(401);
    expect((await site.request('/api/organizations/1', write('DELETE'))).status).toBe(401);
  });

  it('lists the 59 entries loaded in eight sections, each with a source', () => {
    const count = (kind: string): number => seeded.filter((organization) => organization.kind === kind).length;
    expect([seeded.length, ...ORGANIZATION_KINDS.map(count)]).toEqual([59, 13, 8, 15, 2, 3, 3, 5, 10]);
    for (const organization of seeded) {
      expect(organization.source, organization.name).not.toBe('');
      expect(organization.about, organization.name).not.toBe('');
      expect(organization.link === '' || /^https:\/\/\S+$/.test(organization.link), organization.name).toBe(true);
      expect(organization.phone !== '' || organization.email !== '' || organization.link !== '' || /^\d/.test(organization.place), organization.name).toBe(true);
      expect([organization.updatedAt, organization.updatedBy], organization.name).toEqual([null, '']);
      expect(['2026-12-20', '2026-12-21', '2026-12-23', '2026-12-27'], organization.name).toContain(organization.asOf);
      for (const value of [organization.name, organization.about, organization.place, organization.phone, organization.email, organization.source, organization.tieText, organization.wayIn]) {
        expect(value.length, organization.name).toBeLessThanOrEqual(LIMITS.listText);
      }
    }
  });

  it('holds the contacts each one publishes', () => {
    const contact = (start: string): string[] => {
      const organization = named(seeded, start);
      return [organization.place, organization.phone, organization.email];
    };
    expect(contact('Dogtown United')).toEqual(['6608 Villa Avenue, St. Louis, MO 63139', '314-422-2997', 'dogtownunited@gmail.com']);
    expect(contact('Forest Park Forever')).toEqual(['5595 Grand Drive, St. Louis, MO 63112', '314-367-7275', 'info@forestparkforever.org']);
    expect(contact('MoCannTrade')).toEqual(['1015 Grupp Rd #31674, St. Louis, MO 63131', '', 'director@mocanntrade.org']);
    expect(contact('The Church on Delmar')).toEqual(['6166 Delmar Blvd, St. Louis, MO 63112', '314-274-9429', 'booking@thechurchondelmar.org']);
    expect(contact('Missouri Division of Cannabis Regulation')).toEqual(['PO Box 570, Jefferson City, MO 65102-0570', '866-219-0165', 'Cannabisinfo@health.mo.gov']);
    expect(contact('St. Louis Metropolitan Police')).toEqual(['3157 Sublette Ave, St. Louis, MO 63139', '314-444-0100. Non-emergency: 314-231-1212', '']);
    expect(contact('Alderman, Ward 4')).toEqual(['City Hall, Room 230, 1200 Market Street, St. Louis, MO 63103', '314-622-3287', 'Narayanb@stlouis-mo.gov']);
  });

  it('says so where support from cannabis businesses is not stated, and names the basis where it is', () => {
    for (const start of ['Forest Park Forever', 'St. Louis Area Foodbank', 'Operation Food Search', 'Stray Rescue', 'Hi-Pointe Theatre']) {
      expect(named(seeded, start).about, start).toContain('Whether it accepts support from cannabis businesses is not stated.');
    }
    for (const start of ['3 Daughters', 'Canna Convict', 'Last Prisoner', 'Veterans Community']) {
      expect(named(seeded, start).about, start).toContain('Named by the Missouri Cannabis Trade Association');
    }
    for (const organization of seeded.filter((candidate) => candidate.kind === 'business')) {
      expect(organization.source, organization.name).toMatch(/St\. Louis Magazine|website/);
    }
  });

  it('says how each ally is connected to cannabis, and how to start with all but the publications and the cannabis groups', () => {
    expect(tieCounts(seeded)).toEqual([
      { tie: 'worked', total: 31 },
      { tie: 'tied', total: 9 },
      { tie: 'unknown', total: 9 },
    ]);
    for (const organization of seeded.filter((candidate) => candidate.kind !== 'government')) {
      expect(organization.tie, organization.name).not.toBe('');
      if (['person', 'community', 'school', 'culture'].includes(organization.kind)) expect(organization.wayIn, organization.name).not.toBe('');
      if (organization.asOf === '2026-12-27' && organization.tie !== 'unknown') expect(organization.tieText, organization.name).not.toBe('');
    }
    const rivals = /\b(Brett Hull|Barret Jackman|Kelly Chase|Al Harrington)\b/;
    expect(seeded.some((organization) => rivals.test(`${organization.name} ${organization.about}`))).toBe(false);
  });

  it('shows the offices last, and keeps them out of the groups that could be collaborators', () => {
    expect(COLLABORATOR_KINDS).toEqual(['business', 'person', 'community', 'school', 'culture', 'cannabis', 'publication']);
    expect(grouped(seeded).map((group) => [group.title, group.organizations.length])).toEqual([
      ['Cannabis-friendly businesses', 13],
      ['People', 8],
      ['Charities and community groups', 15],
      ['Colleges', 2],
      ['Arts, science and parks', 3],
      ['Cannabis organizations', 3],
      ['Local publications', 5],
      ['Government offices and authorities', 10],
    ]);
    expect(grouped(seeded).at(-1)!.organizations.map((organization) => organization.name)).toEqual([
      'Emergencies',
      'St. Louis Metropolitan Police Department, South Patrol Division',
      'St. Louis Fire Department, headquarters',
      'Alderman, Ward 4',
      "City of St. Louis, Citizens' Service Bureau",
      'City of St. Louis Parks Department, event permits',
      'Missouri Division of Cannabis Regulation',
      'Alderman, Ward 14',
      'City of St. Louis Zoning Section',
      'City of St. Louis Office of Special Events',
    ]);
    expect(KIND_TITLES.government).toBe('Government offices and authorities');
    expect(grouped(seeded.filter((organization) => organization.kind === 'cannabis')).map((group) => group.kind)).toEqual(['cannabis']);
  });

  it('searches every word typed across the name, description, place and contacts', () => {
    expect(search(seeded, '').length).toBe(59);
    expect(search(seeded, 'delmar').map((organization) => organization.name)).toEqual(['The Church on Delmar', 'Euphoria Kitchen + Kocktails', 'Introspectrum Events']);
    expect(search(seeded, 'FOOD drives').map((organization) => organization.name)).toEqual(['St. Louis Area Foodbank', 'Operation Food Search']);
    expect(search(seeded, 'publications').length).toBe(5);
    expect(search(seeded, '314-533-3406').map((organization) => organization.name)).toEqual(['St. Louis Fire Department, headquarters']);
    expect(search(seeded, 'no such thing')).toEqual([]);
  });

  it('finds every email address and the first phone number to press', () => {
    expect(emails('Events and sponsorships: aimee@strayrescue.org. Partnerships: natalie@strayrescue.org')).toEqual(['aimee@strayrescue.org', 'natalie@strayrescue.org']);
    expect(emails('hello@mogreenway.com. Advertising: advertising@mogreenway.com.')).toEqual(['hello@mogreenway.com', 'advertising@mogreenway.com']);
    expect(emails('No address is published')).toEqual([]);
    expect(phoneHref('314-444-0100. Non-emergency: 314-231-1212')).toBe('tel:+13144440100');
    expect(phoneHref('314-772-8004, as printed in the July 2024 issue')).toBe('tel:+13147728004');
    expect(phoneHref('911')).toBe('tel:911');
    expect(phoneHref('311 or 314-622-4800')).toBe('tel:311');
    expect(phoneHref('')).toBeNull();
    for (const organization of seeded.filter((candidate) => candidate.phone !== '')) expect(phoneHref(organization.phone), organization.name).not.toBeNull();
    for (const organization of seeded.filter((candidate) => candidate.email !== '')) expect(emails(organization.email).length, organization.name).toBeGreaterThan(0);
  });

  it('turns each phone number and email address in a contact line into something to press, and leaves the words around them', () => {
    expect(linked('314-444-0100. Non-emergency: 314-231-1212')).toEqual([
      { text: '314-444-0100', href: 'tel:+13144440100' },
      { text: '. Non-emergency: ', href: null },
      { text: '314-231-1212', href: 'tel:+13142311212' },
    ]);
    expect(linked('Events and sponsorships: aimee@strayrescue.org. Partnerships: natalie@strayrescue.org')).toEqual([
      { text: 'Events and sponsorships: ', href: null },
      { text: 'aimee@strayrescue.org', href: 'mailto:aimee@strayrescue.org' },
      { text: '. Partnerships: ', href: null },
      { text: 'natalie@strayrescue.org', href: 'mailto:natalie@strayrescue.org' },
    ]);
    expect(linked('311 or 314-622-4800').map((part) => part.href)).toEqual(['tel:311', null, 'tel:+13146224800']);
    expect(linked('Not published')).toEqual([{ text: 'Not published', href: null }]);
    expect(linked('')).toEqual([]);
    for (const organization of seeded) {
      expect(linked(organization.phone).map((part) => part.text).join(''), organization.name).toBe(organization.phone);
      expect(linked(organization.email).map((part) => part.text).join(''), organization.name).toBe(organization.email);
    }
  });

  it('adds every group to a collaborators list in the workspace as it stands', async () => {
    const made: WorkList[] = await (await send('POST', '/api/lists', { kind: 'collaborators', title: 'Potential collaborators' })).json();
    const list = made.find((candidate) => candidate.kind === 'collaborators')!;
    for (const organization of seeded.filter((candidate) => candidate.kind !== 'government')) {
      expect((await send('POST', `/api/lists/${list.id}/items`, listEntry(organization))).status, organization.name).toBe(201);
    }
    const stray = listEntry(named(seeded, 'Stray Rescue'));
    expect(stray.contact).toBe('314-771-6121. Events and sponsorships: aimee@strayrescue.org. Partnerships: natalie@strayrescue.org');
    expect([stray.place, stray.link, stray.held]).toEqual(['2320 Pine Street, St. Louis, MO 63103', 'https://www.strayrescue.org/contact', '']);
    expect(contactText({ ...seeded[0]!, phone: '', email: '' })).toBe('');
  });

  it('pins an organization, a company and a dispensary under their own keys', async () => {
    const organization = pinInput(named(seeded, 'Dogtown United'));
    expect(organization.itemKey).toBe(`organization:${named(seeded, 'Dogtown United').id}`);
    expect(organization.detail).toContain('314-422-2997');
    const company = companyPin({ id: 7, company: 'Example LLC', tradesAs: ['Example'], ownershipGroup: 'Missouri owned', homeBase: 'St. Louis', brands: ['One', 'Two'], cultivation: '', cultivationLocation: '', basis: '' } as Company, 3);
    expect(company).toEqual({ itemKey: 'area-company:7', title: 'Example', detail: 'Missouri owned. Home base: St. Louis. Brands: One, Two. Dispensaries in the St. Louis area: 3', path: '/' });
    const dispensary = dispensaryPin({ id: 9, tradesAs: 'Example Clayton', ownershipGroup: 'Missouri owned', operator: 'Example LLC', address: '1 Main St', city: 'Clayton', county: '', phone: '314-555-0100' } as AreaDispensary);
    expect(companyPin({ id: 8, company: 'Example LLC', tradesAs: [], ownershipGroup: 'Missouri owned', homeBase: '', brands: [], cultivation: '', cultivationLocation: '', basis: '' } as Company, 0)).toEqual({
      itemKey: 'area-company:8',
      title: 'Example LLC',
      detail: 'Missouri owned',
      path: '/',
    });
    expect(dispensary.itemKey).toBe('area-dispensary:9');
    expect(dispensary.detail).toContain('Operator: Example LLC. 314-555-0100');
    for (const pin of [organization, company, dispensary]) expect((await send('POST', '/api/pins', pin)).status).toBe(201);
  });

  it('adds an entry, with the name of the person and the time', async () => {
    const response = await send('POST', '/api/organizations', INPUT);
    expect(response.status).toBe(201);
    const added = named(await response.json(), 'Test business');
    expect(added).toEqual({ ...INPUT, id: added.id, asOf: '', updatedAt: site.now, updatedBy: 'Name of gm' });
  });

  it.each<[string, Partial<Record<keyof OrganizationInput, unknown>>]>([
    ['no name', { name: ' ' }],
    ['a name that is too long', { name: 'x'.repeat(LIMITS.listText + 1) }],
    ['a description that is too long', { about: 'x'.repeat(LIMITS.listText + 1) }],
    ['a section that does not exist', { kind: 'friends' }],
    ['no section', { kind: undefined }],
    ['a connection that does not exist', { tie: 'maybe' }],
    ['no connection', { tie: undefined }],
    ['a way to start that is too long', { wayIn: 'x'.repeat(LIMITS.listText + 1) }],
    ['a link that is not secure', { link: 'http://example.org' }],
    ['a link with a space', { link: 'https://example.org/a b' }],
    ['a missing field', { phone: undefined }],
    ['a field that is not text', { email: 4 }],
  ])('refuses an entry with %s', async (_label, change) => {
    expect((await send('POST', '/api/organizations', { ...INPUT, ...change })).status).toBe(400);
    expect((await send('PATCH', '/api/organizations/1', { ...INPUT, ...change })).status).toBe(400);
  });

  it('edits an entry and keeps the wording it replaced', async () => {
    const before = named(await organizations(), 'Social Well STL');
    const response = await send('PATCH', `/api/organizations/${before.id}`, { ...INPUT, kind: 'community', name: 'Social Well', phone: '314-555-0199' });
    expect(response.status).toBe(200);
    const after = (await response.json() as Organization[]).find((organization) => organization.id === before.id)!;
    expect([after.kind, after.name, after.phone, after.updatedBy, after.asOf]).toEqual(['community', 'Social Well', '314-555-0199', 'Name of gm', '2026-12-20']);
    const change = await database.db
      .prepare("SELECT changed_by AS changedBy, before FROM organization_changes WHERE organization_id = ?1 AND action = 'edit'")
      .bind(before.id)
      .first<{ changedBy: string; before: string }>();
    expect(change!.changedBy).toBe('Name of gm');
    expect(JSON.parse(change!.before)).toMatchObject({ name: 'Social Well STL', kind: 'business', about: before.about });
  });

  it('removes an entry from the list and keeps the row and what it said', async () => {
    const target = named(await organizations(), 'Test business');
    const response = await send('DELETE', `/api/organizations/${target.id}`);
    expect(response.status).toBe(200);
    expect(((await response.json()) as Organization[]).some((organization) => organization.id === target.id)).toBe(false);
    const row = await database.db.prepare('SELECT name, removed_at AS removedAt FROM organizations WHERE id = ?1').bind(target.id).first<{ name: string; removedAt: number }>();
    expect(row).toEqual({ name: 'Test business', removedAt: site.now });
    const change = await database.db.prepare("SELECT before FROM organization_changes WHERE organization_id = ?1 AND action = 'remove'").bind(target.id).first<{ before: string }>();
    expect(JSON.parse(change!.before).name).toBe('Test business');
    expect((await send('PATCH', `/api/organizations/${target.id}`, INPUT)).status).toBe(404);
    expect((await send('DELETE', `/api/organizations/${target.id}`)).status).toBe(404);
  });

  it('answers a path or a method it does not handle', async () => {
    expect((await send('DELETE', '/api/organizations')).status).toBe(405);
    expect((await send('POST', '/api/organizations/1', INPUT)).status).toBe(405);
    expect((await site.signedIn(gm, '/api/organizations/0')).status).toBe(404);
    expect((await site.signedIn(gm, '/api/organizations/1/extra')).status).toBe(404);
  });

  it('stops at the limit on the number of entries', async () => {
    const live = (await organizations()).length;
    const rows = Array.from({ length: LIMITS.organizations - live }, (_unused, index) =>
      database.db.prepare("INSERT INTO organizations (position, kind, name, about, place, phone, email, link, source, as_of) VALUES (?1, 'business', ?2, '', '', '', '', '', '', '')").bind(1000 + index, `Filler ${index}`),
    );
    await database.db.batch(rows);
    expect((await send('POST', '/api/organizations', INPUT)).status).toBe(409);
  });
});

describe('the organizations and offices reference pages', () => {
  const view = read('web/app/parts/Organizations.tsx');
  const panel = read('web/app/parts/SidePanel.tsx');
  const store = read('web/app/lists-store.ts');
  const directory = read('web/app/parts/CompanyDirectory.tsx');

  it('are one page, and the old address of the offices opens it', () => {
    expect(read('web/app/pages/ReferencePages.tsx')).toContain('<Organizations />');
    expect(read('web/app/pages/SectionPage.tsx')).toContain("{section.id === 'organizations' && <OrganizationsPage />}");
    expect(matchRoute('/government-offices')).toMatchObject({ kind: 'section', section: { id: 'organizations' } });
    expect(panel).not.toContain('Organizations');
  });

  it('adds to the list named Potential collaborators, making it when there is none, and never offers that for a government office', () => {
    expect(store).toContain("export const POTENTIAL_COLLABORATORS = 'Potential collaborators';");
    expect(store).toContain("addToList('collaborators', POTENTIAL_COLLABORATORS, entry)");
    expect(store).toContain("addToList('events', EVENTS_OF_INTEREST, entry)");
    expect(store).toMatch(/changeLists\('POST', '', \{ kind, title \}\)/);
    expect(view).toMatch(/\{organization\.kind !== 'government' && \(\s*<button[^>]*?onClick=\{\(\) => void toList\(\)\}/s);
    expect(view).toContain('addToPotentialCollaborators(listEntry(organization))');
  });

  it('shows the phone and the email as lines whose numbers and addresses can be pressed', () => {
    expect(view).toContain('<Linked text={organization.phone} />');
    expect(view).toContain('<Linked text={organization.email} />');
    expect(view).toContain('href={part.href}');
  });

  it('does not add the same name to a list twice, and says which happened', () => {
    expect(store).toContain("if (list.items.some((item) => item.name === entry.name)) return { title: list.title, added: false };");
    expect(store).toContain('`Already on the list "${result.title}" in your workspace.`');
    expect(store).toContain('`Added to the list "${result.title}" in your workspace.`');
    expect(view).toContain('setStatus(listAddText(result));');
    expect(read('web/app/parts/AreaEvents.tsx')).toContain('setStatus(listAddText(result));');
  });

  it('has a pin on every company, dispensary, organization and event in the panel', () => {
    expect(directory).toContain('<PinButton item={companyPin(company, stores.length)} />');
    expect(directory).toContain('<PinButton item={dispensaryPin(dispensary)} />');
    expect(view).toContain('<PinButton item={pinInput(organization)} />');
    expect(read('web/app/parts/AreaEvents.tsx')).toContain('<PinButton item={pinInput(event)} />');
    expect(read('web/app/styles/index.css')).toContain("@import './organizations.css';");
  });
});
