import type { LicenseChange, StateChanges, StateDocument, StateRules } from '../shared/api';
import type { Fetcher } from './ai-providers';
import { readPage } from './event-pages';
import { json } from './http';
import { ReadFailure, readJson } from './league-reads';
import { decode } from './news-feed';
import { answersChanged } from './saved-answers';

export const LICENSE_MAP =
  'https://services6.arcgis.com/Bd4MACzvEukoZ9mR/arcgis/rest/services/DCR_Verified_Dispensary_Map_layer/FeatureServer/0/query?where=1%3D1&outFields=License%2CDispensary%2CAddress%2CCity%2CZip_code%2CCounty%2CPhone_Number%2CLast_updated%2Clatitude%2Clongitude&returnGeometry=false&f=json';
export const RULES_PAGE = 'https://health.mo.gov/business-professionals/cannabis-regulation/cannabis-rules-and-law';
const AREA_COUNTIES = ['St. Louis', 'St. Louis City', 'St. Charles', 'Jefferson', 'Franklin', 'Lincoln', 'Warren'];
const LEAST_SHARE = 0.9;
const MOST_CHANGED = 60;
const CHANGE_DAYS = 90;
const MAX_TEXT = 600;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DATE = `(${MONTHS.join('|')}) (\\d{1,2}), (\\d{4})`;

export interface License {
  license: string;
  name: string;
  address: string;
  city: string;
  zip: string;
  county: string;
  phone: string;
  latitude: number | null;
  longitude: number | null;
}

type Known = Omit<License, 'phone'>;

