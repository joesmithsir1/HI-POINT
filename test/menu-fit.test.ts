import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { HeadToHead, MenuFit, NeedId } from '../src/shared/api';
import { DATASETS } from '../src/worker/ai-context';
import { drinksVerdict, edges, FIT_CATEGORIES, homeOf, lateHours, menuAnswer, needOf, needRows, NEEDS, needsAnswer, needText, rivalsOf, storesText, strongOn, verdicts, winAnswer, worstFirst } from '../web/app/menu-fit';
import { COMPETITOR_VIEWS, MENU_VIEWS } from '../web/app/sections';
import { storeOunces } from '../web/app/ounces';
import { sideBySide, sideGroups, standingOf } from '../web/app/what-sells';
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
      ounce: "form = 'Whole flower' AND weight_or_size = '28 g' AND list_cents * CASE store_id WHEN 1 THEN 0.8 ELSE 1 END <= 20000",
      vape: "category = 'Vape' AND form LIKE 'Cartridges%' AND weight_or_size = '1 g' AND list_cents <= 4000",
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
      ['Flower', 'Show the discount'],
      ['Vape', 'Swap the brands'],
      ['Pre-Rolls', 'Swap the brands'],
      ['Concentrates', 'Carry fewer'],
      ['Edibles', 'Carry fewer'],
    ]);
    expect(menuAnswer([...verdicts(fit), drinksVerdict(fit)!])).toBe('Show flower prices after the discount. Trim edibles, concentrates and drinks.');
  });

  it('shows the two figures behind each word, each with its own name, so no key is needed', () => {
    const proofs = Object.fromEntries(verdicts(fit).map((verdict) => [verdict.category, [verdict.proof.what, ...verdict.proof.bars.map((bar) => `${bar.who} ${bar.text}`)]]));
    expect(proofs.Flower).toEqual(['Ounces at $150 or less, after Hi-Pointe’s 20% off', 'Hi-Pointe 28', 'Good Day Farm (Central West End) 12']);
    expect(proofs.Vape).toEqual(['Share of the menu, and share of sales', 'Hi-Pointe’s menu 20%', 'District 1 sales 20%']);
    expect(proofs['Pre-Rolls']).toEqual(['Share of the menu, and share of sales', 'Hi-Pointe’s menu 12%', 'District 1 sales 14%']);
    expect(proofs.Concentrates).toEqual(['Share of the menu, and share of sales', 'Hi-Pointe’s menu 19%', 'District 1 sales 4.2%']);
    expect(proofs.Edibles).toEqual(['Share of the menu, and share of sales', 'Hi-Pointe’s menu 34%', 'District 1 sales 12%']);
    expect(read('web/app/parts/MenuAnswer.tsx')).not.toContain('fit-key');
  });

  it('names products and prices that are on the menus', async () => {
    const flower = verdicts(fit).find((verdict) => verdict.category === 'Flower')!;
    expect(flower.lines.map((line) => [line.what, line.here, line.there])).toEqual([
      ['Hi-Pointe Cannabis', '28 of 77', '$96 to $296'],
      ['Good Day Farm (Central West End)', '12 of 66', '$149 to $219'],
      ['Kind Goods (Hampton Avenue)', '11 of 61', '$112.49 to $249.99'],
      ['CODES (Hampton Avenue)', '9 of 52', '$149 to $219'],
      ['Good Day Farm (Clayton)', '6 of 45', '$149 to $219'],
      ['Key Missouri (Richmond Heights)', '1 of 10', '$149 to $220'],
    ]);
    expect(flower.why).toBe('Hi-Pointe has 77 ounces of whole flower, from $96 to $296 after 20% off. 28 are $150 or less, more than any nearby store. 26 of those 28 are Lush Gardens. The menu shows them before the discount, from $120 to $370.');
    const rolls = verdicts(fit).find((verdict) => verdict.category === 'Pre-Rolls')!;
    expect(rolls.lines[0]).toEqual({ what: 'Sinse Cannabis', here: '7 of the top 10, $11.73 to $12.17', there: 'CODES, Kind Goods, both Good Day Farm stores and Key Missouri' });
    expect(verdicts(fit).find((verdict) => verdict.category === 'Concentrates')!.lines[2]).toEqual({ what: 'Hash, 1 g', here: '14, $30 to $70', there: '0 to 3' });
  });

  it('matches every ounce on the menus', async () => {
    const { results } = await database.db
      .prepare("SELECT store_id AS id, SUM(cents <= 15000) AS low, SUM(cents > 15000 AND cents <= 20000) AS middle, SUM(cents > 20000) AS high FROM (SELECT store_id, list_cents * CASE WHEN store_id = 1 THEN 0.8 ELSE 1 END AS cents FROM products WHERE form = 'Whole flower' AND weight_or_size = '28 g') GROUP BY store_id")
      .all<{ id: number; low: number; middle: number; high: number }>();
    expect(results.length).toBe(6);
    for (const row of storeOunces(fit)) expect([row.store.id, ...row.bands]).toEqual(Object.values(results.find((each) => each.id === row.store.id)!));
  });

  it('never compares two types, extracts or sizes with each other', async () => {
    const { results } = await database.db.prepare("SELECT store_id AS id, form, extract_tier AS tier, weight_or_size AS size, MIN(list_cents) / 100.0 AS lowest FROM products WHERE category = 'Vape' AND weight_agrees = 1 AND COALESCE(pack_count, 1) = 1 GROUP BY 1, 2, 3, 4").all<{ id: number; form: string; tier: string; size: string; lowest: number }>();
    const rows = sideBySide(fit, 'Vape');
    expect(new Set(rows.map((row) => row.detail)).size).toBeGreaterThan(3);
    expect(rows.map((row) => row.size)).toEqual(expect.arrayContaining(['0.5 g', '1 g', '2 g']));
    for (const row of rows) {
      const same = results.filter((each) => each.form.startsWith(row.type) && each.tier.toLowerCase() === row.detail && each.size === row.size);
      expect(row.own?.lowest ?? null).toBe(same.find((each) => each.id === 1)?.lowest ?? null);
      expect(row.lowest).toBe(Math.min(...same.filter((each) => each.id !== 1).map((each) => each.lowest)));
      expect(row.leads).toBe(row.own !== null && row.own.lowest < row.lowest);
    }
    expect(rows.find((row) => row.type === 'Cartridges' && row.detail === 'distillate' && row.size === '1 g')).toMatchObject({ own: { lowest: 32 }, lowest: 35, leads: true });
    const flower = sideBySide(fit, 'Flower');
    expect(new Set(flower.map((row) => row.type))).toEqual(new Set(['Whole flower', 'Small buds', 'Ground / shake', 'Infused flower']));
    expect(flower.find((row) => row.type === 'Whole flower' && row.size === '14 g')!.own!.lowest).toBe(72);
  });

  it('marks each size by where Hi-Pointe starts, in groups that open one at a time', () => {
    const groups = sideGroups(sideBySide(fit, 'Vape'));
    expect(groups.map((group) => group.type)).toEqual(['Cartridges', 'All-in-ones']);
    const carts = Object.fromEntries(groups[0]!.rows.map((row) => [`${row.size} ${row.detail}`, standingOf(row)]));
    expect(carts).toMatchObject({ '1 g distillate': 'lower', '0.5 g distillate': 'none', '1 g live resin': 'higher' });
    expect(sideGroups(sideBySide(fit, 'Flower')).find((group) => group.type === 'Whole flower')!.rows.filter((row) => row.near.length === 0).every((row) => standingOf(row) === 'same')).toBe(true);
    expect(groups.flatMap((group) => group.rows)).toHaveLength(sideBySide(fit, 'Vape').length);
  });

  it('keeps packs apart from singles, and leaves out a product listed with two sizes', () => {
    const pack = (row: { size: string }): boolean => row.size.endsWith('-pack');
    for (const row of fit.kinds.filter((each) => each.category === 'Pre-Rolls')) if (/^(Singles|Blunts)/.test(row.kind)) expect([row.kind, row.size, pack(row)]).toEqual([row.kind, row.size, false]);
    expect(fit.kinds.filter((row) => row.kind.startsWith('Blunt packs')).every(pack)).toBe(true);
    const threes = fit.kinds.filter((row) => row.kind === 'Multi-packs, infused' && row.size.startsWith('3 g')).map((row) => row.size);
    expect(new Set(threes)).toEqual(new Set(['3 g, 3-pack', '3 g, 5-pack', '3 g, 6-pack']));
    expect(fit.kinds.filter((row) => row.category === 'Vape' && pack(row)).length).toBeGreaterThan(0);
    for (const row of [...sideBySide(fit, 'Vape'), ...sideBySide(fit, 'Concentrates')]) expect(row.size).not.toContain('not confirmed');
    const half = sideBySide(fit, 'Vape').find((row) => row.type === 'Cartridges' && row.detail === 'distillate' && row.size === '0.5 g')!;
    expect([half.own, half.lowest]).toEqual([null, 20]);
  });

  it('changes when the menu changes', () => {
    const home = (copy: MenuFit) => homeOf(copy)!;
    expect(kindOf(changed((copy) => (home(copy).shelf['Pre-Rolls']!.products = 30)), 'Pre-Rolls')).toBe('more');
    expect(kindOf(changed((copy) => (home(copy).shelf.Concentrates!.products = 25)), 'Concentrates')).not.toBe('fewer');
    expect(kindOf(changed((copy) => (home(copy).shelf.Edibles!.products = 50)), 'Edibles')).not.toBe('fewer');
    expect(kindOf(changed((copy) => (copy.bulk = [])), 'Flower')).not.toBe('show');
    const sound = changed((copy) => {
      copy.gaps = [];
      copy.bulk = [];
      copy.missing = [];
      copy.best = [];
      copy.kinds = [];
      home(copy).shelf.Edibles!.products = 45;
      home(copy).shelf.Concentrates!.products = 20;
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
    expect(verdict.proof.bars.map((bar) => `${bar.who} ${bar.text}`)).toEqual(['Hi-Pointe’s menu 5.6%', 'Missouri sales 0.6%']);
    expect(verdict.products).toBe(homeOf(fit)!.needs.drinks);
    expect(verdict.lines[0]).toEqual({ what: 'Keef', here: '6', there: '$13 to $50' });
    expect(drinksVerdict(changed((copy) => (copy.drinks = [{ brand: 'Keef', products: 5, lowest: 13, highest: 50 }])))).toBeNull();
    expect(NEEDS.map((need) => need.id)).not.toContain('drinks');
    for (const page of ['parts/MenuAnswer', 'parts/Consumers', 'parts/WhoServes']) expect(read(`web/app/${page}.tsx`)).not.toMatch(/the most of any|Show these off|by the gram/);
  });

  it('names the category in everything that opens under it', () => {
    for (const verdict of verdicts(fit)) {
      expect(`${verdict.title} ${verdict.why}`.toLowerCase(), verdict.category).toContain(verdict.category === 'Edibles' || verdict.category === 'Flower' || verdict.category === 'Vape' ? verdict.category.toLowerCase() : verdict.category.toLowerCase().replace(/s$/, ''));
      expect(verdict.heads.every((head) => head !== '')).toBe(true);
    }
    expect(verdicts(fit).find((verdict) => verdict.category === 'Pre-Rolls')).toMatchObject({ heads: ['Brand', 'Its best sellers, and average price', 'Nearby stores that carry it'] });
    expect(read('web/app/styles/menu-fit.css')).toMatch(/\.fit-row\.is-open \{[^}]*border-left: 4px solid var\(--magenta\);/);
  });

});

