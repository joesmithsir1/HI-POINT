import { useEffect, useState } from 'preact/hooks';
import type { StoreSummary } from '../../../src/shared/api';
import { longDate } from '../dates';
import { count, percentOf, rate } from '../format';
import { DEALS_HASH } from '../house-promotions';
import { withTransition } from '../motion';
import { CompanyProfile } from '../parts/CompanyProfile';
import { MenuBrowser } from '../parts/MenuBrowser';
import { Exportable } from '../parts/Exportable';
import { HousePromotions } from '../parts/HousePromotions';
import { PinButton } from '../parts/PinButton';
import { PricePoints } from '../parts/PricePoints';
import { PromotionList } from '../parts/PromotionList';
import { useHash } from '../router';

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
  const facts: Array<[string, string]> = [
    ['Products listed', count(store.productsListed)],
    ['On promotion today', `${count(store.productsOnPromotion)} (${percentOf(store.productsOnPromotion, store.productsListed)} of the menu)`],
    ['Google rating', store.googleRating === null ? 'Not stated' : `${store.googleRating} stars from ${count(store.googleReviewCount ?? 0)} reviews`],
    ['Pickup', yesNo(store.hasPickup)],
    ['Delivery', yesNo(store.hasDelivery)],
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
        {store.menuCapturedOn !== null && <p class="basis">Menu as of {longDate(store.menuCapturedOn)}.</p>}
      </section>
      <section class="plate store-categories">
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
      </section>
    </div>
  );
}

export function StorePage({ store, path }: { store: StoreSummary; path: string }) {
  const tabs: Array<[Tab, string]> = store.isHiPointe ? [['company', 'Company'], ['deals', 'Deals and rewards'], ...TABS] : TABS;
  const hash = useHash();
  const [tab, setTab] = useState<Tab>(store.isHiPointe && hash === DEALS_HASH ? 'deals' : tabs[0]![0]);

  useEffect(() => {
    if (store.isHiPointe && hash === DEALS_HASH) setTab('deals');
  }, [hash, store.isHiPointe]);

  function choose(value: Tab): void {
    if (location.hash !== '') history.replaceState(null, '', location.pathname);
    void withTransition(() => setTab(value));
  }

  return (
    <div class="store-page">
      <div class="segmented store-tabs" data-count={tabs.length} role="group" aria-label={`${store.name} views`}>
        {tabs.map(([value, label]) => (
          <button key={value} type="button" class="segment" aria-pressed={tab === value} onClick={() => choose(value)}>
            {label}
          </button>
        ))}
      </div>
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
