import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { LIMITS, type AccountName, type Contact, type ContactInput, type IdeaDeck, type Organization, type Project, type WorkspaceCopy } from '../src/shared/api';
import {
  ALPHABET,
  alreadySaved,
  BLANK_CONTACT,
  contactsOfIdea,
  fromOrganization,
  headline,
  inputOf,
  kindChoices,
  kindsInUse,
  letterOf,
  lettersUsed,
  partnerInput,
  phoneHref,
  pinInput,
  reachText,
  search,
  STARTER_KINDS,
  validate,
  withKind,
  withoutKind,
} from '../web/app/contacts';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let gm: string;
let owner: string;
let accounts: AccountName[];
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const idOf = (name: string): number => accounts.find((account) => account.name === name)!.id;

function send(token: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> {
  return site.signedIn(token, path, write(method, body));
}

async function contacts(token: string): Promise<Contact[]> {
  return (await site.signedIn(token, '/api/contacts')).json();
}

async function changed(token: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body: unknown, status: number): Promise<Contact[]> {
  const response = await send(token, method, `/api/contacts${path}`, body);
  expect([method, path, response.status]).toEqual([method, path, status]);
  return response.json();
}

async function refused(token: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body: unknown): Promise<number> {
  return (await send(token, method, `/api/contacts${path}`, body)).status;
}

const FULL: ContactInput = {
  name: 'Person One',
  role: 'Muralist',
  organization: 'Studio One',
  phone: '314-555-0101',
  email: 'one@example.test',
  website: 'https://example.test/one',
  address: '1 Test Street',
  other: 'Message on the studio page',
  note: 'Met at the fall fair.',
  kinds: ['Artist', 'Vendor'],
};

const person = (overrides: Partial<Contact>): Contact => ({ ...BLANK_CONTACT, id: 1, copiedFrom: '', createdAt: 0, updatedAt: 0, ideas: [], ...overrides });

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  for (const name of ['gm', 'owner']) await addAccount(database.db, name, 'correct-horse-battery');
  gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  owner = sessionToken(await site.signIn('owner', 'correct-horse-battery'));
  accounts = await (await site.signedIn(gm, '/api/accounts')).json();
});

afterAll(async () => {
  await database.close();
});

