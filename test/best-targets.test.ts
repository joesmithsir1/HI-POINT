import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BestTargetsData, CustomerGroups, Demographics, Market, Project, Traffic } from '../src/shared/api';
import { demandByZip, elsewhereIn, gainIn, milesBetween, pullOfPrice, shareOf, spentIn, TARGET_GROUPS, TESTED, type ZipDemand } from '../web/app/best-targets';
import { roughly, TARGET_SOURCES } from '../web/app/customer-groups';
import { bestPlan, dayRange, findingsFor, keepNeeded, lateNights, lowerForm, movesFor, planProject, pricedLines, rangeGaps, standingDiscount, totalGain, type BestPlan } from '../web/app/target-moves';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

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
let plan: BestPlan;
const everyId = TARGET_GROUPS.map((group) => group.id);
const move = (id: string) => plan.moves.find((each) => each.id === id)!;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  [data, groups, market, found, traffic] = await Promise.all([load<Demographics>('/api/demographics'), load<CustomerGroups>('/api/customer-groups'), load<Market>('/api/market'), load<BestTargetsData>('/api/best-targets'), load<Traffic>('/api/traffic')]);
  zips = demandByZip(data, groups, market);
  plan = bestPlan({ zips, groups, found, traffic });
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
    const at = { distancePower: 1.75, nearMiles: 0.5, priceResponse: 2.71 };
    const near = shareOf({ ours: 1, others: [2, 3] }, at);
    expect(near).toBeGreaterThan(shareOf({ ours: 2, others: [2, 3] }, at));
    expect(shareOf({ ours: 1, others: [2, 3] }, at, 1.2)).toBeGreaterThan(near);
    expect(shareOf({ ours: 1, others: [1] }, at, 3)).toBeCloseTo(0.75, 9);
    expect(shareOf({ ours: 1, others: [] }, at)).toBe(1);
    expect(shareOf({ ours: 1, others: [1] }, at)).toBeCloseTo(0.5, 9);
  });

  it('turns a lower price into the response the study measured', () => {
    const cut = 0.01;
    expect(pullOfPrice(cut, 2.71) / (1 - cut)).toBeCloseTo((1 - cut) ** -2.71, 9);
    expect(pullOfPrice(0, 2.71)).toBe(1);
  });

  it('puts Hi-Pointe at its monthly sales, $225,000 until real sales are entered, whatever the settings', () => {
    expect(plan.sales).toBeCloseTo(225_000, 0);
    const totalAt = (from: ZipDemand[], at: (typeof TESTED)[number]): number => sum(from.map((zip) => spentIn(zip, everyId) * shareOf(zip, at)));
    for (const at of TESTED) expect(totalAt(zips, at)).toBeCloseTo(225_000, 0);
    const busier = demandByZip(data, groups, market, 500_000);
    expect(totalAt(busier, TESTED[13]!)).toBeCloseTo(500_000, 0);
    const busierPlan = bestPlan({ zips: busier, groups, found, traffic });
    expect(busierPlan.sales).toBeCloseTo(500_000, 0);
    expect(busierPlan.gain).toBeGreaterThan(plan.gain * 1.7);
    expect(busierPlan.gain).toBeLessThan(plan.gain * 2.4);
    for (const zip of zips) expect(elsewhereIn(zip, everyId) + spentIn(zip, everyId) * shareOf(zip, TESTED[13]!)).toBeCloseTo(spentIn(zip, everyId), 3);
  });
});

