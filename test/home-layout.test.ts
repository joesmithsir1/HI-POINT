import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { DealsReport, StoreDeals } from '../src/shared/api';
import { leaders, leads, menuShare, priceList } from '../web/app/deals';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

function store(name: string, onPromotion: number, listed: number, deepest: number, carried: number): StoreDeals {
  return {
    store: name,
    milesFromHiPointe: 1,
    singleItemsOnPromotion: onPromotion,
    productsListed: listed,
    productsOnPromotion: onPromotion,
    productsOnOtherSale: null,
    menuAsOf: null,
    deepestPercentOff: deepest,
    alsoAtHiPointe: carried,
    deals: [],
  };
}

function reportOf(stores: StoreDeals[]): DealsReport {
  return { capturedOn: '2026-12-19', stores, hiPointe: null, largest: [], carried: [], carriedTotal: 0 };
}

describe('who leads today', () => {
  const report = reportOf([store('First', 100, 1000, 50, 2), store('Second', 60, 100, 30, 9), store('Third', 20, 400, 50, 0)]);

  it('names the store with the most products on promotion, the largest share of its menu, and the most items Hi-Pointe also carries', () => {
    expect(leaders(report)).toEqual([
      { measure: 'Most products on promotion', store: 'First', figure: '100 products' },
      { measure: 'Largest share of its menu on promotion', store: 'Second', figure: '60% of its menu' },
      { measure: 'Most promoted items Hi-Pointe also carries', store: 'Second', figure: '9 single items' },
    ]);
  });

  it('names no leader for a measure where every store is at zero', () => {
    expect(leaders(reportOf([store('First', 0, 100, 0, 0), store('Second', 0, 50, 0, 0)]))).toEqual([]);
    expect(leaders(reportOf([store('First', 4, 100, 25, 0)])).map((leader) => leader.measure)).toEqual([
      'Most products on promotion',
      'Largest share of its menu on promotion',
    ]);
  });

  it('marks every store tied for the lead, and none at zero', () => {
    const deepest = (each: StoreDeals): number => each.deepestPercentOff;
    expect(report.stores.map((each) => leads(report, each, deepest))).toEqual([true, false, true]);
    const carried = (each: StoreDeals): number => each.alsoAtHiPointe;
    expect(report.stores.map((each) => leads(report, each, carried))).toEqual([false, true, false]);
    const none = reportOf([store('First', 0, 10, 0, 0)]);
    expect(leads(none, none.stores[0]!, carried)).toBe(false);
  });

  it('gives a share of the menu as a whole percent, and zero for an empty menu', () => {
    expect(menuShare(369, 817)).toBe(45);
    expect(menuShare(1, 3)).toBe(33);
    expect(menuShare(5, 0)).toBe(0);
  });

  it('shows every Hi-Pointe price point, or the lowest and highest with the count, never one figure standing for several', () => {
    const money = (amount: number): string => `$${amount.toFixed(2)}`;
    expect(priceList([], money, 'Not on promotion')).toBe('Not on promotion');
    expect(priceList([25], money, '')).toBe('$25.00');
    expect(priceList([20, 25, 30], money, '')).toBe('$20.00, $25.00, $30.00');
    expect(priceList([20, 25, 30, 45], money, '')).toBe('$20.00 to $45.00, 4 prices');
  });
});