describe('a person’s contacts', () => {
  it('start empty and keep everything entered, trimmed, in name order', async () => {
    expect(await contacts(gm)).toEqual([]);
    site.now = 1_800_000_000;
    await changed(gm, 'POST', '', { ...FULL, name: '  Person One  ', kinds: ['Artist', 'artist', ' Vendor '] }, 201);
    const all = await changed(gm, 'POST', '', { name: 'Able Person' }, 201);
    expect(all.map((contact) => contact.name)).toEqual(['Able Person', 'Person One']);
    expect(all[1]).toMatchObject({ ...FULL, copiedFrom: '', createdAt: 1_800_000_000, updatedAt: 1_800_000_000, ideas: [] });
    expect(all[0]).toMatchObject({ ...BLANK_CONTACT, name: 'Able Person' });
  });

  it('are private to the person who saved them', async () => {
    expect(await contacts(owner)).toEqual([]);
    const id = (await contacts(gm))[1]!.id;
    expect(await refused(owner, 'PATCH', `/${id}`, { name: 'Taken' })).toBe(404);
    expect(await refused(owner, 'DELETE', `/${id}`, undefined)).toBe(404);
    expect(await refused(owner, 'POST', `/${id}/send`, { accountId: idOf('Name of gm') })).toBe(404);
    expect((await contacts(gm))[1]!.name).toBe('Person One');
    expect((await site.signedIn(gm, `/api/contacts/${id}`)).status).toBe(404);
  });

  it('refuse a contact with no name, a broken email or website, or kinds that are not a short list of short names', async () => {
    const cases: unknown[] = [
      {},
      { name: '   ' },
      { name: 'x'.repeat(LIMITS.contactField + 1) },
      { name: 'A', email: 'not-an-address' },
      { name: 'A', website: 'http://example.test' },
      { name: 'A', website: 'example.test' },
      { name: 'A', phone: 5 },
      { name: 'A', note: 'x'.repeat(LIMITS.contactNote + 1) },
      { name: 'A', kinds: 'Artist' },
      { name: 'A', kinds: ['x'.repeat(LIMITS.contactKind + 1)] },
      { name: 'A', kinds: ['Two\nlines'] },
      { name: 'A', kinds: [''] },
      { name: 'A', kinds: Array.from({ length: LIMITS.kindsPerContact + 1 }, (_, index) => `Kind ${index}`) },
    ];
    for (const body of cases) expect(await refused(gm, 'POST', '', body), JSON.stringify(body).slice(0, 60)).toBe(400);
    expect(await contacts(gm)).toHaveLength(2);
    expect((await site.signedIn(gm, '/api/contacts', { method: 'PUT', headers: { Origin: 'https://hi-pointe.example' } })).status).not.toBe(200);
  });

  it('change only what is sent and record when', async () => {
    const id = (await contacts(gm))[1]!.id;
    site.now = 1_800_000_500;
    const all = await changed(gm, 'PATCH', `/${id}`, { role: 'Painter', kinds: ['Artist'] }, 200);
    expect(all[1]).toMatchObject({ ...FULL, role: 'Painter', kinds: ['Artist'], createdAt: 1_800_000_000, updatedAt: 1_800_000_500 });
    expect(await refused(gm, 'PATCH', `/${id}`, { email: 'broken' })).toBe(400);
    expect(await refused(gm, 'PATCH', `/${id}`, { name: '' })).toBe(400);
    expect((await changed(gm, 'PATCH', `/${id}`, { email: '', kinds: [] }, 200))[1]).toMatchObject({ email: '', kinds: [], role: 'Painter' });
    await changed(gm, 'PATCH', `/${id}`, { email: FULL.email, role: FULL.role, kinds: FULL.kinds }, 200);
  });

  it('link to idea cards and unlink from them', async () => {
    const deck: IdeaDeck = await (await site.signedIn(gm, '/api/idea-cards')).json();
    const [first, second] = [...deck.cards].sort((a, b) => a.title.localeCompare(b.title));
    const id = (await contacts(gm))[1]!.id;
    await changed(gm, 'POST', `/${id}/ideas`, { ideaId: second!.id }, 201);
    await changed(gm, 'POST', `/${id}/ideas`, { ideaId: second!.id }, 201);
    const linked = await changed(gm, 'POST', `/${id}/ideas`, { ideaId: first!.id }, 201);
    expect(linked[1]!.ideas).toEqual([
      { id: first!.id, title: first!.title },
      { id: second!.id, title: second!.title },
    ]);
    expect(linked[0]!.ideas).toEqual([]);
    expect(contactsOfIdea(linked, first!.id).map((contact) => contact.name)).toEqual(['Person One']);
    expect(contactsOfIdea(linked, 999_999)).toEqual([]);
    expect(await refused(gm, 'POST', `/${id}/ideas`, { ideaId: 999_999 })).toBe(404);
    expect(await refused(gm, 'POST', `/${id}/ideas`, { ideaId: '3' })).toBe(400);
    expect(await refused(gm, 'POST', `/${id}/ideas`, {})).toBe(400);
    expect(await refused(owner, 'POST', `/${id}/ideas`, { ideaId: first!.id })).toBe(404);
    expect((await changed(gm, 'DELETE', `/${id}/ideas/${second!.id}`, undefined, 200))[1]!.ideas).toEqual([{ id: first!.id, title: first!.title }]);
    expect(await refused(gm, 'DELETE', `/${id}/ideas/${second!.id}`, undefined)).toBe(404);
  });

  it('go onto a project as a partner', async () => {
    const contact = (await contacts(gm))[1]!;
    expect(partnerInput(contact)).toEqual({ name: 'Person One', organization: 'Studio One', role: 'Muralist', contact: '314-555-0101 · one@example.test · https://example.test/one · Message on the studio page' });
    const made = await send(gm, 'POST', '/api/projects', { kind: 'project', title: 'Wall', goal: '', eventDate: '' });
    expect(made.ok).toBe(true);
    const project = (await made.json()) as Project;
    const added = await send(gm, 'POST', `/api/projects/${project.id}/partners`, partnerInput(contact));
    expect(added.ok).toBe(true);
    const after: Project = await (await site.signedIn(gm, `/api/projects/${project.id}`)).json();
    expect(after.partners.map(({ id: _, ...partner }) => partner)).toEqual([partnerInput(contact)]);
  });

  it('send one contact as a copy, marked with who sent it, without its idea links', async () => {
    const contact = (await contacts(gm))[1]!;
    site.now = 1_800_001_000;
    const sent = await send(gm, 'POST', `/api/contacts/${contact.id}/send`, { accountId: idOf('Name of owner') });
    expect([sent.status, await sent.json()]).toEqual([201, { to: 'Name of owner' }]);
    const received = await contacts(owner);
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ ...FULL, copiedFrom: 'Name of gm', createdAt: 1_800_001_000, ideas: [] });
    expect(received[0]!.id).not.toBe(contact.id);
    expect(await refused(gm, 'POST', `/${contact.id}/send`, { accountId: idOf('Name of gm') })).toBe(400);
    expect(await refused(gm, 'POST', `/${contact.id}/send`, { accountId: 999_999 })).toBe(400);
    expect(await refused(gm, 'POST', `/${contact.id}/send/1`, { accountId: idOf('Name of owner') })).toBe(404);
    expect(await contacts(gm)).toHaveLength(2);
  });

  it('go with a copy of the whole workspace only when ticked', async () => {
    const plain = (await (await send(gm, 'POST', '/api/workspace/send', { accountId: idOf('Name of owner') })).json()) as WorkspaceCopy;
    expect(plain.contacts).toBe(0);
    expect(await contacts(owner)).toHaveLength(1);
    const ticked = (await (await send(gm, 'POST', '/api/workspace/send', { accountId: idOf('Name of owner'), include: ['contacts'] })).json()) as WorkspaceCopy;
    expect(ticked.contacts).toBe(2);
    expect((await contacts(owner)).map((contact) => [contact.name, contact.copiedFrom])).toEqual([
      ['Able Person', 'Name of gm'],
      ['Person One', 'Name of gm'],
      ['Person One', 'Name of gm'],
    ]);
  });

  it('are removed one at a time, taking the idea links with them', async () => {
    const [able, one] = await contacts(gm);
    expect((await changed(gm, 'DELETE', `/${one!.id}`, undefined, 200)).map((contact) => contact.name)).toEqual(['Able Person']);
    const left = await database.db.prepare('SELECT COUNT(*) AS total FROM contact_ideas WHERE contact_id = ?1').bind(one!.id).first<{ total: number }>();
    expect(left!.total).toBe(0);
    expect(await refused(gm, 'DELETE', `/${one!.id}`, undefined)).toBe(404);
    expect(able!.name).toBe('Able Person');
  });

  it('stop at the limit for one account, for a new contact and for a copy', async () => {
    const have = (await contacts(owner)).length;
    const rows = Array.from({ length: LIMITS.contactsPerAccount - have }, (_, index) => `(${idOf('Name of owner')}, 'Filler ${index}', 1, 1)`);
    for (let start = 0; start < rows.length; start += 100) await database.db.prepare(`INSERT INTO contacts (owner_id, name, created_at, updated_at) VALUES ${rows.slice(start, start + 100).join(', ')}`).run();
    expect(await refused(owner, 'POST', '', { name: 'One too many' })).toBe(409);
    const able = (await contacts(gm))[0]!;
    expect(await refused(gm, 'POST', `/${able.id}/send`, { accountId: idOf('Name of owner') })).toBe(409);
    const copy = (await (await send(gm, 'POST', '/api/workspace/send', { accountId: idOf('Name of owner'), include: ['contacts'] })).json()) as WorkspaceCopy;
    expect(copy.contacts).toBe(0);
    expect(await contacts(owner)).toHaveLength(LIMITS.contactsPerAccount);
  });
});