describe('the price moves', () => {
  it('take Hi-Pointe’s standing discounts off before comparing', () => {
    expect(standingDiscount(groups, 'Whole flower, 28 g')).toBe(0.2);
    expect(standingDiscount(groups, 'Whole flower, 14 g')).toBe(0.1);
    expect(standingDiscount(groups, 'Whole flower, 7 g')).toBe(0.05);
    expect(standingDiscount(groups, 'Whole flower, 3.5 g')).toBe(0);
    expect(standingDiscount(groups, 'All-in-ones, Distillate, 2 g')).toBe(0);
    const half = pricedLines(groups, found).filter((line) => line.formWeight === 'Whole flower, 14 g');
    expect(half.length).toBeGreaterThan(0);
    for (const line of half) expect(line.paid).toBeCloseTo(line.listPrice * 0.9, 6);
    for (const line of pricedLines(groups, found)) {
      expect(line.lowestPrice).toBeLessThan(line.paid);
      expect(line.paid).toBeLessThanOrEqual(line.listPrice);
    }
  });

  it('find a product on Hi-Pointe’s menu for every line, plural names and pods included', () => {
    expect(found.lines.length).toBeGreaterThan(30);
    expect(found.lines.filter((line) => line.products === 0)).toEqual([]);
  });

  it('give the part of each sale that has to be kept for the lower price to pay', () => {
    const [sales, added, cut] = [1000, 300, 0.1];
    const keep = keepNeeded(sales, added, cut);
    const units = (sales + added) / (1 - cut);
    expect(sales + added - units * (1 - keep)).toBeCloseTo(sales * keep, 6);
  });

  it('add up from the groups and stay inside the range tested', () => {
    for (const each of plan.moves.filter((entry) => entry.gain !== null)) {
      const gain = totalGain(each.gain!);
      expect(gain, each.id).toBeGreaterThan(0);
      expect(each.low, each.id).toBeLessThanOrEqual(gain);
      expect(each.high, each.id).toBeGreaterThanOrEqual(gain);
    }
    expect(sum(plan.targets.map((target) => target.gain))).toBeCloseTo(plan.gain, 4);
    expect(plan.gain).toBeLessThan(plan.sales * 0.2);
  });
});

describe('the later closing time', () => {
  it('reads the nights from the store’s hours', () => {
    expect(lateNights(['8:00 AM to 8:00 PM', '8:00 AM to 10:00 PM', 'Closed'])).toEqual([0]);
    expect(dayRange([0, 1, 2, 6])).toBe('Sunday to Wednesday');
    expect(dayRange([4])).toBe('Friday');
    expect(dayRange([1, 3])).toBe('Tuesday and Thursday');
    expect(dayRange([0, 1, 2, 3, 4, 5, 6])).toBe('every day');
    expect(move('stay-open').title).toBe('Stay open until 9 PM, Sunday to Wednesday');
  });

  it('is worth more when fewer nearby stores are open that late', () => {
    const all = (hours: string): number => totalGain(bestPlan({ zips, groups, found: { ...found, rivalHours: found.rivalHours.map((rival) => ({ ...rival, hours: Array.from({ length: 7 }, () => hours) })) }, traffic }).moves.find((each) => each.id === 'stay-open')!.gain!);
    const now = totalGain(move('stay-open').gain!);
    expect(all('9:00 AM to 8:00 PM')).toBeGreaterThan(now * 2);
    expect(all('9:00 AM to 10:00 PM')).toBeLessThan(now);
  });

  it('goes away when Hi-Pointe is already open past 8 PM', () => {
    const open = { ...groups, standing: groups.standing.map((store) => (store.isHiPointe ? { ...store, hours: Array.from({ length: 7 }, () => '8:00 AM to 10:00 PM') } : store)) };
    expect(bestPlan({ zips, groups: open, found, traffic }).moves.map((each) => each.id)).not.toContain('stay-open');
  });
});

describe('the ranking', () => {
  it('orders the groups by what the plan brings and names the ones close to the top', () => {
    const gains = plan.targets.map((target) => target.gain);
    expect(gains).toEqual([...gains].sort((a, b) => b - a));
    expect(plan.leaders.map((target) => target.group.id).sort()).toEqual(['men-21-to-34', 'men-35-to-54']);
    expect(plan.steady).toBe(TESTED.length);
  });

  it('lists the ZIP codes with the most to gain first', () => {
    for (const target of plan.targets) {
      expect(target.topZips).toHaveLength(5);
      const best = Math.max(...zips.map((zip) => gainIn(zip, [target.group.id])));
      expect(target.topZips[0]!.gain).toBeCloseTo(best, 6);
    }
  });

  it('is worked out again from new menus', () => {
    const cheaper = { ...found, lines: found.lines.filter((line) => line.category !== 'Flower') };
    const again = bestPlan({ zips, groups, found: cheaper, traffic });
    expect(again.moves.map((each) => each.id)).not.toContain('match-flower');
    expect(again.gain).toBeLessThan(plan.gain);
  });
});

