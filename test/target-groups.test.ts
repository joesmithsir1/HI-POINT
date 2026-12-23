import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { AreaEvent, CustomerGroups, Demographics, HousePromotions, Team, Traffic, Market, Project, ZipArea } from '../src/shared/api';
import { LIMITS } from '../src/shared/api';
import { AGE_BANDS, ROUTES } from '../src/shared/consumers';
import { everyone, GROUP_CATEGORIES, localGroups, totalOf, type LocalGroup } from '../web/app/customer-groups';
import { bandUse, roundedCount, within } from '../web/app/demographics/consumers';
import { closestArea, CONSUMERS_PER_DOT, consumersIn, dotPaths, groupHomes, groupWords, homesOn, inside, leaders, peoplePerDot, spotsIn, type Homes, type Point } from '../web/app/demographics/dots';
import { placeKey } from '../web/app/export/map-key';
import { covers, labelSpots, nameBox, overlap, type Box } from '../web/app/demographics/label-spots';
import { mapFrame, type Shapes } from '../web/app/demographics/projection';
import { carsBetween, carsOn, busiest, hourFindings, hoursAWeek, occasions, offersOn, openRows, timeOf } from '../web/app/open-hours';
import { standingFindings } from '../web/app/standing';
import { answersFor, CHOOSE_DAY, CLAIM_RULE, FIRST_VISIT_CHECK, DISCOUNTS, newConsumers, newPlans, OPEN_TO_ALL, plansFor, projectFrom, rivalsIn, SEXES, sexParts, sexRows, sexUses, targetOf, WINS, worthOf, type AgePick, type SexRow, type Target } from '../web/app/target-groups';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let token = '';
let groups: CustomerGroups;
let data: Demographics;
let market: Market;
let zips: ZipArea[];
let locals: LocalGroup[];
let rows: SexRow[];
const near = (value: number, expected: number, places = 6): void => expect(value).toBeCloseTo(expected, places);
const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
const load = async <T>(path: string): Promise<T> => (await (await site.signedIn(token, path)).json()) as T;
const target = (who: Target['who'], age: AgePick = 'all'): Target => targetOf(groups, data.useRates, rows, who, age)!;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  [groups, data, market] = await Promise.all([load<CustomerGroups>('/api/customer-groups'), load<Demographics>('/api/demographics'), load<Market>('/api/market')]);
  zips = within(data.zips, 5);
  locals = localGroups(groups, data.useRates, market, zips);
  rows = sexRows(groups, data.useRates, locals);
});

afterAll(async () => {
  await database.close();
});

