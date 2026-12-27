import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { HeadToHead, MenuFit, NeedId } from '../src/shared/api';
import { DATASETS } from '../src/worker/ai-context';
import { drinksVerdict, edges, FIT_CATEGORIES, homeOf, lateHours, menuAnswer, needOf, needRows, NEEDS, needsAnswer, needText, rivalsOf, storesText, strongOn, verdicts, winAnswer, worstFirst } from '../web/app/menu-fit';
import { COMPETITOR_VIEWS, MENU_VIEWS } from '../web/app/sections';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let fit: MenuFit;
let matches: HeadToHead[];

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const changed = (change: (copy: MenuFit) => void): MenuFit => {
  const copy = structuredClone(fit);
  change(copy);
  return copy;
};
const kindOf = (from: MenuFit, category: string): string | undefined => verdicts(from).find((verdict) => verdict.category === category)?.kind;

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  const token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  fit = await (await site.signedIn(token, '/api/menu-fit')).json();
  matches = await (await site.signedIn(token, '/api/head-to-head')).json();
});

afterAll(() => database.close());

describe('what the menus hold', () => {
  it('counts each need from the menu itself, at every store', async () => {
    const rules: Record<Exclude<NeedId, 'late'>, string> = {
      ounce: "form = 'Whole flower' AND weight_or_size = '28 g' AND list_cents <= 20000",
      vape: "category = 'Vape' AND list_cents <= 2500",
      preRolls: "category = 'Pre-Rolls'",
      strong: "form = 'Whole flower' AND weight_or_size = '3.5 g' AND thc_unit = '%' AND thc >= 25 AND list_cents <= 3000",
      gram: "category = 'Flower' AND weight_or_size = '1 g'",
      hash: "category = 'Concentrates' AND extract_tier = 'Hash'",
      drinks: "category = 'Edibles' AND form = 'Drink'",
      cbn: "category = 'Edibles' AND product_name LIKE '%CBN%'",
      small: "category = 'Edibles' AND pack_count > 0 AND thc_mg / pack_count <= 2.5",
    };
    for (const [need, rule] of Object.entries(rules)) {
      const { results } = await database.db.prepare(`SELECT store_id AS id, COUNT(*) AS products FROM products WHERE ${rule} GROUP BY store_id`).all<{ id: number; products: number }>();
      for (const store of fit.stores) expect([need, store.name, needOf(store, need as NeedId)]).toEqual([need, store.name, results.find((row) => row.id === store.id)?.products ?? 0]);
    }
    expect(fit.capturedOn).toBe('2026-12-19');
  });

  it('counts a flower strain once however many sizes it comes in', () => {
    expect(homeOf(fit)!.shelf.Flower!.products).toBe(matches[0]!.strains.hiPointe);
  });

  it('counts strains no other store lists from every store’s own list', () => {
    const here = matches.map((match) => new Set(match.strains.onlyHiPointe.map((strain) => strain.toLowerCase())));
    expect(fit.onlyHere.map((strain) => strain.toLowerCase()).sort()).toEqual([...here[0]!].filter((strain) => here.every((list) => list.has(strain))).sort());
  });

  it('adds up the hours after 8 PM, past midnight too', () => {
    expect(lateHours(null)).toBe(0);
    expect(lateHours(['8:00 AM to 8:00 PM', '9:00 AM to 7:45 PM', 'Closed', '8:00 AM to 10:00 PM', '8:00 AM to 12:00 AM', '8:00 AM to 1:00 AM', ''])).toBe(11);
  });

  it('says that the evening figure is hours in a week, not hours in a day', () => {
    expect(NEEDS.find((need) => need.id === 'late')!.name).toBe('Hours open after 8 PM each week');
    expect(needText(lateHours(Array<string>(7).fill('8:00 AM to 12:00 AM')))).toBe('28');
    expect(needText(lateHours(Array<string>(7).fill('9:00 AM to 8:00 PM')))).toBe('0');
  });
});

