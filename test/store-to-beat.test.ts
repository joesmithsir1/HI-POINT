import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import context from '../web/app/data/map-context.json';
import shapes from '../web/app/data/zip-shapes.json';
import type { CustomerGroups, Demographics, Market, MenuFit, Project, StoreMatches } from '../src/shared/api';
import { demandByZip, milesBetween, spentIn, type ZipDemand } from '../web/app/best-targets';
import { inside } from '../web/app/demographics/dots';
import type { ClosestData } from '../web/app/demographics/closest';
import { beatProject, buyerWords, countedWords, groupIds, homeSpots, matchWith, placeName, rivalsToBeat, type BuyerPick, type HomeSpot, type Rival } from '../web/app/store-to-beat';
import { adAreas, streetsThrough, winArea } from '../web/app/win-area';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let token = '';
let data: ClosestData;
let groups: CustomerGroups;
let matches: StoreMatches;
let fit: MenuFit;
let zips: ZipDemand[];
let spots: Record<string, HomeSpot[]>;
const load = async <T>(path: string): Promise<T> => (await (await site.signedIn(token, path)).json()) as T;
const women: BuyerPick = { who: 'women', age: 'all', category: 'Edibles' };
const everyone: BuyerPick = { who: 'all', age: 'all', category: 'Flower' };
const beat = (pick: BuyerPick, farther = 2): Rival[] => rivalsToBeat(zips, spots, pick, farther);

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  const [homes, market] = await Promise.all([load<Demographics>('/api/demographics'), load<Market>('/api/market')]);
  [groups, matches, fit] = await Promise.all([load<CustomerGroups>('/api/customer-groups'), load<StoreMatches>('/api/store-matches'), load<MenuFit>('/api/menu-fit')]);
  data = { ...homes, shapes, context } as unknown as ClosestData;
  zips = demandByZip(data, groups, market);
  spots = homeSpots(data);
});

afterAll(async () => {
  await database.close();
});

describe('the store closest to each home', () => {
  it('is the closest of every dispensary, and says how much farther Hi-Pointe is', () => {
    const home = data.stores.find((store) => store.isHiPointe)!;
    const all = [...data.stores, ...data.dispensaries].map((each): [number, number] => [each.longitude, each.latitude]);
    for (const spot of Object.values(spots).flatMap((list) => list.slice(0, 3))) {
      const least = Math.min(...all.map((at) => milesBetween(spot.at, at)));
      expect(milesBetween(spot.at, spot.place.at)).toBeCloseTo(least, 9);
      expect(spot.farther).toBeCloseTo(milesBetween(spot.at, [home.longitude, home.latitude]) - least, 9);
      expect(spot.farther).toBeGreaterThanOrEqual(0);
      if (spot.place.isHiPointe) expect(spot.farther).toBe(0);
    }
  });
});

describe('where to advertise', () => {
  it('fills the same area on the map as the homes that are counted', () => {
    for (const farther of [1, 2, 3]) {
      for (const rival of beat(women, farther).slice(0, 6)) {
        const ring = winArea(data, rival.place, farther);
        const all = Object.values(spots).flat();
        const wrong = all.filter((spot) => inside(spot.at, [ring]) !== (spot.place.key === rival.place.key && spot.farther <= farther));
        expect(wrong.length, `${rival.place.name} ${farther}`).toBeLessThanOrEqual(2);
      }
    }
  });

  it('names neighborhoods for every ZIP code listed, and the streets that run through it', () => {
    const rival = beat(women).find((each) => each.place.name === 'Good Day Farm (Central West End)')!;
    const areas = adAreas(data, rival, 2);
    expect(areas.map((area) => area.spend)).toEqual([...areas.map((area) => area.spend)].sort((a, b) => b - a));
    expect(areas.find((area) => area.zip === '63108')!.names).toContain('Central West End');
    expect(areas.find((area) => area.zip === '63113')!.names).toEqual(expect.arrayContaining(['Academy', 'Fountain Park']));
    const ring = winArea(data, rival.place, 2);
    const found = streetsThrough(data, rival, ring);
    const streets = found.map((street) => street.name);
    for (const each of beat(women, 2).slice(0, 7)) {
      const area = winArea(data, each.place, 2);
      for (const street of streetsThrough(data, each, area)) expect(street.along.every((spot) => inside(spot.at, [area])), `${each.place.name} ${street.name}`).toBe(true);
    }
    expect(streets).toContain('Kingshighway Blvd');
    expect(streets).not.toContain('Hampton Ave');
    for (const each of beat(women, 3).slice(0, 8)) for (const area of adAreas(data, each, 3)) expect(area.names.length, `${each.place.name} ${area.zip}`).toBeGreaterThan(0);
  });
});

