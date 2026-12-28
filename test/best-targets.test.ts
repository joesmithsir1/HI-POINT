import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BestTargetsData, CustomerGroups, Demographics, Market, Traffic } from '../src/shared/api';
import context from '../web/app/data/map-context.json';
import shapes from '../web/app/data/zip-shapes.json';
import { demandByZip, elsewhereIn, milesBetween, MIDDLE, shareOf, sharesFrom, spentIn, TARGET_GROUPS, type Assumptions, type ZipDemand } from '../web/app/best-targets';
import { roughly, TARGET_SOURCES } from '../web/app/customer-groups';
import type { ClosestData } from '../web/app/demographics/closest';
import { homeSpots } from '../web/app/store-to-beat';
import { dayRange, everydayMoves, findingsFor, lateNights, lowerForm, rankTargets, standingDiscount, type Move, type RankedTarget } from '../web/app/target-moves';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let token = '';
const load = async <T>(path: string): Promise<T> => (await (await site.signedIn(token, path)).json()) as T;
const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

let data: Demographics;
let groups: CustomerGroups;
let market: Market;
let found: BestTargetsData;
let traffic: Traffic;
let zips: ZipDemand[];
let targets: RankedTarget[];
let moves: Move[];
const SETTINGS: Assumptions[] = [1.5, 1.75, 2].flatMap((distancePower) => [0.25, 0.5, 1].map((nearMiles) => ({ distancePower, nearMiles })));
const everyId = TARGET_GROUPS.map((group) => group.id);
const move = (id: string) => moves.find((each) => each.id === id)!;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  [data, groups, market, found, traffic] = await Promise.all([load<Demographics>('/api/demographics'), load<CustomerGroups>('/api/customer-groups'), load<Market>('/api/market'), load<BestTargetsData>('/api/best-targets'), load<Traffic>('/api/traffic')]);
  zips = demandByZip(data, groups, market);
  targets = rankTargets(zips, homeSpots({ ...data, shapes, context } as unknown as ClosestData));
  moves = everydayMoves({ groups, found, traffic });
});

afterAll(async () => {
  await database.close();
});

describe('what each group spends', () => {
  it('covers every ZIP code that has figures, for women and men of four ages', () => {
    expect(TARGET_GROUPS).toHaveLength(8);
    expect(zips.length).toBeGreaterThan(25);
    for (const zip of zips) for (const id of everyId) expect(zip.consumers[id]).toBeGreaterThanOrEqual(0);
  });

  it('puts the store and its closest competitors at their real distances', () => {
    const home = data.stores.find((store) => store.isHiPointe)!;
    for (const store of data.stores) expect(Math.abs(milesBetween([home.longitude, home.latitude], [store.longitude, store.latitude]) - store.miles), store.name).toBeLessThan(0.12);
  });
});

describe('the part of spending each store draws', () => {
  it('falls with distance, rises with pull and never passes the whole', () => {
    const at = { distancePower: 1.75, nearMiles: 0.5 };
    const near = shareOf({ ours: 1, others: [2, 3] }, at);
    expect(near).toBeGreaterThan(shareOf({ ours: 2, others: [2, 3] }, at));
    expect(sharesFrom({ ours: 1, others: [2, 3] }, at)(1.2)).toBeGreaterThan(near);
    expect(sharesFrom({ ours: 1, others: [1] }, at)(3)).toBeCloseTo(0.75, 9);
    expect(shareOf({ ours: 1, others: [] }, at)).toBe(1);
    expect(shareOf({ ours: 1, others: [1] }, at)).toBeCloseTo(0.5, 9);
  });

  it('puts Hi-Pointe at its monthly sales, $225,000 until real sales are entered, whatever the settings', () => {
    const totalAt = (from: ZipDemand[], at: Assumptions): number => sum(from.map((zip) => spentIn(zip, everyId) * shareOf(zip, at)));
    for (const at of SETTINGS) expect(totalAt(zips, at)).toBeCloseTo(225_000, 0);
    const busier = demandByZip(data, groups, market, 500_000);
    expect(totalAt(busier, MIDDLE)).toBeCloseTo(500_000, 0);
    for (const zip of zips) expect(elsewhereIn(zip, everyId) + spentIn(zip, everyId) * shareOf(zip, MIDDLE)).toBeCloseTo(spentIn(zip, everyId), 3);
  });
});

describe('the standing discounts', () => {
  it('are read from the promotions, by weight', () => {
    expect(standingDiscount(groups, 'Whole flower, 28 g')).toBe(0.2);
    expect(standingDiscount(groups, 'Whole flower, 14 g')).toBe(0.1);
    expect(standingDiscount(groups, 'Whole flower, 7 g')).toBe(0.05);
    expect(standingDiscount(groups, 'Whole flower, 3.5 g')).toBe(0);
    expect(standingDiscount(groups, 'All-in-ones, Distillate, 2 g')).toBe(0);
  });
});