describe('finding and filing contacts', () => {
  const list = [
    person({ id: 1, name: 'Zed Last', role: 'Chef', organization: 'Kitchen', kinds: ['Vendor', 'Chef'], note: 'Tamales' }),
    person({ id: 2, name: 'amy first', kinds: ['Artist'], email: 'amy@example.test' }),
    person({ id: 3, name: '4 Hands Group', kinds: ['vendor'] }),
    person({ id: 4, name: 'Ámbar', kinds: [] }),
  ];

  it('files a name under its first letter, or under the sign for anything else', () => {
    expect(list.map(letterOf)).toEqual(['Z', 'A', '#', '#']);
    expect(lettersUsed(list)).toEqual(['A', 'Z', '#']);
    expect(ALPHABET).toHaveLength(27);
    expect(ALPHABET.at(-1)).toBe('#');
  });

  it('counts the kinds in use without regard to capitals, most used first', () => {
    expect(kindsInUse(list)).toEqual([
      { kind: 'Vendor', total: 2 },
      { kind: 'Artist', total: 1 },
      { kind: 'Chef', total: 1 },
    ]);
  });

  it('offers the kinds in use and the starter kinds, less the ones already chosen', () => {
    const choices = kindChoices(list, ['artist']);
    expect(choices).toContain('Chef');
    expect(choices).toContain('Government official');
    expect(choices).not.toContain('Artist');
    expect(choices.filter((kind) => kind.toLowerCase() === 'vendor')).toEqual(['Vendor']);
    expect(choices).toEqual([...choices].sort((a, b) => a.localeCompare(b)));
    expect(STARTER_KINDS).toContain('Brand representative');
  });

  it('adds a typed kind once and removes one whatever its capitals', () => {
    expect(withKind(['Artist'], '  Glass   blower ')).toEqual(['Artist', 'Glass blower']);
    expect(withKind(['Artist'], 'ARTIST')).toEqual(['Artist']);
    expect(withKind(['Artist'], '   ')).toEqual(['Artist']);
    expect(withoutKind(['Artist', 'Vendor'], 'vendor')).toEqual(['Artist']);
  });

  it('searches every field by every word, within a kind and a letter', () => {
    const names = (filter: Partial<{ query: string; kind: string; letter: string }>): string[] => search(list, { query: '', kind: '', letter: '', ...filter }).map((contact) => contact.name);
    expect(names({})).toHaveLength(4);
    expect(names({ query: 'kitchen chef' })).toEqual(['Zed Last']);
    expect(names({ query: 'TAMALES' })).toEqual(['Zed Last']);
    expect(names({ query: 'amy@example' })).toEqual(['amy first']);
    expect(names({ query: 'kitchen artist' })).toEqual([]);
    expect(names({ kind: 'Vendor' })).toEqual(['Zed Last', '4 Hands Group']);
    expect(names({ kind: 'Vendor', letter: '#' })).toEqual(['4 Hands Group']);
    expect(names({ letter: 'A' })).toEqual(['amy first']);
    expect(names({ query: 'artist' })).toEqual(['amy first']);
  });

  it('writes what a card shows', () => {
    expect(headline(person({ role: 'Chef', organization: 'Kitchen' }))).toBe('Chef, Kitchen');
    expect(headline(person({ organization: 'Kitchen' }))).toBe('Kitchen');
    expect(headline(person({}))).toBe('');
    expect(reachText(person({ phone: '1', email: '', website: 'https://w.test', other: 'x' }))).toBe('1 · https://w.test · x');
    expect(phoneHref('(314) 555-0101')).toBe('tel:3145550101');
    expect(phoneHref('+1 314 555 0101 ext. 2')).toBe('tel:+131455501012');
    expect(phoneHref('ask')).toBe('');
    expect(pinInput(person({ id: 7, name: 'Zed', role: 'Chef', phone: '1', kinds: ['Vendor'] }), '/workspace')).toEqual({ itemKey: 'contact:7', title: 'Zed, Chef', detail: '1. Vendor', path: '/workspace' });
    expect(inputOf(person({ id: 9, name: 'Zed', kinds: ['Vendor'] }))).toEqual({ ...BLANK_CONTACT, name: 'Zed', kinds: ['Vendor'] });
  });

  it('checks a contact before it is sent', () => {
    expect(validate({ ...BLANK_CONTACT, name: ' ' })).toBe('Enter the name.');
    expect(validate({ ...BLANK_CONTACT, name: 'A', email: 'a@b' })).toBe('The email address is not complete.');
    expect(validate({ ...BLANK_CONTACT, name: 'A', website: 'www.a.test' })).toBe('The website must start with https://');
    expect(validate({ ...BLANK_CONTACT, name: 'A', email: 'a@b.test', website: 'https://a.test' })).toBe('');
  });

  it('makes a contact from an organization, which the server accepts', async () => {
    const organizations: Organization[] = await (await site.signedIn(gm, '/api/organizations')).json();
    expect(organizations.length).toBeGreaterThan(20);
    for (const organization of organizations) {
      const input = fromOrganization(organization);
      expect(validate(input), organization.name).toBe('');
      expect(input.kinds).toHaveLength(1);
    }
    const office = organizations.find((organization) => organization.kind === 'government')!;
    expect(fromOrganization(office).kinds).toEqual(['Government office']);
    const input = fromOrganization(organizations[0]!);
    const saved = await changed(gm, 'POST', '', input, 201);
    expect(alreadySaved(saved, input)).toBe(true);
    expect(alreadySaved(saved, { name: input.name.toUpperCase(), organization: '' })).toBe(true);
    expect(alreadySaved(saved, { name: 'Nobody by this name', organization: '' })).toBe(false);
    expect(fromOrganization({ ...organizations[0]!, email: 'see the contact form', link: 'example.test' })).toMatchObject({ email: '', website: '', other: 'see the contact form' });
  });
});

