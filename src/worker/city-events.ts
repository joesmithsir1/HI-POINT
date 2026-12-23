import type { CityEvent, CityEvents } from '../shared/api';
import { longDate } from '../shared/dates';
import { heldText } from '../shared/event-dates';
import type { Fetcher } from './ai-providers';
import { cityEvents, parkEvents, readPage, type ListedEvent } from './event-pages';
import { json } from './http';
import { ReadFailure } from './league-reads';

export const DAILY_UPDATE = 'the daily update';
export const EVENT_RETRY_SECONDS = 6 * 60 * 60;
const ROWS_PER_INSERT = 6;
const MAX_NAME = 200;
const NEAR = ['forest park', 'st louis zoo', 'louis art museum', 'louis science center', 'planetarium', 'missouri history museum', 'the muny', 'the glade', 'steinberg', 'boathouse', 'hi pointe', 'pat connollys', 'turtle park', 'dogtown'];

export interface EventPage {
  job: string;
  kind: 'park' | 'festivals-special-events' | 'music' | 'food-drink';
  page: number;
}

const pages = (kind: EventPage['kind'], name: string, count: number): EventPage[] => Array.from({ length: count }, (_unused, index) => ({ job: `events-${name}-${index + 1}`, kind, page: index + 1 }));

export const EVENT_PAGES: EventPage[] = [
  { job: 'events-forest-park', kind: 'park', page: 1 },
  ...pages('festivals-special-events', 'festivals', 6),
  ...pages('music', 'music', 3),
  ...pages('food-drink', 'food', 2),
];

export function plainName(name: string): string {
  return name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/['’‘\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bsaint\b/g, 'st')
    .trim();
}

export function nearStore(place: string): boolean {
  const plain = plainName(place);
  return NEAR.some((each) => plain.includes(each));
}

export function matches(name: string, rule: string): boolean {
  const found = new Set(plainName(name).split(' '));
  const parts = rule.split(' ').filter((part) => part !== '');
  return parts.length > 0 && parts.every((part) => (part.startsWith('-') ? !found.has(part.slice(1)) : found.has(part)));
}

function pageUrl({ kind, page }: EventPage): string {
  if (kind === 'park') return 'https://www.forestparkforever.org/calendar';
  return `https://explorestlouis.com/events/category/${kind}/${page === 1 ? '' : `page/${page}/`}`;
}

interface KnownEvent {
  id: number;
  name: string;
  held: string;
  startsOn: string;
  endsOn: string;
  link: string;
  source: string;
  updatedBy: string;
  matchWords: string;
}

function datedKnown(db: D1Database, known: KnownEvent[], read: ListedEvent[], source: string, today: string, now: number): D1PreparedStatement[] {
  return known.flatMap((event) => {
    if (event.updatedBy !== '' && event.updatedBy !== DAILY_UPDATE && event.startsOn !== '') return [];
    const found = read.filter((each) => each.startsOn >= today && matches(each.name, event.matchWords)).sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0];
    if (found === undefined) return [];
    const knownEnd = event.endsOn === '' ? event.startsOn : event.endsOn;
    if (event.startsOn !== '' && found.startsOn >= event.startsOn && found.startsOn <= knownEnd) return [];
    const { matchWords: _words, id, ...before } = event;
    return [
      db.prepare("INSERT INTO area_event_changes (changed_at, changed_by, account_id, event_id, action, before) VALUES (?1, ?2, 0, ?3, 'edit', ?4)").bind(now, DAILY_UPDATE, id, JSON.stringify(before)),
      db
        .prepare('UPDATE area_events SET held = ?2, starts_on = ?3, ends_on = ?4, link = ?5, source = ?6, as_of = ?7, updated_at = ?8, updated_by = ?9 WHERE id = ?1')
        .bind(id, `${heldText(found.startsOn, found.endsOn, found.hours)}${found.repeats ? '. More dates follow' : ''}`, found.startsOn, found.endsOn, found.link, `${source}, read ${longDate(today)}`, today, now, DAILY_UPDATE),
    ];
  });
}

