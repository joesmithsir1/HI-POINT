import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { CustomerReviews, Demographics, HousePromotions, Market, MenuFit, Project, ProjectSummary, Traffic } from '../src/shared/api';
import type { MapContext } from '../web/app/demographics/context';
import { closestText, homesOf } from '../web/app/demographics/closest';
import { MEASURES, measureAnswer } from '../web/app/demographics/measures';
import type { Shapes } from '../web/app/demographics/projection';
import { marketAnswer } from '../web/app/market/answer';
import { homeOf, verdicts } from '../web/app/menu-fit';
import { moveProject, movesText, nextMoves, openMoves } from '../web/app/next-moves';
import { answerTo, reviewAnswer, weakSpot } from '../web/app/review-answer';
import { besideStore } from '../web/app/traffic';
import { busiestText, offerText } from '../web/app/traffic-answer';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let token: string;
let fit: MenuFit;
let market: Market;
let reviews: CustomerReviews;
let traffic: Traffic;
let promotions: HousePromotions;

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const get = async <T>(path: string): Promise<T> => (await site.signedIn(token, path)).json() as Promise<T>;
const changed = <T>(from: T, change: (copy: T) => void): T => {
  const copy = structuredClone(from);
  change(copy);
  return copy;
};

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  [fit, market, reviews, traffic, promotions] = await Promise.all([get<MenuFit>('/api/menu-fit'), get<Market>('/api/market'), get<CustomerReviews>('/api/customer-reviews'), get<Traffic>('/api/traffic'), get<HousePromotions>('/api/house-promotions')]);
});

afterAll(() => database.close());

describe('the first moves on Home', () => {
  const summary = (title: string, more: Partial<ProjectSummary> = {}): ProjectSummary => ({ id: 1, title, archived: false, tasksDone: 0, tasksTotal: 3, ...more }) as ProjectSummary;

  it('puts what costs nothing first, then what sells, then what to trim', () => {
    const moves = nextMoves(fit);
    expect(moves.map((move) => move.title)).toEqual(['Show flower prices after the discount', 'Get a price list from Sinse Cannabis', 'Lead with the 58 strains no nearby store has', 'Trim edibles', 'Try later hours, Sunday to Wednesday', 'Trim concentrates', 'Change which pre-rolls you carry', 'Change which vapes you carry']);
    expect(moves.find((move) => move.id === 'later-hours')!.why).toBe('Hi-Pointe closes by 8 PM on those 4 nights. Root 66, SWADE and Kind Goods stay open later.');
    expect(movesText(openMoves(moves, []))).toBe('Show flower prices after the discount, get a price list from Sinse Cannabis and lead with the 58 strains no nearby store has');
  });

  it('names only stores that are open later on every one of those nights', () => {
    const early = changed(fit, (copy) => (copy.stores.find((store) => store.name.startsWith('SWADE'))!.hours![0] = '9:00 AM to 8:00 PM'));
    expect(nextMoves(early).find((move) => move.id === 'later-hours')!.why).not.toContain('SWADE');
    const late = changed(fit, (copy) => (homeOf(copy)!.hours = homeOf(copy)!.hours!.map(() => '8:00 AM to 10:00 PM')));
    expect(nextMoves(late).map((move) => move.id)).not.toContain('later-hours');
  });

  it('keeps a started move with its project, and brings up the next one when that project is archived', () => {
    const moves = nextMoves(fit);
    const started = openMoves(moves, [summary('Show flower prices after the discount')]);
    expect(started).toHaveLength(3);
    expect(started[0]!.project!.title).toBe('Show flower prices after the discount');
    expect(started[1]!.project).toBeNull();
    expect(openMoves(moves, [summary('Show flower prices after the discount', { archived: true })]).map(({ move }) => move.title)).toEqual(['Get a price list from Sinse Cannabis', 'Lead with the 58 strains no nearby store has', 'Trim edibles']);
    expect(openMoves(moves, [summary('Show flower prices after the discount', { archived: true }), summary('Show flower prices after the discount', { id: 2 })])[0]!.project!.id).toBe(2);
  });

  it('makes a project the site accepts from every move, with its steps as tasks', async () => {
    for (const move of nextMoves(fit)) {
      const response = await site.signedIn(token, '/api/projects', write('POST', moveProject(move)));
      expect([move.title, response.status]).toEqual([move.title, 201]);
      const made = (await response.json()) as Project;
      expect(made.title).toBe(move.title);
      expect(made.tasks.map((task) => task.text)).toEqual(move.tasks);
      expect(move.tasks.length).toBeGreaterThan(2);
    }
  });
});