describe('the answer against the competitors', () => {
  it('sorts each need by who serves it best', () => {
    const standing = Object.fromEntries(needRows(fit).map((row) => [row.id, row.standing]));
    expect(standing).toEqual({ hash: 'lead', vape: 'behind', preRolls: 'behind', strong: 'behind', late: 'behind', ounce: 'behind', cbn: 'behind', gram: 'behind', small: 'open' });
    expect(needsAnswer(needRows(fit))).toBe('Hi-Pointe leads on hash. No nearby store has many small-dose edibles.');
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
    expect(winAnswer(kind.name, edges(fit, kind.id), matches.find((match) => match.storeId === kind.id))).toMatch(/^Beat Kind Goods on .*\. Kind Goods charges less for most products both stores sell\.$/);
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
    expect(store.indexOf('title="How to beat them"')).toBeLessThan(store.indexOf('title="Same products"'));
    expect(store).not.toMatch(/fact-tiles|Products by category/);
    expect(read('web/app/pages/CompetitorsOverview.tsx')).not.toMatch(/CompareTable|PriceSplit/);
    for (const part of ['MenuAnswer', 'WhoServes', 'BeatThem']) {
      const text = read(`web/app/parts/${part}.tsx`);
      expect(text.indexOf('<h2>'), part).toBeLessThan(text.indexOf('<Exportable'));
    }
  });

  it('opens at most four lines under any category, or one a store', () => {
    expect(FIT_CATEGORIES).toHaveLength(5);
    for (const verdict of verdicts(fit)) expect(verdict.lines.length).toBeLessThanOrEqual(verdict.kind === 'show' ? fit.stores.length : 4);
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