describe('women and men', () => {
  it('add up to the adults of each age', () => {
    for (const entry of groups.adults) expect(Math.abs(entry.women + entry.men - entry.thousands), entry.ageGroup).toBeLessThanOrEqual(1);
  });

  it('take the published share of register spending: women 34.3%', () => {
    near(sum(groups.generations.map((entry) => entry.womenShare)), 34.3, 1);
    for (const entry of groups.generations) expect(entry.womenShare).toBeLessThan(entry.spendingShare / 2);
  });

  it('are fewer than men among consumers of each age, because a smaller share of women use cannabis', () => {
    for (const band of AGE_BANDS.slice(0, 3)) expect(sexParts(groups, data.useRates, band)!.women, band.label).toBeLessThan(0.45);
    near(sexParts(groups, data.useRates, AGE_BANDS[2]!)!.women, ((10145 + 10883) * 12.8) / ((10145 + 10883) * 12.8 + (9862 + 10247) * 18));
  });

  it('together equal every age exactly, in people, dollars and each category', () => {
    expect(rows).toHaveLength(4);
    rows.forEach((row, index) => {
      const local = locals[index]!;
      near(row.women.consumers + row.men.consumers, local.consumers, 4);
      near(row.women.monthly + row.men.monthly, local.monthly, 3);
      for (const category of GROUP_CATEGORIES) near((row.women.spend[category] + row.men.spend[category]) / local.spend[category], 1, 4);
      for (const sex of SEXES) near(totalOf(row[sex].spend) / row[sex].monthly, 1, 6);
    });
  });

  it('keep the published direction: women buy more edibles and pre-rolls, men more flower and concentrates', () => {
    for (const row of rows) {
      const share = (sex: 'women' | 'men', category: (typeof GROUP_CATEGORIES)[number]): number => row[sex].spend[category] / row[sex].monthly;
      for (const category of ['Edibles', 'Pre-Rolls'] as const) expect(share('women', category), row.band.label).toBeGreaterThan(share('men', category));
      for (const category of ['Flower', 'Concentrates'] as const) expect(share('men', category), row.band.label).toBeGreaterThan(share('women', category));
    }
  });

  it('average back to the rate of use measured for the age', () => {
    const both = bandUse(data.useRates);
    const women = sexUses(groups, data.useRates, 'women');
    const men = sexUses(groups, data.useRates, 'men');
    both.forEach((use, index) => {
      near(women[index]!.part + men[index]!.part, 1);
      for (const route of ROUTES) near(women[index]!.part * women[index]!.routes[route] + men[index]!.part * men[index]!.routes[route], use.routes[route], 4);
      expect(women[index]!.routes.eat).toBeGreaterThan(men[index]!.routes.eat);
      expect(women[index]!.routes.dab).toBeLessThan(men[index]!.routes.dab);
    });
    expect(sexParts(groups, [], AGE_BANDS[0]!)).toBeNull();
    expect(sexUses(groups, [], 'women')).toEqual([]);
  });
});

describe('the group chosen', () => {
  it('adds up whichever way it is chosen', () => {
    const all = target('all');
    near(all.consumerShare, 1);
    near(all.monthly, target('women').monthly + target('men').monthly, 3);
    near(all.consumers, sum(AGE_BANDS.map((band) => target('all', band.key).consumers)), 4);
    near(target('women').monthly, sum(AGE_BANDS.map((band) => target('women', band.key).monthly)), 3);
    near(sum(Object.values(target('women', 'consumers3554').mix)), 1);
  });

  it('is named in plain words', () => {
    expect([target('all').name, target('women').name, target('men', 'consumers2134').name, target('all', 'consumers65Plus').name]).toEqual(['All consumers', 'Women', 'Men aged 21 to 34', 'Ages 65 and older']);
    expect(target('women', 'consumers3554').words).toBe('women aged 35 to 54');
  });

  it('counts the same people as the map', () => {
    const uses = sexUses(groups, data.useRates, 'women');
    near(sum(zips.map((zip) => consumersIn(zip, uses, 'consumers3554', 'all'))), target('women', 'consumers3554').consumers, 4);
  });
});

