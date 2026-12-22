import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { CustomerGroups, Demographics, Market, ZipArea } from '../src/shared/api';
import { AGE_BANDS } from '../src/shared/consumers';
import { adultsIn, deciders, dollars, everyone, GROUP_CATEGORIES, homesOf, leans, localGroups, localMix, menuFor, nationalGroups, offersFor, reachouts, reasonsApply, totalOf, visitOf } from '../web/app/customer-groups';
import { within } from '../web/app/demographics/consumers';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let token = '';
let groups: CustomerGroups;
let data: Demographics;
let market: Market;
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const near = (value: number, expected: number, places = 6): void => expect(value).toBeCloseTo(expected, places);
const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
const load = async <T>(path: string): Promise<T> => (await (await site.signedIn(token, path)).json()) as T;
const reach = (miles: number): ZipArea[] => within(data.zips, miles);

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  [groups, data, market] = await Promise.all([load<CustomerGroups>('/api/customer-groups'), load<Demographics>('/api/demographics'), load<Market>('/api/market')]);
});

afterAll(async () => {
  await database.close();
});

describe('the published figures behind the groups', () => {
  it('holds each generation as published', () => {
    expect(groups.generations.map((entry) => [entry.name, entry.spendingShare, entry.flower, entry.vape, entry.preRolls, entry.concentrates, entry.edibles, entry.sameBrandAgain])).toEqual([
      ['Generation Z', 21.7, 31.5, 38.6, 15.9, 6.1, 6.6, 37.1],
      ['Millennials', 42.7, 39.4, 25.9, 17, 5.8, 9.7, 39.1],
      ['Generation X', 23.3, 40.6, 20, 17.5, 3.5, 15.2, 40.8],
      ['Baby boomers', 12.4, 44.1, 12.9, 16.4, 2.6, 20.1, 42.7],
    ]);
    expect(groups.sources).toHaveLength(5);
    for (const source of groups.sources) expect(source.url).toMatch(/^https:/);
  });

  it('counts adults 21 and older by the four age groups the site uses', () => {
    near(adultsIn(groups, AGE_BANDS[0]!), (21924 * 4) / 5 + 22014 + 23341);
    near(adultsIn(groups, AGE_BANDS[1]!), 45371 + 20426 + 19930);
    near(adultsIn(groups, AGE_BANDS[2]!), 20006 + 21131);
    near(adultsIn(groups, AGE_BANDS[3]!), 19524 + 16232 + 25912);
  });

  it('spreads each generation over its years of age', () => {
    const national = nationalGroups(groups, data.useRates);
    near(sum(national.map((entry) => entry.spendingShare)), 1);
    near(sum(national.map((entry) => entry.consumerShare)), 1);
    near(national[0]!.spendingShare, (21.7 + (42.7 * 5) / 16) / 100.1);
    near(national[3]!.spendingShare, (12.4 * 16) / 19 / 100.1);
    near(national[3]!.mix.Edibles, 20.1 / (44.1 + 12.9 + 16.4 + 2.6 + 20.1));
    expect(nationalGroups({ ...groups, generations: [] }, data.useRates)).toEqual([]);
    expect(nationalGroups(groups, [])).toEqual([]);
  });
});