describe('the answer for the Hi-Pointe menu', () => {
  it('says what to change, worst first, in the order that matters to district sales', () => {
    expect(verdicts(fit).map((verdict) => [verdict.category, verdict.word])).toEqual([
      ['Flower', 'Lower prices'],
      ['Vape', 'Add a low price'],
      ['Pre-Rolls', 'Add more'],
      ['Concentrates', 'Carry fewer'],
      ['Edibles', 'Lower prices'],
    ]);
    expect(menuAnswer(verdicts(fit))).toBe('Add pre-rolls, trim concentrates and lower flower prices.');
  });

  it('shows the two figures behind each word, each with its own name, so no key is needed', () => {
    const proofs = Object.fromEntries(verdicts(fit).map((verdict) => [verdict.category, [verdict.proof.what, ...verdict.proof.bars.map((bar) => `${bar.who} ${bar.text}`)]]));
    expect(proofs.Flower).toEqual(['Proper Cannabis whole flower, 28 g', 'Hi-Pointe $290', 'Kind Goods $199.99']);
    expect(proofs.Vape).toEqual(['Lowest price for a vape', 'Hi-Pointe $32', 'CODES $20']);
    expect(proofs['Pre-Rolls']).toEqual(['Pre-Rolls on the menu', 'Hi-Pointe 58', 'Fewest nearby 179', 'Most nearby 420']);
    expect(proofs.Concentrates).toEqual(['Share of the menu, and share of sales', 'Hi-Pointe’s menu 19%', 'District 1 sales 4.2%']);
    for (const verdict of verdicts(fit)) expect(verdict.proof.bars.filter((bar) => bar.home)).toHaveLength(1);
    expect(verdicts(changed((copy) => (copy.gaps = []))).find((verdict) => verdict.category === 'Flower')!.proof.bars).toEqual([]);
    expect(read('web/app/parts/MenuAnswer.tsx')).not.toContain('fit-key');
  });

  it('names products and prices that are on the menus', async () => {
    const flower = verdicts(fit).find((verdict) => verdict.category === 'Flower')!;
    expect(flower.lines[0]).toEqual({ what: 'Proper Cannabis, whole flower, 28 g', here: '$290', there: '$199.99 at Kind Goods' });
    expect(new Set(flower.lines.map((line) => line.what.split(',')[0])).size).toBe(flower.lines.length);
    expect(flower.note).toContain('20% off an ounce');
    expect(flower.note).toContain('$232');
    const rolls = verdicts(fit).find((verdict) => verdict.category === 'Pre-Rolls')!;
    for (const line of rolls.lines) {
      const { results } = await database.db.prepare("SELECT DISTINCT store_id FROM products WHERE category = 'Pre-Rolls' AND LOWER(brand) = LOWER(?1)").bind(line.what).all<{ store_id: number }>();
      expect([line.what, results.some((row) => row.store_id === homeOf(fit)!.id)]).toEqual([line.what, false]);
      expect(line.there.startsWith(`${results.length === 5 ? 'All' : `${results.length} of`} 5 stores`)).toBe(true);
    }
    const crowded = verdicts(fit).find((verdict) => verdict.category === 'Concentrates')!.lines;
    for (const line of crowded) expect(line.what).toMatch(/^[A-Z].*, [\d.]+ g$/);
    expect(crowded.length).toBeGreaterThan(1);
    expect(new Set(crowded.map((line) => line.what)).size).toBe(crowded.length);
  });

  it('changes when the menu changes', () => {
    const home = (copy: MenuFit) => homeOf(copy)!;
    expect(kindOf(changed((copy) => (home(copy).shelf['Pre-Rolls']!.products = 180)), 'Pre-Rolls')).toBe('price');
    expect(kindOf(changed((copy) => (home(copy).shelf.Concentrates!.products = 30)), 'Concentrates')).toBe('more');
    expect(kindOf(changed((copy) => (home(copy).shelf.Concentrates!.products = 60)), 'Concentrates')).not.toBe('fewer');
    expect(kindOf(changed((copy) => (home(copy).shelf.Vape!.lowest = 22)), 'Vape')).not.toBe('entry');
    expect(kindOf(changed((copy) => (copy.gaps = [])), 'Flower')).toBe('fine');
    const sound = changed((copy) => {
      copy.gaps = [];
      home(copy).shelf['Pre-Rolls']!.products = 180;
      home(copy).shelf.Vape!.lowest = 22;
      home(copy).shelf.Concentrates!.products = 60;
    });
    expect(worstFirst(verdicts(sound))).toEqual([]);
    expect(menuAnswer(verdicts(sound))).toBe('The menu holds up in every category.');
  });

  it('says nothing before a menu is read', () => {
    expect(verdicts(changed((copy) => copy.stores.forEach((store) => (store.hasMenu = false))))).toEqual([]);
    expect(needRows(changed((copy) => copy.stores.forEach((store) => (store.hasMenu = store.isHiPointe))))).toEqual([]);
    expect(drinksVerdict(changed((copy) => copy.stores.forEach((store) => (store.hasMenu = false))))).toBeNull();
  });

  it('says to carry fewer drinks when they fill far more of the menu than they are of sales, and never praises having the most', () => {
    const verdict = drinksVerdict(fit)!;
    expect(verdict.word).toBe('Carry fewer');
    expect(verdict.proof.bars.map((bar) => `${bar.who} ${bar.text}`)).toEqual(['Hi-Pointe’s menu 5.6%', 'U.S. sales 1.2%']);
    expect(verdict.products).toBe(homeOf(fit)!.needs.drinks);
    expect(verdict.lines[0]).toEqual({ what: 'Keef', here: '6', there: '$13 to $50' });
    expect(drinksVerdict(changed((copy) => (copy.drinks = [{ brand: 'Keef', products: 10, lowest: 13, highest: 50 }])))).toBeNull();
    expect(NEEDS.map((need) => need.id)).not.toContain('drinks');
    for (const page of ['parts/MenuAnswer', 'parts/Consumers', 'parts/WhoServes']) expect(read(`web/app/${page}.tsx`)).not.toMatch(/the most of any|Show these off|by the gram/);
  });

  it('names the category in everything that opens under it', () => {
    for (const verdict of verdicts(fit)) {
      expect(`${verdict.title} ${verdict.why}`.toLowerCase(), verdict.category).toContain(verdict.category === 'Edibles' || verdict.category === 'Flower' || verdict.category === 'Vape' ? verdict.category.toLowerCase() : verdict.category.toLowerCase().replace(/s$/, ''));
      expect(verdict.heads.every((head) => head !== '')).toBe(true);
    }
    expect(verdicts(fit).find((verdict) => verdict.category === 'Pre-Rolls')).toMatchObject({ title: 'Pre-Roll brands to add', heads: ['Brand', 'Its other products at Hi-Pointe', 'Its pre-rolls nearby'] });
    expect(read('web/app/styles/menu-fit.css')).toMatch(/\.fit-row\.is-open \{[^}]*border-left: 4px solid var\(--magenta\);/);
  });

});