describe('the promotions', () => {
  it('start with what the group buys more of', () => {
    const plans = plansFor(groups, target('women'), everyone(locals), ['63123', '63116', '63122']);
    expect(plans.map((plan) => [plan.id, plan.title])).toEqual([
      ['category', 'Edibles for women'],
      ['pair', 'Edibles and pre-rolls together'],
      ['effects', 'A shelf arranged by how a product feels'],
    ]);
    expect(plansFor(groups, target('men'), everyone(locals), []).map((plan) => plan.id)).toEqual(['category', 'pair']);
    expect(plans[0]!.why.join(' ')).toContain('70% of women who use cannabis say price decides');
    expect(plans[1]!.why.join(' ')).toContain('Women buy 3.0 items and spend $54.37 a visit nationally.');
    expect(plans[2]!.why.join(' ')).toContain('70% use it to relax and 69% to sleep better.');
  });

  it('are open to every customer and carry the rule on health claims', () => {
    const plans = plansFor(groups, target('women'), everyone(locals), ['63123']);
    for (const plan of plans.slice(0, 2)) expect(plan.steps).toContain(OPEN_TO_ALL);
    expect(plans[0]!.steps).toContain(CLAIM_RULE);
    expect(plans[2]!.steps).toContain(CLAIM_RULE);
  });

  it('cite rules that are in the regulations as loaded', async () => {
    for (const cite of ['19 CSR 100-1.100(5)(B)2', '19 CSR 100-1.180(2)(D)2.F']) {
      expect(await database.db.prepare('SELECT COUNT(*) AS found FROM regulation_rule_blocks WHERE cite = ?1').bind(cite).first<{ found: number }>(), cite).toEqual({ found: 1 });
    }
  });

  it('work out the dollars by arithmetic', () => {
    const plan = { people: 1000, each: 40, discounted: 40 };
    expect(worthOf(plan, 2, 25)).toEqual({ people: 20, shelf: 800, given: 200, sales: 600 });
    expect(worthOf({ ...plan, discounted: 10 }, 2, 25)).toEqual({ people: 20, shelf: 800, given: 50, sales: 750 });
    expect(worthOf(plan, 2, 0).given).toBe(0);
    const chosen = target('women', 'consumers3554');
    const [category] = plansFor(groups, chosen, everyone(locals), []);
    near(category!.people * category!.each, chosen.spend.Edibles, 3);
    expect([DISCOUNTS[0], WINS.at(-1)]).toEqual([0, 10]);
  });

  it('show each competitor as its menu has it, promotions on one item only', async () => {
    expect(rivalsIn(groups.rivals, 'Edibles').map((rival) => [rival.store, rival.onPromotion, rival.products, rival.deepest])).toEqual([
      ['CODES (Hampton Avenue)', 23, 190, 50],
      ['Kind Goods (Hampton Avenue)', 9, 94, 50],
      ['Good Day Farm (Clayton)', 10, 228, 25],
      ['Key Missouri (Richmond Heights)', 94, 164, 31],
      ['Good Day Farm (Central West End)', 4, 232, 25],
    ]);
    expect(groups.rivals.map((rival) => rival.store)).not.toContain('Hi-Pointe Cannabis');
    expect(new Set(groups.rivals.map((rival) => rival.category))).toEqual(new Set(GROUP_CATEGORIES));
  });

  it('open as a project with every part written in and each step to mark done', async () => {
    const chosen = target('women', 'consumers3554');
    const [plan] = plansFor(groups, chosen, everyone(locals), ['63123']);
    const worth = worthOf(plan!, 2, 20);
    const project = projectFrom(plan!, { name: chosen.name, place: 'within 5 miles of the store', homes: 'The most live in 63123.', rivals: rivalsIn(groups.rivals, 'Edibles'), ticketOffers: groups.ticketOffers, worth, discount: 20, win: 2 });
    expect(project.sections.map((section) => section.heading)).toEqual(['Who it is for', 'What to offer', 'Why it fits them', 'What competitors have on promotion', 'What it could bring']);
    expect(project.sections[3]!.body).toContain('Kind Goods (Hampton Avenue): 9 of 94 edible products, up to 50% off one item.');
    const response = await site.signedIn(token, '/api/projects', write('POST', project));
    expect(response.status).toBe(201);
    const created = (await response.json()) as Project;
    expect(created.stage).toBe('plan');
    expect(created.sections.map((section) => [section.heading, section.body])).toEqual(project.sections.map((section) => [section.heading, section.body]));
    expect(created.tasks.map((task) => task.text)).toEqual(plan!.steps);
    expect(created.tasks.every((task) => task.status !== 'done')).toBe(true);
  });

  it('open as an event on the date of a home game, with the ticket offer', async () => {
    const [plan] = plansFor(groups, target('women'), everyone(locals), ['63123']);
    const teams = await load<Team[]>('/api/teams');
    const dates = occasions(teams, await load<AreaEvent[]>('/api/events'), '2026-12-22');
    expect(dates.map((entry) => entry.onDate)).toEqual([...dates.map((entry) => entry.onDate)].sort());
    const game = dates.find((entry) => entry.isGame)!;
    expect([game.title, game.onDate]).toEqual(['St. Louis Blues vs. New York Rangers', '2026-12-27']);
    expect(dates.filter((entry) => entry.isGame).every((entry) => entry.title.includes(' vs. '))).toBe(true);
    expect(dates.filter((entry) => !entry.isGame).map((entry) => entry.title)).toContain("St. Patrick's Day in Dogtown: parade and Irish festival");
    const about = { name: 'Women', place: 'here', homes: '', rivals: [], ticketOffers: groups.ticketOffers, worth: worthOf(plan!, 2, 20), discount: 20, win: 2 };
    const event = projectFrom(plan!, { ...about, occasion: game });
    expect([event.kind, event.eventDate, event.title]).toEqual(['event', '2026-12-27', 'Edibles for women: St. Louis Blues vs. New York Rangers']);
    expect(event.goal).toBe('Edibles 20% off, on every edible product, on December 27, 2026.');
    expect(event.sections[0]).toEqual({ heading: 'The date', body: 'St. Louis Blues vs. New York Rangers. Sunday, December 27, 2026, 4:00 PM. Enterprise Center.' });
    expect(event.sections.find((section) => section.heading === 'What Hi-Pointe already gives')!.body).toContain('Ticket to Toke');
    expect(event.tasks[0]).toBe('Set the hours the offer runs on December 27, 2026.');
    expect(event.tasks).not.toContain(CHOOSE_DAY);
    expect(JSON.stringify(projectFrom(plan!, { ...about, occasion: dates.find((entry) => !entry.isGame) }))).not.toContain('Ticket to Toke');
    expect((await site.signedIn(token, '/api/projects', write('POST', event))).status).toBe(201);
  });

  it('refuse a project whose parts are not in the right form', async () => {
    const start = (extra: object): Promise<Response> => site.signedIn(token, '/api/projects', write('POST', { kind: 'project', title: 'A plan', goal: '', eventDate: '', ...extra }));
    const before = await database.db.prepare('SELECT COUNT(*) AS total FROM projects').first();
    for (const extra of [{ sections: 'text' }, { sections: [{ body: 'no heading' }] }, { sections: [null] }, { tasks: [''] }, { tasks: [5] }, { tasks: Array.from({ length: LIMITS.startingItems + 1 }, () => 'step') }]) {
      expect((await start(extra)).status, JSON.stringify(extra).slice(0, 60)).toBe(400);
    }
    expect(await database.db.prepare('SELECT COUNT(*) AS total FROM projects').first()).toEqual(before);
    const plain = await start({});
    expect([plain.status, ((await plain.json()) as Project).stage]).toEqual([201, 'brainstorm']);
  });
});

