import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { StoreSummary } from '../../../src/shared/api';
import { longDate } from '../dates';
import { count, percentOf, rate } from '../format';
import { DEALS_HASH, DEALS_SCREEN } from '../house-promotions';
import { useHousePromotions } from '../house-promotions-store';
import { useCultivationStrains } from '../competitors-store';
import { withTransition } from '../motion';
import { usePhone } from '../phone';
import { CompanyProfile } from '../parts/CompanyProfile';
import { Crossword } from '../parts/Crossword';
import { CultivationStrains } from '../parts/CultivationStrains';
import { MenuBrowser } from '../parts/MenuBrowser';
import { Exportable } from '../parts/Exportable';
import { HousePromotions } from '../parts/HousePromotions';
import { PinButton } from '../parts/PinButton';
import { PricePoints } from '../parts/PricePoints';
import { PromotionList } from '../parts/PromotionList';
import { Screen, Screens, WhenClosed } from '../parts/Screens';
import { Wordmark } from '../parts/Wordmark';
import { useHash } from '../router';

export const NOT_READ = 'Its menu, prices and promotions show here after its first menu is read.';

type Tab = 'company' | 'deals' | 'summary' | 'price-points' | 'menu' | 'promotions';

const TABS: Array<[Tab, string]> = [
  ['summary', 'Summary'],
  ['price-points', 'Price points'],
  ['menu', 'Menu'],
  ['promotions', 'Promotions'],
];

function yesNo(value: boolean): string {
  return value ? 'Yes' : 'No';
}