describe('the groups around the store', () => {
  it.each([1, 2.5, 5])('add up to all consumers and to actual sales, within %s miles', (miles) => {
    const zips = reach(miles);
    const locals = localGroups(groups, data.useRates, market, zips);
    near(sum(locals.map((entry) => entry.consumers)), sum(zips.map((zip) => zip.estimatedConsumers)), 4);
    near(sum(locals.map((entry) => entry.monthly)), sum(zips.map((zip) => zip.estimatedSpendSalesPerAdult)) / 12, 2);
    for (const entry of locals) near(totalOf(entry.spend), entry.monthly, 2);
  });

  it('match what licensed stores in the districts sold, category by category', () => {
    const zips = reach(5);
    const all = everyone(localGroups(groups, data.useRates, market, zips));
    const sold = localMix(market, zips)!;
    for (const category of GROUP_CATEGORIES) near(all[category], sold[category], 5);
  });

  it('use one district’s sales where every zip code is in it, and half of each where a zip code is in two', () => {
    const only = reach(5).filter((zip) => zip.zip === '63139');
    const first = market.districts.find((district) => district.district === 1)!.categories.filter((entry) => entry.year === 2025 && entry.category !== 'Other infused products');
    const all = sum(first.map((entry) => entry.salesMillions));
    near(localMix(market, only)!.Flower, first.find((entry) => entry.category === 'Flower')!.salesMillions / all);
    const split = reach(5).filter((zip) => zip.zip === '63117');
    const second = market.districts.find((district) => district.district === 2)!.categories.filter((entry) => entry.year === 2025 && entry.category !== 'Other infused products');
    near(localMix(market, split)!.Flower, (first.find((entry) => entry.category === 'Flower')!.salesMillions / all + second.find((entry) => entry.category === 'Flower')!.salesMillions / sum(second.map((entry) => entry.salesMillions))) / 2);
    expect(localMix(market, [])).toBeNull();
    expect(localGroups(groups, data.useRates, market, [])).toEqual([]);
  });

  it('keep the direction of the published figures: vape falls with age and edibles rise', () => {
    const locals = localGroups(groups, data.useRates, market, reach(5));
    for (let i = 1; i < locals.length; i += 1) {
      expect(locals[i]!.mix.Vape).toBeLessThan(locals[i - 1]!.mix.Vape);
      expect(locals[i]!.mix.Edibles).toBeGreaterThan(locals[i - 1]!.mix.Edibles);
    }
  });

  it('name what each group buys more of, and the offers and products that fit', () => {
    const locals = localGroups(groups, data.useRates, market, reach(5));
    const all = everyone(locals);
    expect(locals.map((entry) => leans(entry, all).map((lean) => lean.category))).toEqual([['Vape', 'Concentrates'], [], ['Edibles'], ['Edibles', 'Flower']]);
    const young = offersFor(groups.offers, locals[0]!, all);
    expect(young.map((entry) => [entry.offer.name, entry.why])).toEqual([
      ['Solventless Sundays', 'Covers concentrates'],
      ['Seniors, students, teachers and industry workers', 'For students'],
    ]);
    expect(offersFor(groups.offers, locals[1]!, all)).toEqual([]);
    expect(offersFor(groups.offers, locals[3]!, all).map((entry) => entry.why)).toEqual(['For seniors', 'Covers flower', 'Covers flower', 'Covers flower', 'Covers flower']);
    const edibles = menuFor(groups.menu, 'Edibles');
    expect(edibles.products).toBe(sum(edibles.forms.map((entry) => entry.products)));
    expect(edibles.products).toBeGreaterThan(0);
  });

  it('drops an offer the store has removed', async () => {
    await database.db.prepare("UPDATE house_promotions SET removed_at = 1 WHERE name = 'Solventless Sundays'").run();
    expect((await load<CustomerGroups>('/api/customer-groups')).offers.map((offer) => offer.name)).not.toContain('Solventless Sundays');
    await database.db.prepare("UPDATE house_promotions SET removed_at = NULL WHERE name = 'Solventless Sundays'").run();
  });

  it('lists the zip codes with the most of a group, most first', () => {
    const homes = homesOf(reach(5), AGE_BANDS[3]!, 28);
    for (let i = 1; i < homes.length; i += 1) expect(homes[i]!.consumers).toBeLessThanOrEqual(homes[i - 1]!.consumers);
  });
});

describe('what decides a purchase', () => {
  it('applies each district’s own answers to the consumers in it', () => {
    const [price] = deciders(market, reach(5).filter((zip) => zip.zip === '63139'));
    expect(price!.factor).toBe('Price');
    near(price!.share, 0.52);
    near(deciders(market, reach(5).filter((zip) => zip.zip === '63117'))[0]!.share, (0.52 + 0.72) / 2);
    expect(deciders(market, reach(5)).map((entry) => entry.factor)).not.toContain('None of these');
  });
});

describe('the wording of the groups', () => {
  it('gives a published visit figure only for the generations that have one', () => {
    expect(AGE_BANDS.map((band) => visitOf(groups, band).figure)).toEqual(['$45 to $53', '$53', 'Not published', 'Over $62']);
    expect(visitOf(groups, AGE_BANDS[1]!).detail).toContain('Not published for Generation X');
    expect(AGE_BANDS.map(reasonsApply)).toEqual([false, false, true, true]);
  });

  it('writes who to reach from the figures', () => {
    const zips = reach(1);
    const locals = localGroups(groups, data.useRates, market, zips);
    const found = reachouts(locals, zips, groups, market, 'within 1 mile of the store');
    expect(found.map((entry) => entry.id)).toEqual(['largest', 'lean:21 to 34', 'lean:55 to 64', 'lean:65 and older', 'per-consumer', 'price']);
    const largest = [...locals].sort((a, b) => b.monthly - a.monthly)[0]!;
    expect(found[0]!.title).toBe(`Ages ${largest.band.label} spend the most in total`);
    expect(found[0]!.text).toContain(dollars(largest.monthly));
    expect(found[5]!.text).toContain('where Hi-Pointe stands, it is 52%');
    expect(reachouts([], zips, groups, market, '')).toEqual([]);
  });

  it('writes dollars to the size of the figure', () => {
    expect([dollars(106.4), dollars(9_940), dollars(43_210), dollars(999_600), dollars(4_720_000)]).toEqual(['$106', '$9,940', '$43,000', '$1.0 million', '$4.7 million']);
  });

  it('marks every figure measured or estimated and says consumers', () => {
    const page = `${read('web/app/pages/CustomerGroupsPage.tsx')}${read('web/app/customer-groups.ts')}`;
    expect(page.match(/\busers?\b/gi)).toBeNull();
    expect(page.match(/<Tile /g)).toHaveLength(5);
    expect(page.match(/<Tile [^\n]*(measured=\{false\}|measured) \/>/g)).toHaveLength(5);
    expect(page).toContain('No sales or rewards records from Hi-Pointe are used.');
  });
});