describe('people new to cannabis', () => {
  it('are counted from the adults in each zip code', () => {
    const found = newConsumers(groups, zips);
    expect(found.adults).toBe(sum(zips.map((zip) => zip.adults21Plus)));
    near(found.wouldTry, found.adults * 0.07, 3);
    near(found.firstUse, found.adults * 0.006, 3);
    near(found.womenShare, 1148 / 2028);
    near(found.olderShare, 1004 / 1448);
  });

  it('carry the published answers', () => {
    expect(answersFor(groups, 'new', 'first-product')[0]).toMatchObject({ answer: 'Edibles', share: 32.7 });
    expect(answersFor(groups, 'new', 'product').find((entry) => entry.answer === 'Flower')).toMatchObject({ share: 11, compared: 56 });
    expect(groups.figures).toMatchObject({ neverReturn: 67.1, returnWithDiscount: 36.8, returnWithoutDiscount: 26.9, smallDiscountReturn: 35.6, smallDiscountDollars: 193, largeDiscountReturn: 38.2, largeDiscountDollars: 109 });
    const known = new Set(groups.sources.map((source) => source.id));
    for (const answer of groups.answers) expect(known.has(answer.sourceId), answer.answer).toBe(true);
  });

  it('get promotions that use the offers Hi-Pointe already gives on a first visit', async () => {
    const found = newConsumers(groups, zips);
    const [starter, back] = newPlans(groups, found, ['63123']);
    expect(starter!.running.map((offer) => offer.name)).toEqual(['First visit', 'Joining Hi-Pointe Cannabis Rewards', 'Second visit']);
    near(starter!.each, 56);
    near(back!.each, 316 * 0.368);
    near(back!.discounted, 56 * 0.368);
    for (const plan of [starter!, back!]) expect(plan.steps[0]).toBe(FIRST_VISIT_CHECK);
    await database.db.prepare("UPDATE house_promotions SET removed_at = 1 WHERE name = 'First visit'").run();
    expect((await load<CustomerGroups>('/api/customer-groups')).firstVisitOffers.map((offer) => offer.name)).not.toContain('First visit');
    await database.db.prepare("UPDATE house_promotions SET removed_at = NULL WHERE name = 'First visit'").run();
  });
});