describe('the market answer', () => {
  it('sets the district beside the state and names what grew', () => {
    const answer = marketAnswer(market, verdicts(fit))!;
    expect(answer.text).toBe('District 1 sales fell 5% while Missouri grew 3% in 2025. The growth is in pre-rolls and vapes.');
    expect(answer.growth.map((row) => [row.category, Math.round(row.change * 100), row.word])).toEqual([
      ['Pre-Rolls', 55, 'Change which ones'],
      ['Vape', 19, 'Change which ones'],
      ['Flower', -2, 'Show the real price'],
      ['Edibles', -6, 'Carry fewer'],
      ['Concentrates', -12, 'Carry fewer'],
    ]);
  });

  it('changes its words with the figures, and says nothing with one year', () => {
    const up = changed(market, (copy) => (copy.districts.find((district) => district.holdsHiPointe)!.years.find((row) => row.year === 2025)!.sales *= 1.2));
    expect(marketAnswer(up, [])!.text).toMatch(/^District 1 sales grew \d+% and Missouri grew 3% in 2025\./);
    expect(marketAnswer({ ...market, districts: [] }, [])).toBeNull();
  });
});

describe('the reviews answer', () => {
  it('puts the complaint beside the widest price gap on the menus', () => {
    expect(reviewAnswer(reviews, fit)!.text).toBe('Price is the complaint to fix, and the menus back it up.');
    expect(reviewAnswer(reviews, fit)!.proof).toMatch(/^Proper Cannabis, 28 g: \$232 after 20% off \$290 here and \$199\.99 at Kind Goods\. /);
    expect(reviewAnswer(reviews, { ...fit, gaps: [] })!.text).toBe('Price is the complaint to fix.');
    expect(reviewAnswer(reviews, null)!.text).toBe('Price is the complaint to fix.');
    expect(reviewAnswer({ ...reviews, stores: [] }, fit)).toBeNull();
  });

  it('has something to do about every competitor’s weak spot', () => {
    for (const store of reviews.stores.filter((each) => !each.isHiPointe)) expect([weakSpot(store), answerTo(weakSpot(store)) !== '']).toEqual([weakSpot(store), true]);
    expect(answerTo('Online ordering')).toContain('test order');
    expect(answerTo('Self-service ordering')).toContain('person first');
    expect(answerTo('Vehicles booted or towed')).toContain('lot is free');
    expect(answerTo('Parking meters')).toBe('');
  });
});

describe('the demographics answers', () => {
  it('counts how many consumers have Hi-Pointe as their closest dispensary', async () => {
    const data = await get<Demographics>('/api/demographics');
    const shapes = JSON.parse(read('web/app/data/zip-shapes.json')) as Shapes;
    const context = JSON.parse(read('web/app/data/map-context.json')) as MapContext;
    const loaded = { ...data, shapes, context };
    const homes = homesOf(loaded)!;
    expect(homesOf(loaded)).toBe(homes);
    expect(homes.closestShare['63117']).toBeGreaterThan(0);
    expect(homes.closestShare['63122']).toBe(0);
    const [near, all] = loaded.zips.reduce(([a, b], zip) => [a + zip.estimatedConsumers * homes.closestShare[zip.zip]!, b + zip.estimatedConsumers], [0, 0]);
    expect(Math.round((near / all) * 100)).toBe(2);
  });

  it('words the share, and asks for a reason only when most live closer to another store', () => {
    expect(closestText(1630, 94940, 'within 5 miles')).toBe('Only about 2 in 100 consumers within 5 miles live closer to Hi-Pointe than to any other dispensary. The rest need a reason to come.');
    expect(closestText(1, 1000, 'within 1 mile')).toMatch(/^Fewer than 1 in 100 consumers/);
    expect(closestText(60, 100, 'within 1 mile')).toBe('About 60 in 100 consumers within 1 mile live closer to Hi-Pointe than to any other dispensary.');
    expect(closestText(0, 0, 'within 1 mile')).toBe('');
  });

  it('titles the zip code map with its highest and lowest', async () => {
    const { zips } = await get<Demographics>('/api/demographics');
    expect(measureAnswer(zips, MEASURES.find((measure) => measure.key === 'medianHouseholdIncome')!)).toBe('Median household income: $193,942 in 63124, $20,679 in 63106');
  });

  it('says when traffic is heaviest and where Happy Hour falls', () => {
    expect(busiestText(traffic, besideStore(traffic.counts, 'highway'))).toBe('167,766 vehicles a day pass on Highway 40. The busiest hours are 7 AM to 8 AM and 4 PM to 5 PM.');
    expect(offerText(traffic, promotions.promotions)).toBe('Happy Hour runs from 9:00 AM to 11:59 AM, after the morning rush and before the afternoon one.');
    expect(offerText(traffic, [{ name: 'Early', startsAt: '07:00', endsAt: '09:00' }])).toBe('');
    expect(busiestText({ ...traffic, counter: null }, undefined)).toBe('Traffic past the store');
  });
});

describe('where the answers show', () => {
  it('leads each page and adds no section to it', () => {
    expect(read('web/app/parts/Consumers.tsx')).toContain("<h2>{answer === '' ? 'Consumers around the store' : answer}</h2>");
    expect(read('web/app/parts/Traffic.tsx')).toContain('<h2 id="traffic-title">{busiestText(traffic, highway)}</h2>');
    expect(read('web/app/pages/DeskPage.tsx')).toContain('<NextMoves />');
  });
});