describe('the Home page layout', () => {
  const home = read('web/app/pages/Home.tsx');
  const main = read('web/app/main.tsx');
  const shell = read('web/app/styles/shell.css');
  const css = read('web/app/styles/home.css');

  it('puts the first moves and the due dates first, then the wide workspace panel, then the calendar and the news, and leaves the promotions and menu changes to Competitors', () => {
    expect(home).toMatch(/<NextMoves \/>\s*<Alerts \/>\s*<HomeWorkspace today=\{today\} \/>\s*<Calendar key=\{today\} today=\{today\} \/>\s*<News \/>\s*<\/div>/);
    for (const page of ['Home', 'PhoneHome']) expect(read(`web/app/pages/${page}.tsx`)).not.toMatch(/<Deals|<MenuChanges/);
    expect(read('web/app/pages/SectionPage.tsx')).toMatch(/view\?\.id === 'promotions' && <Deals \/>\}\s*\{view\?\.id === 'menu-changes' && <MenuChanges \/>\}/);
    expect(home).not.toMatch(/home-top|SiteStatus|LINK_GROUPS/);
    expect(css).not.toMatch(/\.home-top/);
  });

  it('puts the promotions slideshow, the site status and the links in the margin on Home only', () => {
    expect(main).toMatch(/route\.section\.id === 'home' \? \(\s*<>\s*<PromoSlides \/>\s*<SiteStatus \/>\s*<HomeLinks \/>\s*<\/>/);
    for (const part of ['PromoSlides', 'SiteStatus', 'HomeLinks']) expect(read(`web/app/parts/${part}.tsx`)).toMatch(/class="plate [a-z-]+ rail-late"/);
  });

  it('keeps the margin statistics above the page and the Home panels below it on a narrow screen', () => {
    expect(shell).toMatch(/\.rail \{\s*display: contents;\s*\}\s*\.rail > \* \{\s*order: -1;[^}]*\}\s*\.rail > \.rail-late \{\s*order: 2;\s*\}/);
    expect(shell).toMatch(/\.rail > \*,\s*\.rail > \.rail-late \{\s*order: 0;\s*\}/);
    expect(shell).toMatch(/\.rail:has\(\.strain-panel\),\s*\.rail:has\(\.home-status\) \{\s*position: static;\s*max-height: none;/);
  });

  it('shows the projects in use and the open to-dos, with no row of counts, and opens a project in the workspace window', () => {
    const panel = read('web/app/parts/HomeWorkspace.tsx');
    expect(panel).not.toContain('<dl');
    for (const title of ['Projects and events in use', 'To-dos open']) expect(panel).toContain(`<h3>${title}</h3>`);
    expect(panel).not.toContain('<h3>Reminders due</h3>');
    expect(read('web/app/parts/News.tsx')).toContain('const SHOWN_AT_FIRST = 3;');
    expect(read('web/app/parts/Alerts.tsx')).toContain('const ALERTS_SHOWN = 3;');
    expect(panel).toMatch(/openWorkspaceWindow\(`\/workspace\/projects\/\$\{project\.id\}`\)/);
    expect(read('web/app/workspace-window.ts')).toMatch(/openWorkspaceWindow\(path = '\/workspace'\): void \{\s*if \(isPhone\(\)\) return navigate\(path\);\s*const opened = open\(path, WORKSPACE_WINDOW/);
  });
});

describe('the promotions section and slideshow', () => {
  const deals = read('web/app/parts/Deals.tsx');
  const slides = read('web/app/parts/PromoSlides.tsx');

  it('reads the promotions once for both the section and the slideshow', () => {
    const store = read('web/app/deals-store.ts');
    expect(store).toMatch(/if \(!asked\) \{\s*asked = true;/);
    expect(store).toMatch(/if \(result\.data === null\) asked = false;/);
    expect(deals).toMatch(/const report = useDeals\(\);/);
    expect(slides).toMatch(/const report = useDeals\(\);/);
    expect(deals).not.toMatch(/api</);
  });

  it('opens on the products Hi-Pointe also carries, with the largest discounts and each competitor one press away', () => {
    expect(deals).toMatch(/useState<DealView>\('carried'\)/);
    expect(deals).toMatch(/\['carried', 'Products Hi-Pointe also carries'\],\s*\['largest', 'Largest discounts'\],\s*\['stores', 'By competitor'\]/);
    expect(deals).toMatch(/<Standing report=\{report\} \/>\s*<div class="segmented deals-views"/);
  });

  it('keeps list price beside list price and promotional price beside promotional price', () => {
    expect(deals).toMatch(/<th scope="col">Competitor list price<\/th>\s*<th scope="col">Competitor promotional price<\/th>\s*<th scope="col">Hi-Pointe list price, same brand, form and weight<\/th>\s*<th scope="col">Hi-Pointe promotional price<\/th>/);
    expect(deals).toMatch(/priceList\(deal\.hiPointeListPrices, money, 'Not listed'\)/);
    expect(deals).toMatch(/priceList\(deal\.hiPointePromoPrices, money, 'Not on promotion'\)/);
    expect(deals).not.toMatch(/median|average|Math\.min|Math\.max/i);
  });

  it('holds a slide while the pointer or keyboard is on it and does nothing with fewer than two', () => {
    expect(slides).toMatch(/if \(held \|\| slides\.length < 2\) return;/);
    expect(slides).toMatch(/onMouseEnter=\{\(\) => setHeld\(true\)\}/);
    expect(slides).toMatch(/onFocusIn=\{\(\) => setHeld\(true\)\}/);
    expect(slides).toMatch(/if \(deal === undefined\) return null;/);
    expect(slides).toMatch(/href="\/competitors\/promotions"/);
    expect(read('web/app/styles/home.css')).toMatch(/\.promo-slides \{\s*display: none;[^}]*\}\s*@media \(min-width: 1100px\) \{\s*\.promo-slides \{\s*display: block;/);
  });
});

describe('the folding left panel', () => {
  const shell = read('web/app/Shell.tsx');
  const css = read('web/app/styles/shell.css');

  it('remembers on this device whether the panel is narrow', () => {
    expect(shell).toMatch(/const NAV_KEY = 'hp-nav';/);
    expect(shell).toMatch(/localStorage\.getItem\(NAV_KEY\) === 'narrow'/);
    expect(shell).toMatch(/localStorage\.setItem\(NAV_KEY, next \? 'narrow' : 'wide'\)/);
    expect(shell).toMatch(/<nav class="tabs" aria-label="Sections" data-fold=\{narrow \? 'narrow' : 'wide'\}>/);
  });

  it('says what the fold button does, in both states, and names each tab on hover when the names are hidden', () => {
    expect(shell).toMatch(/aria-expanded=\{!narrow\}/);
    expect(shell).toMatch(/data-hint=\{narrow \? 'Widens this panel to show the tab names' : 'Shrinks this panel to icons only'\}/);
    expect(shell).toMatch(/hint=\{narrow \? section\.label : undefined\}/);
  });

  it('narrows the panel to icons and keeps the tab names for screen readers', () => {
    expect(css).toMatch(/\.tabs\[data-fold='narrow'\] \{\s*width: 64px;\s*\}/);
    expect(css).toMatch(/\.tabs\[data-fold='narrow'\] \.tab-label \{\s*position: absolute;\s*width: 1px;\s*height: 1px;\s*overflow: hidden;\s*clip-path: inset\(50%\);/);
    expect(css).not.toMatch(/\.tabs\[data-fold='narrow'\] \.tab-label \{[^}]*display: none/);
    expect(css).not.toContain('data-nav');
  });
});