describe('how Hi-Pointe compares on what consumers say decides', () => {
  it('matches the menus, the head to head and the strain lists', async () => {
    expect(groups.standing.map((store) => [store.store, store.shared, store.hiPointeLower, store.samePrice, store.competitorLower, store.strains])).toEqual([
      ['Hi-Pointe Cannabis', 0, 0, 0, 0, 81],
      ['CODES (Hampton Avenue)', 62, 8, 40, 14, 187],
      ['Kind Goods (Hampton Avenue)', 79, 17, 20, 42, 62],
      ['Good Day Farm (Clayton)', 69, 12, 44, 13, 127],
      ['Key Missouri (Richmond Heights)', 38, 4, 28, 6, 102],
      ['Good Day Farm (Central West End)', 70, 14, 43, 13, 157],
    ]);
    const { results } = await database.db.prepare("SELECT LOWER(brand) || '|' || LOWER(product_name) AS name, thc FROM products WHERE store_id = 1 AND category = 'Flower' AND form = 'Whole flower' AND thc IS NOT NULL").all<{ name: string; thc: number }>();
    const highest = new Map<string, number>();
    for (const row of results) highest.set(row.name, Math.max(highest.get(row.name) ?? 0, row.thc));
    const ours = groups.standing[0]!;
    expect([ours.flowers, ours.flowersAt25, ours.flowersAt30]).toEqual([highest.size, [...highest.values()].filter((thc) => thc >= 25).length, [...highest.values()].filter((thc) => thc >= 30).length]);
  });

  it('states each one in plain words', () => {
    expect(standingFindings(groups.standing).map((entry) => [entry.factor, entry.finding])).toEqual([
      ['Price', 'Across 318 comparisons with the 5 competitors, Hi-Pointe lists for less on 55, the same on 175, and a competitor lists for less on 88.'],
      ['THC potency', '34 of Hi-Pointe’s 86 whole flowers, 40%. The competitors run from 41% to 57%.'],
      ['Convenience', 'Hi-Pointe is open 90 hours a week, number 2 of the 6 stores.'],
      ['Strain', 'Hi-Pointe lists 81 strains, number 5 of the 6 stores.'],
    ]);
    expect(standingFindings([])).toEqual([]);
  });
});