describe('the answer against the competitors', () => {
  it('sorts each need by who serves it best', () => {
    const standing = Object.fromEntries(needRows(fit).map((row) => [row.id, row.standing]));
    expect(standing).toEqual({ hash: 'lead', vape: 'behind', preRolls: 'behind', strong: 'behind', late: 'behind', ounce: 'behind', cbn: 'behind', gram: 'behind', small: 'open' });
    expect(needsAnswer(needRows(fit))).toBe('Hi-Pointe leads on hash. No store nearby leads on small-dose edibles.');
  });

  it('puts a need on a side only when that store is ahead on it', () => {
    for (const rival of rivalsOf(fit)) {
      const { ours, theirs } = edges(fit, rival.id);
      expect(ours.length).toBeGreaterThan(0);
      expect(ours.length).toBeLessThanOrEqual(3);
      expect(theirs.length).toBeLessThanOrEqual(3);
      for (const edge of ours) expect(edge.own).toBeGreaterThan(edge.theirs);
      for (const edge of theirs) expect(edge.theirs).toBeGreaterThan(edge.own);
    }
    const kind = rivalsOf(fit).find((store) => store.name.startsWith('Kind Goods'))!;
    expect(winAnswer(kind.name, edges(fit, kind.id), matches.find((match) => match.storeId === kind.id))).toMatch(/^Beat Kind Goods on .*\. Close the price gap first\.$/);
    expect(strongOn(fit, kind.id)).toBe('Stronger on pre-rolls');
    expect(edges(fit, homeOf(fit)!.id)).toEqual({ ours: [], theirs: [] });
  });

  it('names stores the way a person would', () => {
    const all = rivalsOf(fit).map((store) => store.name);
    const farms = all.filter((name) => name.startsWith('Good Day Farm'));
    expect(storesText(farms, all)).toBe('both Good Day Farm stores');
    expect(storesText([farms[0]!], all)).toBe(farms[0]);
    expect(storesText([all[0]!, ...farms], all)).toBe('CODES and both Good Day Farm stores');
  });
});