describe('the later closing time', () => {
  it('reads the nights from the store’s hours', () => {
    expect(lateNights(['8:00 AM to 8:00 PM', '8:00 AM to 10:00 PM', 'Closed'])).toEqual([0]);
    expect(dayRange([0, 1, 2, 6])).toBe('Sunday to Wednesday');
    expect(dayRange([4])).toBe('Friday');
    expect(dayRange([1, 3])).toBe('Tuesday and Thursday');
    expect(dayRange([0, 1, 2, 3, 4, 5, 6])).toBe('every day');
  });
});

describe('the ranking', () => {
  it('orders the groups by what they spend near Hi-Pointe, never more than they spend in all', () => {
    const near = targets.map((target) => target.near);
    expect(near).toEqual([...near].sort((a, b) => b - a));
    expect(targets).toHaveLength(TARGET_GROUPS.length);
    for (const target of targets) {
      expect(target.near).toBeGreaterThan(0);
      expect(target.near).toBeLessThan(target.spent);
      expect(target.topZips).toHaveLength(5);
      expect(target.topZips.map((zip) => zip.near)).toEqual(target.topZips.map((zip) => zip.near).sort((a, b) => b - a));
    }
  });
});

describe('the everyday moves', () => {
  it('come from the data and go away when the data changes', () => {
    expect(move('move-offer').title).toBe('Run Happy Hour from 4 to 7 PM on some days');
    expect(everydayMoves({ groups, found: { ...found, offers: [] }, traffic }).map((each) => each.id)).not.toContain('move-offer');
    expect(moves.map((each) => each.id)).not.toContain('strong-flower');
    expect(everydayMoves({ groups, found: { ...found, buying: null }, traffic }).map((each) => each.id)).toContain('strong-flower');
  });

  it('says nothing the sales do not back', () => {
    expect(move('instead-of-alcohol').does).toContain('Keep drinks to the ones that sell.');
    const patients = move('patient-prices');
    expect(patients.does).toContain('13.7% tax');
    expect(patients.why.join(' ')).toMatch(/\$210 a month.*\$150\.|\$211 a month.*\$148\./);
    expect(patients.why.join(' ')).toContain('Medical was 6% of state sales in November 2026 and 11% in November 2025.');
  });

  it('ties the ticket offer to the home games ahead, and drops it when there are none', () => {
    const game = (day: string) => ({ id: day, label: `${day}: Blues at home`, title: 'Blues at home', onDate: day, text: '', isGame: true });
    const games = [game('2026-12-29'), game('2027-01-02')];
    const found2 = everydayMoves({ groups, found, traffic, games }).find((each) => each.id === 'game-days')!;
    expect(found2.title).toBe('Put Ticket to Toke in front of the next 2 home games');
    expect(found2.why[0]).toContain('December 29, 2026 to January 2, 2027');
    expect(moves.map((each) => each.id)).not.toContain('game-days');
  });

  it('never set shifts by sex, and never promise a health result', () => {
    const words = moves.flatMap((each) => [each.title, each.does, ...each.why, ...each.steps]).join(' ');
    expect(words).toContain('Shifts are not set by sex.');
    expect(words).not.toMatch(/\b(cure|cures|treats|heals|median)\b/i);
  });
});

describe('what is known about each group', () => {
  it('puts findings about that age or sex before the ones about everyone', () => {
    const group = TARGET_GROUPS.find((each) => each.id === 'men-21-to-34')!;
    expect(findingsFor(found.findings, group, 'choose').slice(0, 2).map((entry) => entry.sourceId).sort()).toEqual(['alcohol', 'potency']);
    expect(findingsFor(found.findings, group, 'avoid').every((entry) => entry.sex !== 'women')).toBe(true);
  });

  it('gives every finding a source that can be opened', () => {
    for (const id of TARGET_SOURCES) expect(groups.sources.map((source) => source.id)).toContain(id);
    for (const finding of found.findings) expect(TARGET_SOURCES).toContain(finding.sourceId);
    for (const finding of found.findings) expect(groups.sources.find((source) => source.id === finding.sourceId)?.url, finding.finding).toMatch(/^https:\/\//);
  });
});

describe('the wording', () => {
  it('writes estimates to two figures', () => {
    expect([roughly(4636), roughly(13_972), roughly(871), roughly(0)]).toEqual(['$4,600', '$14,000', '$870', '$0']);
    expect(lowerForm('Live rosin, Not stated, 1 g')).toBe('live rosin, 1 g');
  });
});