describe('when to run it', () => {
  it('counts the vehicles between any two times', () => {
    const cars = Array.from({ length: 24 }, (_, hour) => hour * 60);
    expect(carsBetween(cars, 60, 180)).toBe(60 + 120);
    expect(carsBetween(cars, 90, 120)).toBe(30);
    expect(busiest(cars, 3)).toBe(21);
  });

  it('puts traffic, store hours and Hi-Pointe’s offers together for a day', async () => {
    const traffic = await load<Traffic>('/api/traffic');
    const { promotions } = await load<HousePromotions>('/api/house-promotions');
    const cars = carsOn(traffic.counter!.rows, 0);
    const open = openRows(groups.standing, 0);
    expect(open).toHaveLength(6);
    expect(offersOn(promotions, 0).map((offer) => [offer.name, timeOf(offer.from), timeOf(offer.to)])).toEqual([['Happy Hour', '9 AM', 'noon']]);
    const happy = promotions.find((promotion) => promotion.name === 'Happy Hour')!;
    expect(Array.from({ length: 7 }, (_, day) => offersOn([{ ...happy, days: '01' }], day).length)).toEqual([1, 0, 0, 0, 0, 0, 1]);
    const found = hourFindings(cars, open, offersOn(promotions, 0), 0, String);
    expect(found[0]).toBe(`The busiest three hours are 3 PM to 6 PM: ${carsBetween(cars, 900, 1080)} vehicles.`);
    expect(found[1]).toBe(`Happy Hour runs 9 AM to noon: ${carsBetween(cars, 540, 720)} vehicles.`);
    expect(found[2]).toContain('On Monday Hi-Pointe closes at 8 PM. Still open: Kind Goods (Hampton Avenue) until 9:45 PM, Good Day Farm (Central West End) until 10 PM.');
    expect(hourFindings(cars, openRows(groups.standing, 3), [], 3, String).at(-1)).toBe('On Thursday no competitor closes later than Hi-Pointe, which closes at 10 PM.');
    expect(hoursAWeek(groups.standing[0]!.hours!)).toBe(90);
    expect([timeOf(0), timeOf(720), timeOf(765), timeOf(1440)]).toEqual(['midnight', 'noon', '12:45 PM', 'midnight']);
  });
});