describe('the moves without a figure', () => {
  it('come from the data and go away when the data changes', () => {
    expect(rangeGaps(groups, found.ownProducts).map((gap) => gap.category)).toEqual(['Pre-Rolls']);
    expect(rangeGaps(groups, { ...found.ownProducts, 'Pre-Rolls': 400 })).toEqual([]);
    expect(move('move-offer').title).toBe('Run Happy Hour from 4 to 7 PM on some days');
    expect(bestPlan({ zips, groups, found: { ...found, offers: [] }, traffic }).moves.map((each) => each.id)).not.toContain('move-offer');
    expect(plan.moves.map((each) => each.id)).not.toContain('strong-flower');
    expect(bestPlan({ zips, groups, found: { ...found, buying: null }, traffic }).moves.map((each) => each.id)).toContain('strong-flower');
  });

  it('puts what costs nothing first, and says nothing the sales do not back', () => {
    const ids = movesFor(plan.moves, 'men-21-to-34').map((each) => each.id);
    expect(ids.slice(0, 2)).toEqual(['show-prices', 'lead-strains']);
    expect(move('show-prices').does).toContain('$290. With Hi-Pointe’s 20% off it is $232, and the lowest nearby is $199.99.');
    expect(move('lead-strains').why[1]).toBe('The strain affects what 39% of District 1 consumers buy, and 36% statewide.');
    expect(plan.moves.map((each) => each.id)).not.toContain('widen-pre-rolls');
    expect(move('instead-of-alcohol').does).toContain('Keep drinks to the ones that sell.');
    const patients = move('patient-prices');
    expect(patients.does).toContain('13.7% tax');
    expect(patients.why.join(' ')).toMatch(/\$210 a month.*\$150\.|\$211 a month.*\$148\./);
    expect(patients.why.join(' ')).toContain('Medical was 6% of state sales in November 2026 and 11% in November 2025.');
  });

  it('ties the ticket offer to the home games ahead, and drops it when there are none', () => {
    const game = (day: string) => ({ id: day, label: `${day}: Blues at home`, title: 'Blues at home', onDate: day, text: '', isGame: true });
    const games = [game('2026-12-29'), game('2027-01-02')];
    const found2 = bestPlan({ zips, groups, found, traffic, games }).moves.find((each) => each.id === 'game-days')!;
    expect(found2.title).toBe('Put Ticket to Toke in front of the next 2 home games');
    expect(found2.why[0]).toContain('December 29, 2026 to January 2, 2027');
    expect(plan.moves.map((each) => each.id)).not.toContain('game-days');
  });

  it('never set shifts by sex, and never promise a health result', () => {
    const words = plan.moves.flatMap((each) => [each.title, each.does, ...each.why, ...each.steps]).join(' ');
    expect(words).toContain('Shifts are not set by sex.');
    expect(words).not.toMatch(/\b(cure|cures|treats|heals|median)\b/i);
  });

  it('reach only the groups they fit', () => {
    expect(movesFor(plan.moves, 'men-65-and-older').map((each) => each.id)).not.toContain('instead-of-alcohol');
    expect(movesFor(plan.moves, 'women-21-to-34').map((each) => each.id)).toContain('choose-helper');
    expect(movesFor(plan.moves, 'men-21-to-34').map((each) => each.id)).not.toContain('choose-helper');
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

describe('the plan in the workspace', () => {
  it('opens as a project with every move, price and step', async () => {
    const response = await site.signedIn(token, '/api/projects', write('POST', planProject(plan, plan.moves)));
    expect(response.status).toBe(201);
    const project = (await response.json()) as Project;
    expect(project.tasks).toHaveLength(plan.moves.length);
    const written = JSON.stringify(project.sections);
    expect(written).toContain('Kind Goods (Hampton Avenue)');
    expect(written).toContain('1. ');
  });

  it('writes estimates to two figures', () => {
    expect([roughly(4636), roughly(13_972), roughly(871), roughly(0)]).toEqual(['$4,600', '$14,000', '$870', '$0']);
    expect(lowerForm('Live rosin, Not stated, 1 g')).toBe('live rosin, 1 g');
  });
});
