import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import context from '../web/app/data/map-context.json';
import shapes from '../web/app/data/zip-shapes.json';
import type { BestTargetsData, CustomerGroups, Demographics, Market, Project, StoreMatches } from '../src/shared/api';
import { demandByZip, NEARBY, spentIn, TARGET_GROUPS, type ZipDemand } from '../web/app/best-targets';
import { GROUP_CATEGORIES } from '../web/app/customer-groups';
import type { ClosestData } from '../web/app/demographics/closest';
import { bestByCategory, goalOptions, goalProject, IN_REACH, matchCost, moreToSell, oneIn, splitPart, stepsFor, visitsADay, type Basket, type GoalOption } from '../web/app/goal-options';
import { homeSpots, type HomeSpot } from '../web/app/store-to-beat';
import { findingFor } from '../web/app/target-moves';
import { adAreas } from '../web/app/win-area';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let token = '';
let groups: CustomerGroups;
let matches: StoreMatches;
let found: BestTargetsData;
let data: ClosestData;
let zips: ZipDemand[];
let spots: Record<string, HomeSpot[]>;
const GOAL = 33_750;
const load = async <T>(path: string): Promise<T> => (await (await site.signedIn(token, path)).json()) as T;
const options = (goal = GOAL, basket: Basket = 'category'): GoalOption[] => goalOptions(zips, spots, groups, data.useRates, goal, basket);
const optionOf = (group: string, category: string, basket: Basket = 'category'): GoalOption => options(GOAL, basket).find((each) => each.group.name === group && each.category === category)!;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  const [homes, market] = await Promise.all([load<Demographics>('/api/demographics'), load<Market>('/api/market')]);
  [groups, matches, found] = await Promise.all([load<CustomerGroups>('/api/customer-groups'), load<StoreMatches>('/api/store-matches'), load<BestTargetsData>('/api/best-targets')]);
  data = { ...homes, shapes, context } as unknown as ClosestData;
  zips = demandByZip(data, groups, market);
  spots = homeSpots(data);
});

afterAll(async () => {
  await database.close();
});

describe('the options for a sales goal', () => {
  it('cover every group and category, and each one reaches the whole goal alone', () => {
    const all = options();
    expect(all).toHaveLength(TARGET_GROUPS.length * GROUP_CATEGORIES.length);
    for (const option of all) {
      expect(option.needed * option.each, option.id).toBeCloseTo(GOAL, 4);
      expect(option.part).toBeCloseTo(option.needed / option.nearby, 9);
      expect(option.firstVisits).toBeCloseTo(option.needed / 0.329, 4);
    }
  });

  it('count only people nearby, and never more money than the group spends', () => {
    for (const option of options()) {
      const people = zips.reduce((sum, zip) => sum + zip.consumers[option.group.id]! * ((spots[zip.zip.zip] ?? []).filter((spot) => spot.farther <= NEARBY).length / Math.max(1, (spots[zip.zip.zip] ?? []).length)), 0);
      expect(option.nearby).toBeLessThanOrEqual(people);
      expect(option.nearby * option.onCategory).toBeLessThan(zips.reduce((sum, zip) => sum + spentIn(zip, [option.group.id]), 0));
    }
  });

  it('take twice the people for twice the goal, and fewer when people buy everything there', () => {
    const one = optionOf('Men aged 35 to 54', 'Flower');
    const twice = options(GOAL * 2).find((each) => each.id === one.id)!;
    expect(twice.needed).toBeCloseTo(one.needed * 2, 6);
    const everything = optionOf('Men aged 35 to 54', 'Flower', 'all');
    expect(everything.each).toBeGreaterThan(one.each);
    expect(everything.needed).toBeLessThan(one.needed);
    expect(everything.nearby).toBe(one.nearby);
  });

  it('put first the group that takes the fewest new customers, where 1 in 10 nearby is enough', () => {
    const best = bestByCategory(options());
    expect(new Set(best.map((each) => each.category)).size).toBe(5);
    expect(best[0]).toMatchObject({ category: 'Flower', group: { name: 'Men aged 35 to 54' } });
    const flower = options().filter((each) => each.category === 'Flower' && each.part <= IN_REACH);
    expect(flower.length).toBeGreaterThan(1);
    expect(best[0]!.needed).toBe(Math.min(...flower.map((each) => each.needed)));
    const vape = best.find((each) => each.category === 'Vape')!;
    expect(vape.part).toBe(Math.min(...options().filter((each) => each.category === 'Vape').map((each) => each.part)));
  });

  it('split across the five categories take the same part of each and add up to the goal', () => {
    const best = bestByCategory(options());
    const part = splitPart(best, GOAL);
    expect(best.reduce((sum, each) => sum + each.nearby * part * each.onCategory, 0)).toBeCloseTo(GOAL, 4);
    expect(part).toBeLessThan(best[0]!.part);
  });

  it('say plainly when there are not enough people', () => {
    expect([oneIn(0.083), oneIn(0.5), oneIn(0.9), oneIn(1.2)]).toEqual(['1 in 12', '1 in 2', 'Nearly all', 'Not enough']);
    expect(visitsADay(GOAL, 53.29)).toBeCloseTo(20.8, 1);
  });
});