function Summary({ store, path }: { store: StoreSummary; path: string }) {
  const most = Math.max(1, ...store.categories.map((row) => row.products));
  const read = store.menuCapturedOn !== null;
  const facts: Array<[string, string]> = [
    ...(!read ? [] : [['Products listed', count(store.productsListed)], ['On promotion today', `${count(store.productsOnPromotion)} (${percentOf(store.productsOnPromotion, store.productsListed)} of the menu)`]] as Array<[string, string]>),
    ...(!read || store.productsOnOtherSale === null ? [] : [['Other products with a sale price', `${count(store.productsOnOtherSale)} (${percentOf(store.productsOnOtherSale, store.productsListed)} of the menu)`] as [string, string]]),
    ['Google rating', store.googleRating === null ? 'Not stated' : `${store.googleRating} stars from ${count(store.googleReviewCount ?? 0)} reviews`],
    ['Pickup', yesNo(store.hasPickup)],
    ...(!read ? [] : [['Delivery', yesNo(store.hasDelivery)] as [string, string]]),
    ['Serves medical patients', yesNo(store.servesMedical)],
    ['Tax on adult-use sales', `${rate(store.adultUseTaxRate)} in ${store.taxArea}`],
    ['Tax on medical sales', `${rate(store.medicalTaxRate)} in ${store.taxArea}`],
  ];
  if (!store.isHiPointe) facts.unshift(['Distance from Hi-Pointe', `${store.milesFromHiPointe} miles, straight line`]);

  const asOf = store.menuCapturedOn === null ? '' : `, menu as of ${longDate(store.menuCapturedOn)}`;
  return (
    <div class="store-summary">
      <section class="plate store-facts">
        <header class="section-plate-head">
          <div>
            <h2>{store.name}</h2>
            <p class="store-address">{store.address}</p>
          </div>
          <PinButton item={{ itemKey: `store:${store.id}`, title: store.name, detail: store.address, path }} />
        </header>
        <Exportable title={`${store.name}: store facts${asOf}`}>
          <dl class="fact-tiles">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </Exportable>
        <p class="basis">{store.menuCapturedOn === null ? NOT_READ : `Menu as of ${longDate(store.menuCapturedOn)}.`}</p>
      </section>
      {read && <section class="plate store-categories">
        <h2>Products by category</h2>
        <Exportable title={`${store.name}: products listed by category${asOf}`}>
          <table class="bar-table">
            <thead class="visually-hidden">
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Products listed</th>
              </tr>
            </thead>
            <tbody>
              {store.categories.map((row) => (
                <tr key={row.category}>
                  <th scope="row">{row.category}</th>
                  <td>
                    <span class="bar" aria-hidden="true">
                      <span style={{ width: `${Math.max(1, Math.round((row.products / most) * 100))}%` }} />
                    </span>
                    <span class="bar-value">{count(row.products)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Exportable>
      </section>}
    </div>
  );
}

function Panel({ store, title, children }: { store: StoreSummary; title: string; children: ComponentChildren }) {
  return (
    <section class="plate store-panel">
      <h2>
        {store.name}: {title}
      </h2>
      {children}
    </section>
  );
}

function PhoneStore({ store, path }: { store: StoreSummary; path: string }) {
  const strains = useCultivationStrains();
  const house = useHousePromotions().report;
  const rating = store.googleRating === null ? '' : String(store.googleRating);
  const shared = [
    <Screen key="summary" id="summary" title="Store facts" figure={rating} detail="Google rating, tax and services">
      <Summary store={store} path={path} />
    </Screen>,
    ...(store.menuCapturedOn === null ? [] : [<Screen key="menu" id="menu" title="Menu" figure={count(store.productsListed)} detail="Products listed">
      <Panel store={store} title="menu">
        <MenuBrowser store={store} />
      </Panel>
    </Screen>,
    <Screen key="price-points" id="price-points" title="Price points" figure={count(store.categories.length)} detail="Categories">
      <Panel store={store} title="price points">
        <PricePoints store={store} path={path} />
      </Panel>
    </Screen>,
    <Screen key="promotions" id="promotions" title="Promotions" figure={count(store.productsOnPromotion)} detail={!store.productsOnOtherSale ? `${percentOf(store.productsOnPromotion, store.productsListed)} of the menu today` : `And ${count(store.productsOnOtherSale)} other sale prices`}>
      <Panel store={store} title="promotions">
        <PromotionList store={store} />
      </Panel>
    </Screen>]),
  ];
  return (
    <div class="store-page">
      <WhenClosed>
        {store.isHiPointe ? (
          <header class="phone-store is-home">
            <h1>
              <Wordmark />
            </h1>
            <span class="skyline" aria-hidden="true" />
          </header>
        ) : (
          <header class="phone-store">
            <h1 class="visually-hidden">{store.name}</h1>
            <p>
              {store.milesFromHiPointe} miles from Hi-Pointe. {store.address}
            </p>
          </header>
        )}
      </WhenClosed>
      <Screens look="tiles" label={store.name}>
        {store.isHiPointe && (
          <Screen id="company" title="Company" detail="History, people, brands">
            <CompanyProfile path={path} />
          </Screen>
        )}
        {store.isHiPointe && (
          <Screen id={DEALS_SCREEN} title="Deals and rewards" figure={house === null ? '' : count(house.promotions.length)} detail="Standing promotions">
            <HousePromotions />
          </Screen>
        )}
        {shared}
        {store.isHiPointe && (
          <Screen id="strains" title="Strains" figure={strains === null ? '' : count(strains.strains.length)} detail="Grown in-house">
            <CultivationStrains />
          </Screen>
        )}
        {store.isHiPointe && (
          <Screen id="crossword" title="Crossword" detail="Not a contest">
            <Crossword />
            <p class="basis phone-crossword-note">Tap the crossword to write a board.</p>
          </Screen>
        )}
      </Screens>
    </div>
  );
}

export function StorePage({ store, path }: { store: StoreSummary; path: string }) {
  const tabs: Array<[Tab, string]> = store.isHiPointe ? [['company', 'Company'], ['deals', 'Deals and rewards'], ...TABS] : store.menuCapturedOn === null ? TABS.slice(0, 1) : TABS;
  const hash = useHash();
  const phone = usePhone();
  const [tab, setTab] = useState<Tab>(store.isHiPointe && hash === DEALS_HASH ? 'deals' : tabs[0]![0]);

  useEffect(() => {
    if (store.isHiPointe && hash === DEALS_HASH) setTab('deals');
  }, [hash, store.isHiPointe]);

  function choose(value: Tab): void {
    if (location.hash !== '') history.replaceState(history.state, '', location.pathname);
    void withTransition(() => setTab(value));
  }

  if (phone) return <PhoneStore store={store} path={path} />;

  return (
    <div class="store-page">
      {tabs.length > 1 && <div class="segmented store-tabs" data-count={tabs.length} role="group" aria-label={`${store.name} views`}>
        {tabs.map(([value, label]) => (
          <button key={value} type="button" class="segment" aria-pressed={tab === value} onClick={() => choose(value)}>
            {label}
          </button>
        ))}
      </div>}
      {tab === 'company' && <CompanyProfile path={path} />}
      {tab === 'deals' && <HousePromotions />}
      {tab === 'summary' && <Summary store={store} path={path} />}
      {tab !== 'summary' && tab !== 'company' && tab !== 'deals' && (
        <section class="plate store-panel">
          <h2>
            {store.name}: {TABS.find(([value]) => value === tab)![1].toLowerCase()}
          </h2>
          {tab === 'price-points' && <PricePoints store={store} path={path} />}
          {tab === 'menu' && <MenuBrowser store={store} />}
          {tab === 'promotions' && <PromotionList store={store} />}
        </section>
      )}
    </div>
  );
}