describe('the store to beat', () => {
  it('is ranked by what the homes near it spend, and never Hi-Pointe', () => {
    const rivals = beat(women);
    expect(rivals.length).toBeGreaterThan(4);
    expect(rivals.map((rival) => rival.spend)).toEqual([...rivals.map((rival) => rival.spend)].sort((a, b) => b - a));
    for (const rival of rivals) {
      expect(rival.place.isHiPointe).toBe(false);
      expect(rival.zips.reduce((sum, zip) => sum + zip.spend, 0)).toBeCloseTo(rival.spend, 4);
    }
    expect(rivals[0]!.place.name).toBe('SWADE (Delmar)');
  });

  it('counts more homes as the distance grows, and never more than people spend', () => {
    const total = (farther: number): number => beat(women, farther).reduce((sum, rival) => sum + rival.spend, 0);
    expect(total(1)).toBeLessThan(total(2));
    expect(total(2)).toBeLessThan(total(3));
    const own = zips.reduce((sum, zip) => sum + groupIds(women).reduce((part, id) => part + zip.spend[id]!.Edibles, 0), 0);
    const nearest = zips.reduce((sum, zip) => {
      const list = spots[zip.zip.zip] ?? [];
      return sum + (groupIds(women).reduce((part, id) => part + zip.spend[id]!.Edibles, 0) * list.filter((spot) => spot.place.isHiPointe).length) / Math.max(1, list.length);
    }, 0);
    expect(total(99) + nearest).toBeCloseTo(own, 2);
  });

  it('adds women and men, and the four ages, back up to everyone', () => {
    const spend = (pick: BuyerPick): number => beat(pick).reduce((sum, rival) => sum + rival.spend, 0);
    expect(spend({ ...everyone, who: 'women' }) + spend({ ...everyone, who: 'men' })).toBeCloseTo(spend(everyone), 2);
    expect(groupIds(everyone)).toHaveLength(8);
    expect(spentIn(zips[0]!, groupIds(everyone))).toBeGreaterThan(0);
  });
});

describe('what it takes to match the store', () => {
  it('lists the same products that cost less there, and brands Hi-Pointe does not carry in that category', async () => {
    const own = new Set((await database.db.prepare("SELECT DISTINCT category || '|' || LOWER(brand) AS brand FROM products WHERE store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1)").all<{ brand: string }>()).results.map((row) => row.brand));
    expect(matches.brands.length).toBeGreaterThan(50);
    for (const brand of matches.brands) {
      expect(own.has(`${brand.category}|${brand.brand.toLowerCase()}`), brand.brand).toBe(false);
      expect(brand.stores).toBeGreaterThan(0);
      expect(brand.lowest).toBeGreaterThan(0);
    }
    const rival = beat(women).find((each) => matchWith(each.place, 'Edibles', matches, fit, groups) !== null)!;
    const match = matchWith(rival.place, 'Edibles', matches, fit, groups)!;
    expect(match.rows[0]).toMatchObject({ name: 'All edibles', own: fit.stores.find((store) => store.isHiPointe)!.shelf.Edibles!.products });
    expect(match.rows.map((row) => row.name)).toContain('Edibles with CBN');
    for (const row of match.prices) expect(row.price - row.theirs).toBeGreaterThan(1);
  });

  it('takes the standing ounce discount off Hi-Pointe’s price before calling a store lower', () => {
    const line = { storeId: 2, category: 'Flower', brand: 'Test', formWeight: 'Whole flower, 28 g', price: 100, theirs: 85 };
    const place = beat(everyone, 3).find((each) => each.place.storeId === 2)!.place;
    expect(matchWith(place, 'Flower', { ...matches, lower: [line] }, fit, groups)!.prices).toEqual([]);
    expect(matchWith(place, 'Flower', { ...matches, lower: [{ ...line, theirs: 70 }] }, fit, groups)!.prices).toEqual([{ product: 'Test, whole flower, 28 g', price: 80, theirs: 70 }]);
  });

  it('has nothing to compare when the menu is not on the site', () => {
    const other = beat(everyone, 3).find((each) => each.place.storeId === null)!;
    expect(matchWith(other.place, 'Flower', matches, fit, groups)).toBeNull();
    expect(placeName(other.place, matches.names)).toContain(other.place.street.replace(/\.$/, ''));
    expect(Object.values(matches.names).some((name) => name.includes('(renamed'))).toBe(false);
  });
});

describe('the project it starts', () => {
  it('is saved for every kind of pick, with its desk laid out', async () => {
    for (const pick of [women, everyone, { who: 'men', age: 'all', category: 'Vape' } as BuyerPick]) {
      for (const rival of beat(pick, 3).slice(0, 5)) {
        const name = placeName(rival.place, matches.names);
        const input = beatProject(pick, rival, name, matchWith(rival.place, pick.category, matches, fit, groups), '3', { areas: adAreas(data, rival, 3), streets: streetsThrough(data, rival, winArea(data, rival.place, 3)).map((street) => street.name) });
        const response = await site.signedIn(token, '/api/projects', write('POST', input));
        expect(response.status, input.title).toBe(201);
        const project = (await response.json()) as Project;
        expect(project.sections).toHaveLength(input.sections.length);
        expect(project.tasks).toHaveLength(input.tasks.length);
        expect(project.panels.map((panel) => panel.kind)).toContain('plan');
      }
    }
  });

  it('is worded for the people picked', () => {
    expect(buyerWords(women)).toBe('women who buy edibles');
    expect(countedWords(women)).toBe('women who use cannabis');
    expect(buyerWords(everyone)).toBe('consumers who buy flower');
    expect(countedWords(everyone)).toBe('consumers');
  });
});
