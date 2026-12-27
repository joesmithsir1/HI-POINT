import type { UpdateGroup, UpdatePart, Updates } from '../shared/api';
import { EVENT_PAGES } from './city-events';
import { centralDay } from './daily-reads';
import { json } from './http';
import { NEWS_SOURCES } from './news';

export const LATE_SECONDS = 2 * 24 * 60 * 60;

interface Read {
  job: string;
  okAt: number | null;
  triedAt: number | null;
}

const TEAM_PARTS: Array<[string, string]> = [
  ['blues-schedule', 'Blues schedule and scores'],
  ['blues-standings', 'Blues standings'],
  ['cardinals-schedule', 'Cardinals schedule and scores'],
  ['cardinals-standings', 'Cardinals standings'],
  ['city-sc-schedule', 'CITY SC schedule and scores'],
  ['city-sc-standings', 'CITY SC standings'],
];

const EVENT_PARTS: Array<[string, string]> = [
  ['park', 'Forest Park events'],
  ['festivals-special-events', 'Festivals and special events'],
  ['music', 'Music events'],
  ['food-drink', 'Food and drink events'],
];

function part(name: string, reads: Array<Read | undefined>, now: number, loadedOn: string | null = null): UpdatePart {
  const tried = reads.flatMap((read) => (read?.triedAt == null ? [] : [read.triedAt]));
  const worked = reads.map((read) => read?.okAt ?? null);
  const lastAt = worked.includes(null) ? null : Math.min(...(worked as number[]));
  const triedAt = tried.length === 0 ? null : Math.max(...tried);
  return { name, lastAt, loadedOn, triedAt, late: triedAt !== null && (lastAt === null || now - lastAt > LATE_SECONDS || (loadedOn !== null && loadedOn < centralDay(now - LATE_SECONDS).date)) };
}

export async function readUpdates(db: D1Database, now: number): Promise<Response> {
  const [reads, stores, news, byHand] = await db.batch([
    db.prepare('SELECT job, last_ok_at AS okAt, last_tried_at AS triedAt FROM scheduled_reads'),
    db.prepare('SELECT name, feed_key AS key, menu_captured_on AS loadedOn FROM stores ORDER BY is_hi_pointe DESC, miles_from_hi_pointe, id'),
    db.prepare('SELECT source_id AS id, attempted_at AS attemptedAt, ok FROM news_checks'),
    db.prepare(
      `SELECT (SELECT as_of FROM regulation_overview) AS regulations, (SELECT published_on FROM regulation_rule_source) AS rules, (SELECT MAX(month) FROM market_months) AS sales,
         (SELECT MAX(through_on) FROM review_reads) AS reviews, (SELECT read_on FROM traffic_basis) AS traffic, (SELECT count_year FROM traffic_basis) AS trafficYear,
         (SELECT state_map_updated_on FROM company_directory) AS companies, (SELECT MAX(as_of) FROM organizations) AS organizations, (SELECT MAX(as_of) FROM house_promotions) AS promotions,
         (SELECT MAX(as_of) FROM dispensary_details) AS dispensaries`,
    ),
  ]);
  const byJob = new Map(((reads?.results ?? []) as unknown as Read[]).map((read) => [read.job, read]));
  const checks = new Map(((news?.results ?? []) as Array<{ id: string; attemptedAt: number; ok: number }>).map((check) => [check.id, check]));
  const menuOf = (key: string, name: string, loadedOn: string | null): UpdatePart => part(name, [byJob.get(`menu-${key}`)], now, loadedOn);
  const groups: UpdateGroup[] = [
    {
      title: 'Store menus',
      schedule: 'Every day, starting at 2 PM Central',
      parts: [
        ...((stores?.results ?? []) as Array<{ name: string; key: string | null; loadedOn: string | null }>).flatMap((store) => (store.key === null ? [] : [menuOf(store.key, store.name, store.loadedOn)])),
        menuOf('stores', 'Ratings, services and tax rates', null),
        menuOf('market', 'St. Louis market', null),
      ],
    },
    { title: 'State of Missouri', schedule: 'Every day, starting at 4 AM Central', parts: [part('Dispensary licenses', [byJob.get('state-licenses')], now), part('Cannabis rules page', [byJob.get('state-rules')], now)] },
    { title: 'St. Louis events', schedule: 'Every day, starting at 4 AM Central', parts: EVENT_PARTS.map(([kind, name]) => part(name, EVENT_PAGES.filter((page) => page.kind === kind).map((page) => byJob.get(page.job)), now)) },
    { title: 'St. Louis teams', schedule: 'Every day, starting at 4 AM Central', parts: TEAM_PARTS.map(([job, name]) => part(name, [byJob.get(job)], now)) },
    {
      title: 'Industry news',
      schedule: 'Every 90 minutes',
      parts: NEWS_SOURCES.map((source) => {
        const check = checks.get(source.id);
        return part(source.name, [check === undefined ? undefined : { job: source.id, okAt: check.ok === 1 ? check.attemptedAt : null, triedAt: check.attemptedAt }], now);
      }),
    },
  ];
  const dates = (byHand?.results[0] ?? {}) as Record<string, string | null> & { trafficYear?: number | null };
  const report: Updates = {
    groups,
    byHand: (
      [
        ['Missouri regulations', 'Read', dates.regulations],
        ['Text of the state cannabis rules', 'Published', dates.rules],
        ['Missouri cannabis sales', 'Through', dates.sales],
        ['Customer reviews', 'Written through', dates.reviews],
        ['Dispensary hours and services', 'Read', dates.dispensaries],
        ['Cannabis companies', 'From the state license map of', dates.companies],
        ['Organizations and government offices', 'Read', dates.organizations],
        ['Hi-Pointe’s own promotions', 'Read', dates.promotions],
        [`Traffic counts for ${dates.trafficYear ?? ''}`.trim(), 'Read', dates.traffic],
      ] as Array<[string, string, string | null | undefined]>
    ).flatMap(([name, basis, on]) => (on == null ? [] : [{ name, basis, on }])),
  };
  return json(report);
}