const isoOf = (month: string, day: string, year: string): string => `${year}-${String(MONTHS.indexOf(month) + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
const said = (value: unknown): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');
const degrees = (value: unknown): number | null => (typeof value === 'number' ? Math.round(value * 1e6) / 1e6 : null);
const place = (row: Known): string => [row.address, row.city].filter((part) => part !== '').join(', ');
const letters = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]+/g, '');
const namesOf = (name: string): string => name.split(';').map(letters).filter((each) => each !== '').sort().join(' ');
const firstName = (name: string): string => name.split(/[;,]/)[0]!.trim();

export function licensesIn(answer: unknown): { licenses: License[]; updatedOn: string } {
  const { features, exceededTransferLimit } = (answer ?? {}) as { features?: Array<{ attributes?: Record<string, unknown> }>; exceededTransferLimit?: boolean };
  if (!Array.isArray(features)) throw new ReadFailure('the state license map sent no licenses');
  if (exceededTransferLimit === true) throw new ReadFailure('the state license map sent only part of its list');
  const licenses: License[] = [];
  let updatedOn = '';
  for (const { attributes } of features) {
    const license = said(attributes?.License);
    if (attributes === undefined || !/^[A-Z]{3}\d{6}$/.test(license)) throw new ReadFailure('the state license map sent an entry without a license number');
    licenses.push({ license, name: said(attributes.Dispensary), address: said(attributes.Address), city: said(attributes.City), zip: said(attributes.Zip_code), county: said(attributes.County), phone: said(attributes.Phone_Number), latitude: degrees(attributes.latitude), longitude: degrees(attributes.longitude) });
    const found = new RegExp(DATE).exec(said(attributes.Last_updated));
    const on = found === null ? '' : isoOf(found[1]!, found[2]!, found[3]!);
    if (on > updatedOn) updatedOn = on;
  }
  if (new Set(licenses.map((row) => row.license)).size !== licenses.length) throw new ReadFailure('the state license map sent a license twice');
  return { licenses, updatedOn };
}

function addToArea(db: D1Database, row: License, today: string): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `INSERT INTO area_dispensaries (license, name_on_state_record, trades_as, ownership_group, operator, grows_own_flower, address, city, county, latitude, longitude, phone)
         VALUES (?1, ?2, ?3, 'Ownership not confirmed', 'Owner not published', 'Not confirmed', ?4, ?5, ?6, ?7, ?8, ?9)`,
      )
      .bind(row.license, row.name, firstName(row.name), row.address, row.city, row.county, row.latitude, row.longitude, row.phone),
    db
      .prepare(
        `INSERT INTO dispensary_details (dispensary_id, hours, hours_confirmed, drive_through, delivery, delivery_area, online_pickup, as_of, record_source)
         SELECT id, '', 0, 'not stated', 'not stated', '', 'not stated', ?2, 'State license map' FROM area_dispensaries WHERE license = ?1`,
      )
      .bind(row.license, today),
  ];
}

export async function readLicenses(db: D1Database, fetcher: Fetcher, today: string): Promise<void> {
  const { licenses, updatedOn } = licensesIn(await readJson(fetcher, LICENSE_MAP));
  const [knownRows, areaRows] = await db.batch([
    db.prepare('SELECT license, name, address, city, zip, county, latitude, longitude FROM dispensaries'),
    db.prepare('SELECT license, off_state_map_on AS offOn FROM area_dispensaries'),
  ]);
  const known = new Map((knownRows!.results as unknown as Known[]).map((row) => [row.license, row]));
  const area = new Map((areaRows!.results as unknown as Array<{ license: string; offOn: string | null }>).map((row) => [row.license, row.offOn]));
  if (licenses.length < known.size * LEAST_SHARE) throw new ReadFailure(`the state license map sent ${licenses.length} licenses, and the site has ${known.size}`);

  const changes: Array<Omit<LicenseChange, 'onDate'>> = [];
  const statements: D1PreparedStatement[] = [];
  const note = (row: Known, kind: LicenseChange['kind'], before = '', now = ''): void => {
    changes.push({ license: row.license, kind, name: firstName(row.name), place: place(row), inArea: area.has(row.license) || AREA_COUNTIES.includes(row.county), before, now });
  };
  const listed = new Set(licenses.map((row) => row.license));
  for (const read of licenses) {
    const before = known.get(read.license);
    const row = read.address === '' && before !== undefined ? { ...read, address: before.address, city: before.city, zip: before.zip, county: before.county, latitude: before.latitude, longitude: before.longitude } : read;
    const joins = !area.has(row.license) && AREA_COUNTIES.includes(row.county);
    if (joins) statements.push(...addToArea(db, row, today));
    const values = [row.license, row.name, row.address, row.city, row.zip, row.county, row.latitude, row.longitude];
    if (before === undefined) {
      statements.push(db.prepare('INSERT INTO dispensaries (license, name, address, city, zip, county, latitude, longitude) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)').bind(...values));
      note(row, area.has(row.license) ? 'back' : 'new');
      continue;
    }
    const moved = letters(place(before)) !== letters(place(row));
    const renamed = namesOf(before.name) !== namesOf(row.name);
    if (!moved && !renamed && before.zip === row.zip && before.county === row.county && before.latitude === row.latitude && before.longitude === row.longitude) continue;
    statements.push(db.prepare('UPDATE dispensaries SET name = ?2, address = ?3, city = ?4, zip = ?5, county = ?6, latitude = ?7, longitude = ?8 WHERE license = ?1').bind(...values));
    if (area.has(row.license)) {
      statements.push(
        db
          .prepare(
            `UPDATE area_dispensaries SET name_on_state_record = ?2, address = CASE WHEN ?3 = '' THEN address ELSE ?3 END, city = CASE WHEN ?3 = '' THEN city ELSE ?4 END, county = CASE WHEN ?3 = '' THEN county ELSE ?5 END,
               latitude = COALESCE(?6, latitude), longitude = COALESCE(?7, longitude) WHERE license = ?1`,
          )
          .bind(row.license, row.name, row.address, row.city, row.county, row.latitude, row.longitude),
      );
    }
    if (moved) note(row, 'moved', place(before), place(row));
    if (renamed) note(row, 'renamed', before.name, row.name);
  }
  for (const row of known.values()) {
    if (listed.has(row.license)) continue;
    statements.push(db.prepare('DELETE FROM dispensaries WHERE license = ?1 AND store_id IS NULL').bind(row.license));
    if (area.get(row.license) === null) {
      statements.push(db.prepare('UPDATE area_dispensaries SET off_state_map_on = ?2 WHERE license = ?1').bind(row.license, today));
      note(row, 'gone');
    } else if (!area.has(row.license)) note(row, 'gone');
  }
  for (const row of licenses) {
    if ((area.get(row.license) ?? null) === null) continue;
    statements.push(db.prepare('UPDATE area_dispensaries SET off_state_map_on = NULL WHERE license = ?1').bind(row.license));
    if (known.has(row.license)) note(row, 'back');
  }
  if (changes.length > MOST_CHANGED) throw new ReadFailure(`${changes.length} licenses changed at once, which is more than a real change`);
  for (const change of changes) {
    statements.push(
      db
        .prepare('INSERT INTO license_changes (on_date, license, kind, name, place, in_area, before, now) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)')
        .bind(today, change.license, change.kind, change.name, change.place, change.inArea ? 1 : 0, change.before, change.now),
    );
  }
  if (updatedOn !== '') statements.push(db.prepare('UPDATE company_directory SET state_map_updated_on = ?1 WHERE state_map_updated_on < ?1').bind(updatedOn));
  if (changes.length > 0) statements.push(answersChanged(db));
  if (statements.length > 0) await db.batch(statements);
}

const plain = (html: string): string =>
  decode(html.replace(/<[^>]*>/g, ' '))
    .replace(/[\s\u00a0]+/g, ' ')
    .trim();

export interface RulesPage {
  effectiveOn: string;
  link: string;
  draft: string;
  proposed: string;
  documents: Array<{ title: string; link: string }>;
}

export function rulesIn(page: string): RulesPage {
  const start = page.search(/<h1\b[^>]*>(?:(?!<\/h1>)[\s\S])*Cannabis Rules and Law/i);
  const main = start === -1 ? '' : page.slice(start).split(/<footer\b/i)[0]!.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ');
  const documents = new Map<string, string>();
  let effectiveOn = '';
  let link = '';
  for (const found of main.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const title = plain(found[2]!);
    const raw = decode(found[1]!).trim();
    if (title === '' || !URL.canParse(raw, RULES_PAGE)) continue;
    const address = new URL(raw, RULES_PAGE).href;
    const chapter = new RegExp(`^19 CSR 100-1 \\(Effective ${DATE}\\)`).exec(title);
    if (chapter !== null) {
      effectiveOn = isoOf(chapter[1]!, chapter[2]!, chapter[3]!);
      link = address;
    }
    if (address.startsWith('https://') && address.split('#')[0] !== RULES_PAGE && /CSR|\brules?\b|amendment|article xiv|statute|variance|\bRSMo\b/i.test(title)) documents.set(address, title.slice(0, 300));
  }
  const text = plain(main.slice(Math.max(0, main.search(/Additional Rule Information/i)))).replace(/\bCopy link\b/g, ' ').replace(/\s+/g, ' ');
  const between = (from: RegExp, to: RegExp): string => {
    const at = from.exec(text);
    if (at === null) return '';
    const rest = text.slice(at.index + at[0].length);
    const end = rest.search(to);
    return (end === -1 ? rest : rest.slice(0, end)).trim().slice(0, MAX_TEXT);
  };
  if (effectiveOn === '') throw new ReadFailure('the state rules page did not say when the rules took effect');
  return {
    effectiveOn,
    link,
    draft: between(/\bDraft Rules?\b/, /\bProposed Rules?\b(?! at)/),
    proposed: between(/\bProposed Rules?\b(?! at)/, /\bIncorporated by Reference\b/i),
    documents: [...documents].map(([address, title]) => ({ title, link: address })),
  };
}

export async function readRulesPage(db: D1Database, fetcher: Fetcher, today: string): Promise<void> {
  const found = rulesIn(await readPage(fetcher, RULES_PAGE));
  const { results } = await db.prepare('SELECT link, title, gone_on AS goneOn FROM state_documents').all<{ link: string; title: string; goneOn: string | null }>();
  const known = new Map(results.map((row) => [row.link, row]));
  const listed = new Map(found.documents.map((row) => [row.link, row.title]));
  const statements = [
    db
      .prepare(
        `INSERT INTO state_rules (id, effective_on, link, draft, proposed, read_on) VALUES (1, ?1, ?2, ?3, ?4, ?5)
         ON CONFLICT (id) DO UPDATE SET effective_on = excluded.effective_on, link = excluded.link, draft = excluded.draft, proposed = excluded.proposed, read_on = excluded.read_on`,
      )
      .bind(found.effectiveOn, found.link, found.draft, found.proposed, today),
  ];
  for (const [link, title] of listed) {
    const before = known.get(link);
    if (before !== undefined && before.title === title && before.goneOn === null) continue;
    statements.push(
      db
        .prepare(
          `INSERT INTO state_documents (link, title, first_seen_on, is_first_read) VALUES (?1, ?2, ?3, ?4)
           ON CONFLICT (link) DO UPDATE SET title = excluded.title, first_seen_on = excluded.first_seen_on, is_first_read = 0, gone_on = NULL`,
        )
        .bind(link, title, today, known.size === 0 ? 1 : 0),
    );
  }
  for (const row of results) if (row.goneOn === null && !listed.has(row.link)) statements.push(db.prepare('UPDATE state_documents SET gone_on = ?2 WHERE link = ?1').bind(row.link, today));
  await db.batch(statements);
}

export async function readStateChanges(db: D1Database, today: string): Promise<Response> {
  const [rules, source, documents, licenses] = await db.batch([
    db.prepare('SELECT effective_on AS effectiveOn, link, draft, proposed, read_on AS readOn FROM state_rules WHERE id = 1'),
    db.prepare('SELECT effective_on AS effectiveOn FROM regulation_rule_source WHERE id = 1'),
    db.prepare('SELECT title, link, first_seen_on AS firstSeenOn, is_first_read AS isFirstRead FROM state_documents WHERE gone_on IS NULL ORDER BY is_first_read, first_seen_on DESC, title'),
    db.prepare(`SELECT on_date AS onDate, license, kind, name, place, in_area AS inArea, before, now FROM license_changes WHERE on_date > DATE(?1, '-${CHANGE_DAYS} days') ORDER BY on_date DESC, in_area DESC, id`).bind(today),
  ]);
  const read = (rules!.results as unknown as Array<Omit<StateRules, 'siteEffectiveOn'>>)[0];
  const answer: StateChanges = {
    today,
    rules: read === undefined ? null : { ...read, siteEffectiveOn: (source!.results as unknown as Array<{ effectiveOn: string }>)[0]?.effectiveOn ?? '' },
    documents: (documents!.results as unknown as Array<Omit<StateDocument, 'isNew'> & { isFirstRead: number }>).map(({ isFirstRead, ...row }) => ({ ...row, isNew: isFirstRead === 0 })),
    licenses: (licenses!.results as unknown as Array<Omit<LicenseChange, 'inArea'> & { inArea: number }>).map((row) => ({ ...row, inArea: row.inArea === 1 })),
  };
  return json(answer);
}
