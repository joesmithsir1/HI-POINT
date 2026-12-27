import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { CityEvent, DealsReport, StoreDeals } from '../src/shared/api';
import { eventsAhead } from '../web/app/ahead';
import { MENU_LINK, STATE_LINKS } from '../web/app/links';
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

  it('holds the store sign and greeting, the week ahead, the news and the last projects, and none of the work', () => {
    expect(home).toMatch(/<\/section>\s*<\/div>\s*\{promos && <TodaysPromotions [^\n]*\s*<WeekAhead today=\{today\} \/>\s*<div class="home-cards">\s*<NewsCard [^>]*open=\{reading\} [\s\S]*?<LeftOff today=\{today\} \/>\s*<\/div>\s*\{reading && \(/);
    expect(home).toContain('const [reading, setReading] = useState(false);');
    for (const page of ['Home', 'PhoneHome']) expect(read(`web/app/pages/${page}.tsx`)).not.toMatch(/<(?:Deals|MenuChanges|NextMoves|Alerts|Calendar|SiteStatus|Workspace)\b/);
    expect(read('web/app/pages/SectionPage.tsx')).toMatch(/case 'menu-changes':\s*return <MenuChanges \/>;/);
    expect(read('web/app/pages/SectionPage.tsx')).toContain("{view?.id === 'promotions' && <Deals />}");
    expect(css).not.toMatch(/\.home-top|\.home-workspace|\.promo-slide/);
  });

  it('keeps the calendar and the first moves in the workspace, on a laptop and on a phone', () => {
    const desk = read('web/app/pages/DeskPage.tsx');
    expect(desk).toContain('<NextMoves />');
    expect(read('web/app/parts/WorkspaceDrawers.tsx')).toMatch(/<Calendar /);
  });

  it('has a store menu button beside the name in the top bar, and the state’s pages on Regulations', () => {
    expect(main).toContain("rail={route.kind === 'section' && route.section.id === 'hi-pointe' ? <CultivationStrains /> : undefined}");
    expect(read('web/app/Shell.tsx')).toMatch(/<MenuButton class="button masthead-menu" label="Hi-Pointe menu" \/>\s*\{session !== null && \(\s*<p class="name-frame">/);
    expect(read('web/app/parts/PhonePage.tsx')).toMatch(/<MenuButton class="phone-name phone-menu" label="Menu" \/>\s*<Link class="phone-name"/);
    expect(read('web/app/parts/MenuButton.tsx')).toMatch(/href=\{MENU_LINK\.href\} target="_blank" rel="noopener noreferrer" data-hint="/);
    for (const page of ['Home', 'PhoneHome']) expect(read(`web/app/pages/${page}.tsx`)).not.toContain('OutLinks');
    expect(read('web/app/pages/RegulationsPage.tsx')).toMatch(/<\/form>\s*<OutLinks links=\{STATE_LINKS\} \/>/);
    expect([MENU_LINK, ...STATE_LINKS].map((link) => link.href)).toEqual([
      'https://hi-pointecannabis.com/shop/',
      'https://health.mo.gov/safety/cannabis',
      'https://health.mo.gov/business-professionals/cannabis-regulation/rules-and-law',
    ]);
  });

  it('keeps the site status in Settings', () => {
    expect(read('web/app/parts/SidePanel.tsx')).toMatch(/<SiteStatus \/>/);
  });

  it('keeps the margin statistics above the page on a narrow screen', () => {
    expect(shell).toMatch(/\.rail \{\s*display: contents;\s*\}\s*\.rail > \* \{\s*order: -1;[^}]*\}/);
    expect(shell).toMatch(/\.rail > \* \{\s*order: 0;\s*\}/);
    expect(shell).toMatch(/\.rail:has\(\.strain-panel\) \{\s*position: static;\s*max-height: none;/);
  });
});

describe('what Home shows ahead', () => {
  const event = (key: string, startsOn: string, extra: Partial<CityEvent> = {}): CityEvent => ({ key, name: key, place: 'Place', startsOn, endsOn: startsOn, nearStore: true, ...extra }) as CityEvent;

  it('names the next three near the store, soonest first, without past ones, far ones or long runs', () => {
    const rows = eventsAhead([event('d', '2027-01-09'), event('past', '2026-12-23'), event('far', '2026-12-25', { nearStore: false }), event('long', '2026-12-25', { endsOn: '2027-03-01' }), event('b', '2026-12-27'), event('a', '2026-12-24'), event('c', '2026-12-28')], '2026-12-24');
    expect(rows.map((row) => row.key)).toEqual(['a', 'b', 'c']);
  });
});

describe('one part of a long page at a time', () => {
  it('is what a laptop shows where a page says so, and a phone keeps its screens', () => {
    const screens = read('web/app/parts/Screens.tsx');
    expect(screens).toContain('if (!phone && parts !== true) return <>{children}</>;');
    expect(screens).toContain('const shown = screens.find((screen) => screen.props.id === part) ?? screens[0];');
    for (const page of ['pages/StorePage', 'pages/BestTargetsPage', 'pages/CustomerGroupsPage', 'parts/SideBySide']) expect(read(`web/app/${page}.tsx`), page).toMatch(/<Screens parts\b/);
  });
});

describe('the promotions section', () => {
  const deals = read('web/app/parts/Deals.tsx');

  it('reads the promotions once and keeps them', () => {
    const store = read('web/app/deals-store.ts');
    expect(store).toMatch(/if \(!asked\) \{\s*asked = true;/);
    expect(store).toMatch(/if \(result\.data === null\) asked = false;/);
    expect(deals).toMatch(/const report = useDeals\(\);/);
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
