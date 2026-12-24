import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { CompanyDirectory, StateChanges, Updates } from '../src/shared/api';
import type { Fetcher } from '../src/worker/ai-providers';
import { dueJob, EVENT_JOBS, JOBS, runJob, STATE_JOBS } from '../src/worker/daily-reads';
import { LICENSE_MAP, licensesIn, RULES_PAGE, rulesIn } from '../src/worker/state-checks';
import { changeText, isOpen, kindLabel, newRules, rulesText } from '../web/app/state-changes';
import { openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

const NOW = Date.UTC(2026, 11, 24, 12) / 1000;
const DAY = 24 * 3600;

interface MapRow {
  License: string;
  Dispensary: string;
  Address: string | null;
  City: string | null;
  Zip_code: string | null;
  County: string | null;
  Phone_Number: string;
  Last_updated: string;
  latitude: number | null;
  longitude: number | null;
}

let database: LocalDatabase;
let site: TestSite;
let gm: string;
let original: MapRow[];
let rows: MapRow[];

const PASSWORD = 'a long test phrase';
const visitOn = async (at: number): Promise<void> => {
  site.now = at;
  gm = sessionToken(await site.signIn('gm', PASSWORD));
};
const load = async <T>(path: string): Promise<T> => (await site.signedIn(gm, path)).json();
const answers = (body: string, status = 200): Fetcher => async () => new Response(body, { status });
const map = (list: MapRow[], more = false): string => JSON.stringify({ features: list.map((attributes) => ({ attributes })), ...(more ? { exceededTransferLimit: true } : {}) });
const licenses = (list: MapRow[], at = NOW): Promise<boolean> => runJob(database.db, STATE_JOBS[0]!, at, answers(map(list)));
const lastError = async (job: string): Promise<string> => (await database.db.prepare('SELECT last_error AS error FROM scheduled_reads WHERE job = ?1').bind(job).first<{ error: string }>())!.error;
const change = (license: string, values: Partial<MapRow>): MapRow[] => rows.map((row) => (row.License === license ? { ...row, ...values } : row));

const page = (chapter: string, draft: string, proposed: string, more = ''): string => `<html><body><nav><a href="/x">Cannabis Rules and Law</a></nav><main><h1 class="t"><span>Cannabis Rules and Law</span></h1>
<ul><li><a href="/business-professionals/cannabis-regulation/cannabis-rules-and-law">Cannabis Rules and Law</a></li></ul>
<p>The sections below provide access to rules, constitutional provisions, and incorporated by reference materials.</p>
<p><a href="https://www.sos.mo.gov/CMSImages/AdRules/csr/current/19csr/19c100-1.pdf"><strong>19 CSR 100-1&nbsp;(Effective ${chapter})</strong></a> Outlines the requirements.</p>
<p><a href="https://revisor.mo.gov/main/OneSection.aspx?section=XIV++++1&amp;bid=51540&amp;constit=y">Missouri Constitution Article XIV, Section 1: Right to access medical marijuana</a></p>${more}
<a href="/business-professionals/cannabis-regulation/join-our-email-list">Join our Email List</a>
<h5>Additional Rule Information</h5>
<h2><button>Draft Rule</button><button>Copy link</button></h2><div><p>${draft}</p></div>
<h2><button>Proposed Rule</button><button>Copy link</button></h2><div><p>${proposed}</p></div>
<h2><button>Incorporated by Reference Materials</button></h2></main><footer><a href="/about/proposed-rules">Proposed Rules</a></footer></body></html>`;
const NONE: [string, string] = ['No Draft Rules at this time.', 'No Proposed Rules at this time.'];
const rules = (body: string, at = NOW, status = 200): Promise<boolean> => runJob(database.db, STATE_JOBS[1]!, at, answers(body, status));

beforeAll(async () => {
  database = await openLocalDatabase();
  site = createSite(database.db);
  await addAccount(database.db, 'gm', PASSWORD);
  await visitOn(NOW);
  const { results } = await database.db.prepare('SELECT license, name, address, city, zip, county, latitude, longitude FROM dispensaries ORDER BY license').all<Record<string, string & number>>();
  original = results.map((row) => ({
    License: row.license!,
    Dispensary: row.name!,
    Address: row.address === '' ? null : row.address!,
    City: row.city!,
    Zip_code: row.zip!,
    County: row.county!,
    Phone_Number: '314-555-0100',
    Last_updated: 'December 10, 2026',
    latitude: row.latitude === null ? null : row.latitude! + 0.0000001,
    longitude: row.longitude!,
  }));
}, 60_000);

beforeEach(() => {
  rows = original.map((row) => ({ ...row }));
});

afterAll(async () => database.close());

describe('the state license map', () => {
  it('asks the state for every license and reads the date it was updated', () => {
    expect(new URL(LICENSE_MAP).hostname).toBe('services6.arcgis.com');
    const read = licensesIn(JSON.parse(map(original)));
    expect(read.licenses).toHaveLength(238);
    expect(read.updatedOn).toBe('2026-12-10');
  });

  it('changes nothing when the state changed nothing', async () => {
    expect(await licenses(rows)).toBe(true);
    expect((await load<StateChanges>('/api/state-changes')).licenses).toEqual([]);
  });

  it('refuses a list that is cut short, empty, malformed or far too different', async () => {
    const before = await database.db.prepare('SELECT COUNT(*) AS total FROM dispensaries').first('total');
    expect(await runJob(database.db, STATE_JOBS[0]!, NOW, answers(map(rows, true)))).toBe(false);
    expect(await lastError('state-licenses')).toContain('only part');
    expect(await licenses(rows.slice(0, 200))).toBe(false);
    expect(await runJob(database.db, STATE_JOBS[0]!, NOW, answers('{"error":{"code":400}}'))).toBe(false);
    expect(await licenses([...rows, rows[0]!])).toBe(false);
    expect(await licenses(rows.map((row) => ({ ...row, Dispensary: `${row.Dispensary} X` })))).toBe(false);
    expect(await lastError('state-licenses')).toContain('more than a real change');
    expect(await database.db.prepare('SELECT COUNT(*) AS total FROM dispensaries').first('total')).toBe(before);
    expect((await load<StateChanges>('/api/state-changes')).licenses).toEqual([]);
  });

  it('adds a new St. Louis license to the companies page and the map, and reports it', async () => {
    const added: MapRow = { License: 'DIS000999', Dispensary: 'River Test Cannabis; River Test', Address: '100 Main St', City: 'St. Charles', Zip_code: '63301', County: 'St. Charles', Phone_Number: '636-555-0100', Last_updated: 'December 20, 2026', latitude: 38.78, longitude: -90.48 };
    const far: MapRow = { ...added, License: 'DIS000998', Dispensary: 'Far Test', City: 'Joplin', County: 'Jasper', latitude: 37.08, longitude: -94.51 };
    const count = (await load<CompanyDirectory>('/api/companies')).dispensaries.length;
    original = [...original, added, far];
    expect(await licenses(original)).toBe(true);
    const directory = await load<CompanyDirectory>('/api/companies');
    expect(directory.dispensaries).toHaveLength(count + 1);
    expect(directory.stateMapUpdatedOn).toBe('2026-12-20');
    expect(directory.dispensaries.find((row) => row.license === 'DIS000999')).toMatchObject({ tradesAs: 'River Test Cannabis', nameOnStateRecord: 'River Test Cannabis; River Test', ownershipGroup: 'Ownership not confirmed', city: 'St. Charles' });
    const { licenses: found } = await load<StateChanges>('/api/state-changes');
    expect(found.map((row) => [row.license, row.kind, row.inArea])).toEqual([
      ['DIS000999', 'new', true],
      ['DIS000998', 'new', false],
    ]);
    expect(kindLabel(found[0]!)).toBe('New license');
    expect(changeText(found[0]!)).toBe('100 Main St, St. Charles.');
  });

  it('follows a move and a new name, and keeps an address the state leaves blank', async () => {
    const at = NOW + DAY;
    rows = change('DIS000999', { Address: '200 Main St' });
    rows = rows.map((row) => (row.License === 'DIS000998' ? { ...row, Dispensary: 'Far Test Two' } : row.License === 'DIS000001' ? { ...row, Address: null, City: null, Zip_code: null, County: null, latitude: null, longitude: null } : row));
    expect(await licenses(rows, at)).toBe(true);
    await visitOn(at);
    const { licenses: found } = await load<StateChanges>('/api/state-changes');
    expect(found.slice(0, 2).map((row) => [row.license, row.kind, row.before, row.now])).toEqual([
      ['DIS000999', 'moved', '100 Main St, St. Charles', '200 Main St, St. Charles'],
      ['DIS000998', 'renamed', 'Far Test', 'Far Test Two'],
    ]);
    expect(found).toHaveLength(4);
    expect((await load<CompanyDirectory>('/api/companies')).dispensaries.find((row) => row.license === 'DIS000999')?.address).toBe('200 Main St');
    expect(await database.db.prepare("SELECT address FROM dispensaries WHERE license = 'DIS000001'").first('address')).toBe('9720 Page Ave');
    original = rows;
  });

  it('takes a license off the companies page when it leaves the map, and brings it back with its details', async () => {
    const count = (await load<CompanyDirectory>('/api/companies')).dispensaries.length;
    expect(await licenses(rows.filter((row) => row.License !== 'DIS000999' && row.License !== 'DIS000002'), NOW + 2 * DAY)).toBe(true);
    await visitOn(NOW + 2 * DAY);
    expect((await load<CompanyDirectory>('/api/companies')).dispensaries).toHaveLength(count - 2);
    expect(await licenses(rows.filter((row) => row.License !== 'DIS000999' && row.License !== 'DIS000002'), NOW + 3 * DAY)).toBe(true);
    expect((await load<StateChanges>('/api/state-changes')).licenses.filter((row) => row.kind === 'gone')).toHaveLength(2);
    expect(await licenses(rows, NOW + 4 * DAY)).toBe(true);
    await visitOn(NOW + 4 * DAY);
    expect((await load<CompanyDirectory>('/api/companies')).dispensaries).toHaveLength(count);
    expect((await load<StateChanges>('/api/state-changes')).licenses.filter((row) => row.kind === 'back').map((row) => row.license).sort()).toEqual(['DIS000002', 'DIS000999']);
  });
});

describe('the state rules page', () => {
  it('reads the date in effect, the drafts, the proposals and the links', () => {
    const read = rulesIn(page('November 30, 2026', ...NONE));
    expect(read).toMatchObject({ effectiveOn: '2026-11-30', draft: NONE[0], proposed: NONE[1] });
    expect(read.documents).toEqual([
      { title: '19 CSR 100-1 (Effective November 30, 2026)', link: 'https://www.sos.mo.gov/CMSImages/AdRules/csr/current/19csr/19c100-1.pdf' },
      { title: 'Missouri Constitution Article XIV, Section 1: Right to access medical marijuana', link: 'https://revisor.mo.gov/main/OneSection.aspx?section=XIV++++1&bid=51540&constit=y' },
    ]);
    expect(new URL(RULES_PAGE).hostname).toBe('health.mo.gov');
  });

  it('says the site has the rules in effect, and marks nothing new on the first read', async () => {
    expect(await rules(page('November 30, 2026', ...NONE))).toBe(true);
    const found = await load<StateChanges>('/api/state-changes');
    expect(newRules(found.rules)).toBe(false);
    expect(rulesText(found.rules!)).toBe('The rule text on this site is the version the state has in effect, dated November 30, 2026.');
    expect(found.documents.some((document) => document.isNew)).toBe(false);
    expect([isOpen(found.rules!.draft), isOpen(found.rules!.proposed)]).toEqual([false, false]);
  });

  it('says so when the state publishes newer rules, a proposal or an amendment', async () => {
    const amendment = '<p><a href="https://www.sos.mo.gov/adrules/x">Emergency Amendment 19 CSR 100-1.120 (Effective January 15, 2027)</a></p>';
    expect(await rules(page('January 30, 2027', NONE[0], '19 CSR 100-1.120 Packaging, comments through February 1, 2027', amendment), NOW + 5 * DAY)).toBe(true);
    const found = await load<StateChanges>('/api/state-changes');
    expect(newRules(found.rules)).toBe(true);
    expect(rulesText(found.rules!)).toContain('January 30, 2027');
    expect(isOpen(found.rules!.proposed)).toBe(true);
    expect(found.documents.filter((document) => document.isNew).map((document) => document.title)).toEqual(['19 CSR 100-1 (Effective January 30, 2027)', 'Emergency Amendment 19 CSR 100-1.120 (Effective January 15, 2027)']);
    expect(await rules(page('January 30, 2027', ...NONE), NOW + 6 * DAY)).toBe(true);
    expect((await load<StateChanges>('/api/state-changes')).documents.map((document) => document.title)).not.toContain('Emergency Amendment 19 CSR 100-1.120 (Effective January 15, 2027)');
  });

  it('keeps what it had when the page is refused or no longer says when the rules took effect', async () => {
    expect(await rules('<h1>Cannabis Rules and Law</h1>', NOW + 7 * DAY)).toBe(false);
    expect(await rules('no', NOW + 7 * DAY, 403)).toBe(false);
    expect(await lastError('state-rules')).toBe('health.mo.gov answered 403');
    expect((await load<StateChanges>('/api/state-changes')).rules?.effectiveOn).toBe('2027-01-30');
  });
});

describe('the daily schedule', () => {
  it('reads both after the events and lists them on the updates screen', async () => {
    const at = NOW + 20 * DAY;
    for (const job of [...JOBS, ...EVENT_JOBS]) await database.db.prepare("INSERT INTO scheduled_reads (job, last_ok_on) VALUES (?1, '2027-01-13') ON CONFLICT (job) DO UPDATE SET last_ok_on = '2027-01-13'").bind(job.name).run();
    expect((await dueJob(database.db, at))?.name).toMatch(/^state-/);
    await visitOn(at);
    const { groups } = await load<Updates>('/api/updates');
    expect(groups.find((group) => group.title === 'State of Missouri')?.parts.map((part) => part.name)).toEqual(['Dispensary licenses', 'Cannabis rules page']);
  });
});