export async function readEventPage(db: D1Database, fetcher: Fetcher, target: EventPage, today: string, now: number): Promise<void> {
  const park = target.kind === 'park';
  const page = await readPage(fetcher, pageUrl(target), target.page > 1);
  const read = (park ? parkEvents(page) : cityEvents(page, today)).filter((event) => event.name.length <= MAX_NAME);
  if (read.length === 0 && target.page === 1) throw new ReadFailure('the calendar listed no events');
  const live = read.filter((event) => event.endsOn >= today);
  const { results: known } = await db
    .prepare('SELECT id, name, held, starts_on AS startsOn, ends_on AS endsOn, link, source, updated_by AS updatedBy, match_words AS matchWords FROM area_events WHERE removed_at IS NULL AND match_words <> \'\'')
    .all<KnownEvent>();
  const statements = datedKnown(db, known, live, park ? 'Forest Park Forever calendar' : 'Explore St. Louis', today, now);
  for (let start = 0; start < live.length; start += ROWS_PER_INSERT) {
    const part = live.slice(start, start + ROWS_PER_INSERT);
    const has = (event: ListedEvent, kind: string): number => (event.kinds.includes(kind) || target.kind === kind ? 1 : 0);
    statements.push(
      db
        .prepare(`INSERT OR REPLACE INTO city_events (event_key, job, name, place, cost, starts_on, ends_on, hours, repeats, festival, music, food, family, near_store, link, seen_on) VALUES ${part.map(() => `(${Array(16).fill('?').join(', ')})`).join(', ')}`)
        .bind(
          ...part.flatMap((event) => [
            `${park ? 'park' : 'city'}:${event.key}`, target.job, event.name, event.place, event.cost, event.startsOn, event.endsOn, event.hours, event.repeats ? 1 : 0,
            has(event, 'festivals-special-events'), has(event, 'music'), has(event, 'food-drink'), has(event, 'family-friendly'), park || nearStore(`${event.place} ${event.name}`) ? 1 : 0, event.link, today,
          ]),
        ),
    );
  }
  statements.push(db.prepare("DELETE FROM city_events WHERE job = ?1 AND (seen_on < DATE(?2, '-1 day') OR ends_on < ?2)").bind(target.job, today));
  await db.batch(statements);
}

export async function readCityEvents(db: D1Database, today: string): Promise<Response> {
  const { results } = await db
    .prepare(
      `SELECT event_key AS key, name, place, cost, starts_on AS startsOn, ends_on AS endsOn, hours, repeats, festival, music, food, family, near_store AS nearStore, link, seen_on AS seenOn
       FROM city_events WHERE ends_on >= ?1 ORDER BY starts_on, name, event_key DESC`,
    )
    .bind(today)
    .all<Record<string, string | number>>();
  const kept = new Map<string, CityEvent>();
  let readOn: string | null = null;
  for (const row of results) {
    const { seenOn, ...event } = row as unknown as CityEvent & { seenOn: string };
    if (readOn === null || seenOn > readOn) readOn = seenOn;
    const flags = { repeats: Boolean(event.repeats), festival: Boolean(event.festival), music: Boolean(event.music), food: Boolean(event.food), family: Boolean(event.family), nearStore: Boolean(event.nearStore) };
    const same = `${plainName(event.name).replace(/\b20\d\d\b/g, '').replace(/\s+/g, ' ').trim()}|${event.startsOn}|${plainName(event.place)}`;
    const first = kept.get(same);
    if (first === undefined) {
      kept.set(same, { ...event, ...flags });
      continue;
    }
    for (const flag of Object.keys(flags) as Array<keyof typeof flags>) first[flag] ||= flags[flag];
    if (first.cost === '') first.cost = event.cost;
    if (first.hours === '') first.hours = event.hours;
  }
  const report: CityEvents = { readOn, events: [...kept.values()] };
  return json(report);
}