describe('the pages that carry the answers', () => {
  it('open on the answer', () => {
    expect([MENU_VIEWS[0]!.id, COMPETITOR_VIEWS[0]!.id]).toEqual(['what-to-change', 'overview']);
    expect(read('web/app/pages/SectionPage.tsx')).toMatch(/default:\s*return home === undefined \? [^:]+ : <MenuAnswer store=\{home\} path=\{path\} \/>;/);
    const store = read('web/app/pages/StorePage.tsx');
    expect(store.indexOf('title="How to beat them"')).toBeLessThan(store.indexOf('title="Beside Hi-Pointe"'));
    expect(store).not.toMatch(/fact-tiles|Products by category/);
    expect(read('web/app/pages/CompetitorsOverview.tsx')).not.toMatch(/CompareTable|PriceSplit/);
    for (const part of ['MenuAnswer', 'WhoServes', 'BeatThem']) {
      const text = read(`web/app/parts/${part}.tsx`);
      expect(text.indexOf('<h2>'), part).toBeLessThan(text.indexOf('<Exportable'));
    }
  });

  it('opens at most four lines under any category', () => {
    expect(FIT_CATEGORIES).toHaveLength(5);
    for (const verdict of verdicts(fit)) expect(verdict.lines.length).toBeLessThanOrEqual(4);
  });

  it('gives the AI the same answers', async () => {
    const dataset = DATASETS.find((each) => each.name === 'menu-fit')!;
    expect(JSON.parse(await dataset.read({ db: database.db, session: { accountId: 1 } as never, now: 0, words: [] }))).toEqual(fit);
  });
});

describe('prices that are lower nearby', () => {
  it('keeps only the lowest nearby price for each product, with every store that has it', () => {
    const lower = matches.flatMap((match) => match.lowerPriced.map((row) => ({ ...row, store: match.name })));
    expect(fit.gaps.length).toBeGreaterThan(20);
    for (const gap of fit.gaps) {
      const same = lower.filter((row) => row.category === gap.category && row.brand === gap.brand && row.formWeight === gap.formWeight && row.list.hiPointe === gap.price);
      const least = Math.min(...same.map((row) => row.list.competitor));
      expect([gap.brand, gap.formWeight, gap.lowest, [...gap.lowestAt].sort()]).toEqual([gap.brand, gap.formWeight, least, same.filter((row) => row.list.competitor === least).map((row) => row.store).sort()]);
    }
  });
});
