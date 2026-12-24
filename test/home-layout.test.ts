import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { DealsReport, StoreDeals } from '../src/shared/api';
import { menuShare, priceList, promotionAnswer, saleShares } from '../web/app/deals';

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
    noSaleAtHiPointe: 0,
    lowerThanHiPointeSale: 0,
    deals: [],
  };
}

function reportOf(stores: StoreDeals[]): DealsReport {
  return { capturedOn: '2026-12-19', stores, hiPointe: null, largest: [], carried: [], carriedTotal: 0 };
}

describe('what the promotions page opens with', () => {
  const carried = (id: number, brand: string, sale: number[], category = 'Vape'): DealsReport['carried'][number] => ({
    id, store: 'First', category, brand, productName: `${brand} ${id}`, formWeight: '1 g', listPrice: 40, promoPrice: 20, percentOff: 50, outTheDoorAdultUse: 25, outTheDoorMedical: 22, hiPointeProducts: 1, hiPointeListPrices: [40], hiPointePromoPrices: sale,
  });
  const report: DealsReport = {
    ...reportOf([{ ...store('First', 100, 1000, 50, 9), noSaleAtHiPointe: 5, lowerThanHiPointeSale: 2 }, { ...store('Second', 60, 100, 30, 3), noSaleAtHiPointe: 1, lowerThanHiPointeSale: 1, productsOnOtherSale: 10 }]),
    hiPointe: { productsListed: 200, productsOnPromotion: 20, productsOnOtherSale: 40, menuAsOf: '2026-12-19' },
    carried: [carried(1, 'A', [30]), carried(2, 'B', []), carried(3, 'B', []), carried(4, 'B', [], 'Flower'), carried(5, 'C', []), carried(6, 'D', [])],
    carriedTotal: 12,
  };

  it('counts the promotions with no sale price here and the lower sale prices, and names three to answer first', () => {
    const answer = promotionAnswer(report);
    expect(answer.text).toBe('6 competitor promotions are on products Hi-Pointe sells with no sale price.');
    expect(answer.proof).toBe('That is out of 12 on products Hi-Pointe sells. On 3 others, both stores have a sale price and the competitor’s is lower.');
    expect(answer.first.map((deal) => deal.id)).toEqual([2, 4, 5]);
  });

  it('says so when every one is answered, and when none is shared', () => {
    expect(promotionAnswer({ ...report, stores: [{ ...store('First', 9, 10, 50, 9), lowerThanHiPointeSale: 2 }], carried: [] })).toEqual({ text: 'Hi-Pointe has a sale price on every product it shares with a competitor promotion.', proof: 'On 2 of them the competitor’s sale price is lower.', first: [] });
    expect(promotionAnswer(reportOf([store('First', 9, 10, 50, 0)])).text).toBe('No competitor promotion is on a product Hi-Pointe sells.');
  });

  it('ranks every store by the share of its menu with a sale price, marked as a promotion or not', () => {
    expect(saleShares(report).map((row) => [row.store, row.onSale, row.share, row.isHiPointe])).toEqual([
      ['Second', 70, 70, false],
      ['Hi-Pointe Cannabis', 60, 30, true],
      ['First', 100, 10, false],
    ]);
  });

  it('gives a share of the menu as a whole percent, and zero for an empty menu', () => {
    expect(menuShare(369, 817)).toBe(45);
    expect(menuShare(1, 3)).toBe(33);
    expect(menuShare(5, 0)).toBe(0);
  });

  it('shows every Hi-Pointe price point, or the lowest and highest with the count, never one figure standing for several', () => {
    const money = (amount: number): string => `$${amount.toFixed(2)}`;
    expect(priceList([], money, 'No sale price')).toBe('No sale price');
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

  it('opens on the answer, with each competitor and the longer lists one press away', () => {
    const page = deals.slice(deals.indexOf('export function Deals()'));
    expect(page.indexOf('answer.text')).toBeLessThan(page.indexOf('answer.first.map'));
    expect(page.indexOf('answer.first.map')).toBeLessThan(page.indexOf('<Shares report={report} />'));
    expect(page).toMatch(/<More title="[^"]+">\s*<Carried report=\{report\} \/>\s*<\/More>\s*<More title="[^"]+">\s*<Largest report=\{report\} \/>/);
    expect(deals).toMatch(/open === row\.store && \(\s*<div class="voices-open">\s*<StoreDealsTable/);
  });

  it('keeps list price beside list price and promotional price beside promotional price', () => {
    expect(deals).toMatch(/<th scope="col">Competitor list price<\/th>\s*<th scope="col">Competitor promotional price<\/th>\s*<th scope="col">Hi-Pointe list price, same brand, form and weight<\/th>\s*<th scope="col">Hi-Pointe sale price<\/th>/);
    expect(deals).toMatch(/priceList\(deal\.hiPointeListPrices, money, 'Not listed'\)/);
    expect(deals).toMatch(/priceList\(deal\.hiPointePromoPrices, money, 'No sale price'\)/);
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