describe('where contacts show', () => {
  it('is a section of the workspace, between the lists and the idea cards', () => {
    expect(read('web/app/pages/Workspace.tsx')).toMatch(/<WorkLists \/>\s*<Contacts \/>\s*<IdeaRolodex \/>/);
    const part = read('web/app/parts/Contacts.tsx');
    expect(part).toContain("changeProject(chosen.id, 'POST', '/partners', partnerInput(contact))");
    expect(part).toContain('linkIdea(contact.id, Number(idea))');
    expect(part).toContain('sendContact(contact.id, accountId)');
    expect(part).toContain('No contacts yet. Add a person, or save one from Organizations.');
    expect(`${part}${read('web/app/parts/ContactEditor.tsx')}`.match(/\busers?\b/gi)).toBeNull();
    expect(read('web/app/styles/index.css')).toContain("@import './contacts.css';");
  });

  it('names a linked contact on its idea card and offers every organization to contacts', () => {
    expect(read('web/app/parts/IdeaRolodex.tsx')).toContain("{linked.length > 0 && <p class=\"idea-card-contacts\">Contacts: {linked.map((contact) => contact.name).join(', ')}</p>}");
    const organizations = read('web/app/parts/Organizations.tsx');
    expect(organizations).toContain('const input = fromOrganization(organization);');
    expect(organizations).toContain("{saved ? 'In your contacts' : 'Save to contacts'}");
    expect(organizations).toContain('disabled={busy || saved || contacts === null}');
  });

  it('offers contacts as a ticked part of a whole-workspace copy', () => {
    expect(read('web/app/lists.ts')).toContain("['contacts', 'Contacts'],");
  });

  it('treats a read that failed as nothing loaded, never as the error it returned', () => {
    expect(read('web/app/api.ts')).toContain("const unread = response.status === 204 || (method === 'GET' && !response.ok);");
    expect(read('src/worker/api.ts')).toMatch(/if \(method === 'GET' \|\| method === 'HEAD'\) \{[\s\S]*?if \(path === '\/api\/contacts'\) return contactsRoute\(request, db, session, now, path\);[\s\S]*?return notFound\(\);/);
  });
});