describe('what it takes to get them', () => {
  it('says what matching a lower price costs instead of telling anyone to match it', () => {
    expect(moreToSell(39, 32.99)!).toBeCloseTo(0.4456, 3);
    const [price, lowest] = [39, 32.99];
    expect((lowest - price * 0.5) * (1 + moreToSell(price, lowest)!)).toBeCloseTo(price * 0.5, 6);
    expect(matchCost({ price: 39, lowest: 32.99 })).toBe('Matching it takes 45% more sales to keep the same dollars');
    expect(matchCost({ price: 40, lowest: 20 })).toBe('Matching it would leave nothing to keep');
  });

  it('gives their stores, prices that are lower there and brands Hi-Pointe does not carry, all in the category', () => {
    const steps = stepsFor(optionOf('Women aged 35 to 54', 'Edibles'), zips, spots, groups, matches);
    expect(steps.rivals[0]!.place.name).toBe('SWADE (Delmar)');
    expect(steps.prices.length).toBeGreaterThan(0);
    for (const row of steps.prices) expect(row.category === 'Edibles' && row.price - row.lowest > 1).toBe(true);
    for (const row of steps.brands) {
      expect(row.stores).toBeGreaterThanOrEqual(3);
      expect(matches.brands.some((brand) => brand.brand === row.brand && brand.category === 'Edibles')).toBe(true);
    }
  });

  it('uses facts that cover the whole age group where there is one', () => {
    const group = TARGET_GROUPS.find((each) => each.name === 'Men aged 35 to 54')!;
    expect(findingFor(found.findings, group, 'when')).toMatchObject({ ageFrom: 21, ageTo: 120 });
    expect(findingFor(found.findings, TARGET_GROUPS[0]!, 'when')!.ageTo).toBe(34);
  });

  it('starts a filled project the site accepts', async () => {
    const option = optionOf('Men aged 35 to 54', 'Flower');
    const steps = stepsFor(option, zips, spots, groups, matches);
    const input = goalProject(option, steps, { percent: 15, goal: GOAL, basket: 'category', names: matches.names, nameOf: (id) => data.stores.find((store) => store.id === id)!.name, firstVisit: groups.firstVisitOffers, findings: ['One.'], places: steps.rivals.map((rival) => adAreas(data, rival, NEARBY).flatMap((area) => area.names)) });
    const response = await site.signedIn(token, '/api/projects', write('POST', input));
    expect(response.status).toBe(201);
    const project = (await response.json()) as Project;
    expect(project.goal).toContain('$33,750');
    expect(project.sections.length).toBeGreaterThan(4);
    expect(project.sections.every((section) => section.body !== '')).toBe(true);
    expect(project.tasks.length).toBeGreaterThan(5);
  });
});