describe('the dot map', () => {
  let homes: Homes;
  const counted = (countOf: (zip: ZipArea) => number): number => dotPaths(groupHomes(data.zips, homes, countOf), homes).dots;

  beforeAll(() => {
    const drawn = JSON.parse(readFileSync(join(ROOT, 'web/app/data/zip-shapes.json'), 'utf8')) as Shapes;
    const frame = mapFrame(drawn, 760, 14);
    const at = (place: { longitude: number; latitude: number }): Point => frame.point(place.longitude, place.latitude);
    homes = homesOn(frame, drawn, [], at(data.stores.find((store) => store.isHiPointe)!), data.stores.filter((store) => !store.isHiPointe).map(at));
  });

  it('draws one dot for every 100 people, for any choice', () => {
    for (const sex of ['all', 'women', 'men'] as const) {
      const uses = sexUses(groups, data.useRates, sex);
      for (const age of ['all', ...AGE_BANDS.map((band) => band.key)] as const) {
        for (const use of ['all', ...ROUTES, 'daily'] as const) {
          const people = sum(data.zips.map((zip) => consumersIn(zip, uses, age, use)));
          expect(Math.abs(counted((zip) => consumersIn(zip, uses, age, use)) - people / CONSUMERS_PER_DOT), `${sex} ${age} ${use}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('changes with every choice', () => {
    const uses = sexUses(groups, data.useRates, 'all');
    const women = sexUses(groups, data.useRates, 'women');
    const dots = [
      counted((zip) => consumersIn(zip, uses, 'all', 'all')),
      counted((zip) => consumersIn(zip, uses, 'all', 'eat')),
      counted((zip) => consumersIn(zip, uses, 'all', 'dab')),
      counted((zip) => consumersIn(zip, women, 'all', 'all')),
      counted((zip) => consumersIn(zip, women, 'consumers65Plus', 'eat')),
    ];
    expect(new Set(dots).size).toBe(dots.length);
  });

  it('highlights the zip codes with the most of the people chosen', () => {
    const found = new Set<string>();
    for (const sex of ['all', 'women', 'men'] as const) {
      const uses = sexUses(groups, data.useRates, sex);
      for (const age of ['all', ...AGE_BANDS.map((band) => band.key)] as const) {
        for (const use of ['all', ...ROUTES, 'daily'] as const) {
          const people = (zip: ZipArea): number => consumersIn(zip, uses, age, use);
          const top = leaders(groupHomes(data.zips, homes, people)).map((group) => group.zip);
          expect(top).toHaveLength(5);
          const least = Math.min(...top.map(people));
          expect(data.zips.filter((zip) => !top.includes(zip) && people(zip) > least), `${sex} ${age} ${use}`).toEqual([]);
          expect(top.map(people)).toEqual([...top.map(people)].sort((a, b) => b - a));
          found.add(top.map((zip) => zip.zip).join(' '));
        }
      }
    }
    expect(found.size).toBeGreaterThan(5);
    const young = leaders(groupHomes(data.zips, homes, (zip) => consumersIn(zip, sexUses(groups, data.useRates, 'women'), 'consumers2134', 'vape')));
    expect(young.map((group) => group.zip.zip)).toEqual(['63123', '63116', '63114', '63130', '63108']);
    const old = leaders(groupHomes(data.zips, homes, (zip) => consumersIn(zip, sexUses(groups, data.useRates, 'women'), 'consumers65Plus', 'eat')));
    expect(old.map((group) => group.zip.zip)).toEqual(['63122', '63123', '63119', '63109', '63116']);
    expect(leaders(groupHomes(data.zips, homes, () => 0))).toEqual([]);
  });

  it('draws the dots of the highlighted zip codes apart from the rest', () => {
    const groupsHere = groupHomes(data.zips, homes, (zip) => zip.estimatedConsumers);
    const top = leaders(groupsHere).map((group) => group.zip.zip);
    const count = (path: string): number => path.split('M').length - 1;
    const all = dotPaths(groupsHere, homes);
    const split = dotPaths(groupsHere, homes, CONSUMERS_PER_DOT, top);
    expect(all.top).toBe('');
    expect(count(split.top)).toBeGreaterThan(100);
    expect(count(split.top) + count(split.others)).toBe(count(all.others));
    expect(split.closest).toBe(all.closest);
  });

  it('lets a dot stand for fewer people when the group is small, and never shows a group as 0', () => {
    expect([94940, 10000, 9999, 2500, 2499, 60].map(peoplePerDot)).toEqual([100, 100, 25, 25, 10, 10]);
    expect([0, 4, 9.9, 10, 214].map(roundedCount)).toEqual(['0', 'Under 10', 'Under 10', '10', '210']);
  });

  it('writes the whole key under a downloaded map without running entries together', () => {
    const key = ['The 5 zip codes with the most, numbered from the most', 'Closer to Hi-Pointe than to any other dispensary', 'Park', 'River or lake'].map((text) => ({ color: null, text }));
    const { entries, tall } = placeKey(key);
    expect(entries.map((entry) => entry.lines.join(' '))).toEqual(key.map((entry) => entry.text));
    expect(Math.max(...entries.flatMap((entry) => entry.lines.map((line) => line.length)))).toBeLessThanOrEqual(36);
    expect(entries.map((entry) => entry.column)).toEqual([0, 1, 2, 0]);
    expect(entries[3]!.down).toBeGreaterThanOrEqual(2 * 24);
    expect(tall).toBeGreaterThan(entries[3]!.down);
    const page = readFileSync(join(ROOT, 'web/app/pages/DemographicsPage.tsx'), 'utf8');
    expect(page).toContain(".zip-legend:not([hidden]) li");
    expect(readFileSync(join(ROOT, 'web/app/export/svg-picture.ts'), 'utf8')).toContain("'transform',");
  });

  it('keeps the numbered labels off the stores, off each other and off place names', () => {
    const area = (x: number): { at: Point; rings: Point[][] } => ({ at: [x, 100], rings: [[[x - 90, 0], [x + 90, 0], [x + 90, 200], [x - 90, 200]]] });
    const store: Box = { at: [100, 100], wide: 22, tall: 22 };
    const name = nameBox({ kind: 'city', text: 'Kirkwood' }, [240, 100], 1);
    const spots = labelSpots([area(100), area(130), area(240)], [store], [name], 1);
    for (const spot of spots) expect(overlap(spot, store) + overlap(spot, name)).toBe(0);
    expect(overlap(spots[0]!, spots[1]!) + overlap(spots[1]!, spots[2]!) + overlap(spots[0]!, spots[2]!)).toBe(0);
    expect(covers(spots, name)).toBe(false);
    expect(covers([{ ...name, wide: 74, tall: 38 }], name)).toBe(true);
    expect(labelSpots([area(100)], [], [], 1)[0]!.at).toEqual([100, 100]);
  });

  it('marks the same zip codes on both maps and in the lists under them', () => {
    const page = readFileSync(join(ROOT, 'web/app/pages/DemographicsPage.tsx'), 'utf8');
    const small = readFileSync(join(ROOT, 'web/app/parts/HomesMap.tsx'), 'utf8');
    expect(page).toContain('leaders(groups).map(');
    expect(page).toContain('topClass(topRank(zip.zip))');
    expect(page).toContain('<TopZipOutlines top={dots.top}');
    expect(page).toContain('<TopZipList top={dots.top}');
    for (const choice of ['setSex', 'setAge', 'setUse']) expect(page).toContain(`pick(() => ${choice}(id))`);
    expect(small).toContain('topClass(named.indexOf(zip.zip))');
    expect(small).toContain('<TopZipOutlines top={top}');
  });

  it('keeps dots inside the zip code, out of parks, and in the same place every time', () => {
    const zip: Point[] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const park: Point[] = [[0, 0], [5, 0], [5, 10], [0, 10]];
    const spots = spotsIn('63117', [zip], [[park]]);
    expect(spots).toHaveLength(240);
    for (const spot of spots) expect(inside(spot, [zip]) && !inside(spot, [park])).toBe(true);
    expect(spotsIn('63117', [zip], [[park]])).toEqual(spots);
    expect(spotsIn('63139', [zip], [[park]])).not.toEqual(spots);
    expect(spotsIn('63117', [], [])).toEqual([]);
  });

  it('finds the area where Hi-Pointe is the closest dispensary', () => {
    const area = closestArea([20, 20], [[60, 20], [20, 60]], 100, 100);
    expect(inside([39, 39], [area])).toBe(true);
    expect(inside([41, 20], [area])).toBe(false);
    expect(inside([20, 41], [area])).toBe(false);
  });

  it('says who the dots are', () => {
    expect([groupWords('all', 'all'), groupWords('consumers3554', 'eat', 'women'), groupWords('all', 'all', 'men')]).toEqual(['consumers', 'women aged 35 to 54 who eat edibles', 'men who use cannabis']);
  });
});

describe('where the stores stand', () => {
  it('gives every store the distance its own position works out to', async () => {
    const { results } = await database.db.prepare('SELECT name, latitude, longitude, miles_from_hi_pointe AS miles, is_hi_pointe AS ours FROM stores').all<{ name: string; latitude: number; longitude: number; miles: number; ours: number }>();
    const home = results.find((store) => store.ours === 1)!;
    const radians = (degrees: number): number => (degrees * Math.PI) / 180;
    for (const store of results) {
      const part = Math.sin(radians(store.latitude - home.latitude) / 2) ** 2 + Math.cos(radians(home.latitude)) * Math.cos(radians(store.latitude)) * Math.sin(radians(store.longitude - home.longitude) / 2) ** 2;
      expect(Math.abs(2 * 3958.8 * Math.asin(Math.sqrt(part)) - store.miles), store.name).toBeLessThan(0.02);
    }
  });
});
