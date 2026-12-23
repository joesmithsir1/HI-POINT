import { useState } from 'preact/hooks';
import type { CarriedDeal, Deal, DealsReport, StoreDeal, StoreDeals } from '../../../src/shared/api';
import { leaders, leads, menuShare, priceList } from '../deals';
import { useDeals } from '../deals-store';
import { longDate } from '../dates';
import { money, productTitle } from '../format';
import { usePhone } from '../phone';
import { Link } from '../router';
import { COMPETITOR_VIEWS, viewPath } from '../sections';
import { DEAL_HEADERS, dealRow } from '../export/rows';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';
import { Screen, Screens } from './Screens';
import { slugOf } from '../trail';

function storePath(store: string): string {
  const view = COMPETITOR_VIEWS.find((candidate) => candidate.label === store);
  return view === undefined ? '/competitors' : viewPath(view);
}

function productLine(deal: Deal): string {
  return productTitle(deal.brand, deal.productName);
}

type DealView = 'carried' | 'largest' | 'stores';

const VIEWS: Array<[DealView, string]> = [
  ['carried', 'Products Hi-Pointe also carries'],
  ['largest', 'Largest discounts'],
  ['stores', 'By competitor'],
];

function pinOf(deal: StoreDeal, capturedOn: string | null) {
  return {
    itemKey: `promotion:${deal.store}:${deal.brand}:${deal.productName}:${deal.formWeight}`.slice(0, 200),
    title: `${deal.store}: ${productLine(deal)}`.slice(0, 200),
    detail: `${deal.formWeight === '' ? deal.category : deal.formWeight}. List price ${money(deal.listPrice)}, promotional price ${money(deal.promoPrice)}${capturedOn === null ? '' : `, ${longDate(capturedOn)}`}.`,
    path: storePath(deal.store),
  };
}

function ProductCell({ deal }: { deal: StoreDeal }) {
  return (
    <th scope="row">
      <span class="deal-category">
        {deal.store}, {deal.category}
      </span>
      <span class="deal-product">{productLine(deal)}</span>
      {deal.formWeight !== '' && <span class="deal-form">{deal.formWeight}</span>}
    </th>
  );
}

function Standing({ report }: { report: DealsReport }) {
  const rows: Array<[StoreDeals, boolean]> = report.stores.map((store) => [store, false]);
  const top = leaders(report);
  const mark = (store: StoreDeals, value: (store: StoreDeals) => number): string | undefined => (leads(report, store, value) ? 'deal-lead' : undefined);
  const others = [report.hiPointe, ...report.stores].some((store) => store !== null && store.productsOnOtherSale !== null);
  const other = (store: { productsOnOtherSale: number | null }): string => (store.productsOnOtherSale === null ? 'Not recorded' : String(store.productsOnOtherSale));
  const dates = new Set([report.hiPointe, ...report.stores].map((store) => store?.menuAsOf ?? null));
  const asOf = (date: string | null): string => (date === null ? '' : `Menu as of ${longDate(date)}`);
  return (
    <div class="deals-standing">
      <h3>Who leads today</h3>
      <dl class="fact-tiles deals-leaders">
        {top.map((leader) => (
          <div key={leader.measure}>
            <dt>{leader.measure}</dt>
            <dd>
              {leader.store}
              <span>{leader.figure}</span>
            </dd>
          </div>
        ))}
      </dl>
      <Exportable
        title={`Promotions today, store by store${report.capturedOn === null ? '' : `, ${longDate(report.capturedOn)}`}`}
        note="Promoted items Hi-Pointe also carries are single items of the same brand, category, form and weight. An edible package counts as one item, compared by its THC."
        rows={async () => ({
          headers: ['Store', 'Miles from Hi-Pointe', 'Products on promotion', 'Share of its menu on promotion', ...(others ? ['Other products with a sale price'] : []), 'Menu as of', 'Largest discount on a single item', 'Promoted single items Hi-Pointe also carries'],
          rows: [
            ...(report.hiPointe === null
              ? []
              : [['Hi-Pointe Cannabis', '0', String(report.hiPointe.productsOnPromotion), `${menuShare(report.hiPointe.productsOnPromotion, report.hiPointe.productsListed)}%`, ...(others ? [other(report.hiPointe)] : []), report.hiPointe.menuAsOf === null ? '' : longDate(report.hiPointe.menuAsOf), '', '']]),
            ...rows.map(([store]) => [
              store.store,
              String(store.milesFromHiPointe),
              String(store.productsOnPromotion),
              `${menuShare(store.productsOnPromotion, store.productsListed)}%`,
              ...(others ? [other(store)] : []),
              store.menuAsOf === null ? '' : longDate(store.menuAsOf),
              `${store.deepestPercentOff}%`,
              String(store.alsoAtHiPointe),
            ]),
          ],
        })}
      >
        <table class="data-table deals-table">
          <thead>
            <tr>
              <th scope="col">Store</th>
              <th scope="col">Products on promotion</th>
              <th scope="col">Share of its menu on promotion</th>
              {others && <th scope="col">Other products with a sale price</th>}
              <th scope="col">Largest discount on a single item</th>
              <th scope="col">Promoted single items Hi-Pointe also carries</th>
            </tr>
          </thead>
          <tbody>
            {report.hiPointe !== null && (
              <tr class="deals-home-row">
                <th scope="row">
                  Hi-Pointe Cannabis
                  {dates.size > 1 && <span class="deal-form">{asOf(report.hiPointe.menuAsOf)}</span>}
                </th>
                <td data-label="Products on promotion">{report.hiPointe.productsOnPromotion}</td>
                <td data-label="Share of its menu on promotion">{menuShare(report.hiPointe.productsOnPromotion, report.hiPointe.productsListed)}%</td>
                {others && <td data-label="Other products with a sale price">{other(report.hiPointe)}</td>}
                <td data-label="Largest discount on a single item" />
                <td data-label="Promoted single items Hi-Pointe also carries" />
              </tr>
            )}
            {rows.map(([store]) => (
              <tr key={store.store}>
                <th scope="row">
                  <Link href={storePath(store.store)}>{store.store}</Link>
                  <span class="deal-form">{store.milesFromHiPointe} miles from Hi-Pointe</span>
                  {dates.size > 1 && <span class="deal-form">{asOf(store.menuAsOf)}</span>}
                </th>
                <td data-label="Products on promotion" class={mark(store, (each) => each.productsOnPromotion)}>
                  {store.productsOnPromotion}
                </td>
                <td data-label="Share of its menu on promotion" class={mark(store, (each) => (each.productsListed === 0 ? 0 : each.productsOnPromotion / each.productsListed))}>
                  {menuShare(store.productsOnPromotion, store.productsListed)}%
                </td>
                {others && <td data-label="Other products with a sale price">{other(store)}</td>}
                <td data-label="Largest discount on a single item" class={mark(store, (each) => each.deepestPercentOff)}>
                  {store.deepestPercentOff}%
                </td>
                <td data-label="Promoted single items Hi-Pointe also carries" class={mark(store, (each) => each.alsoAtHiPointe)}>
                  {store.alsoAtHiPointe}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Exportable>
      {others && <p class="basis">Other products with a sale price are listed below their list price without being marked as a promotion.</p>}
    </div>
  );
}

function Carried({ report }: { report: DealsReport }) {
  if (report.carried.length === 0) return <p class="empty">No competitor has a single item on promotion that Hi-Pointe also carries.</p>;
  const cells = (deal: CarriedDeal): string[] => [
    deal.store,
    deal.category,
    productLine(deal),
    deal.formWeight,
    money(deal.listPrice),
    money(deal.promoPrice),
    `${deal.percentOff}%`,
    priceList(deal.hiPointeListPrices, money, 'Not listed'),
    priceList(deal.hiPointePromoPrices, money, 'Not on promotion'),
    String(deal.hiPointeProducts),
  ];
  return (
    <>
      <p class="basis">
        {report.carriedTotal} competitor promotions today are on a product Hi-Pointe also carries: the same brand, category, form and weight, single items. An edible package counts as one item, compared by its THC. The{' '}
        {report.carried.length} largest discounts are shown. List price sits beside list price and promotional price beside promotional price.
      </p>
      <Exportable
        title={`Competitor promotions on products Hi-Pointe also carries${report.capturedOn === null ? '' : `, ${longDate(report.capturedOn)}`}`}
        note="Same brand, category, form and weight, single items. Largest discounts first."
        rows={async () => ({
          headers: ['Store', 'Category', 'Product', 'Form and weight', 'Competitor list price', 'Competitor promotional price', 'Percent off', 'Hi-Pointe list price', 'Hi-Pointe promotional price', 'Hi-Pointe products of this brand, form and weight'],
          rows: report.carried.map(cells),
        })}
      >
        <table class="data-table deals-table">
          <thead>
            <tr>
              <th scope="col">Competitor product on promotion</th>
              <th scope="col">Competitor list price</th>
              <th scope="col">Competitor promotional price</th>
              <th scope="col">Hi-Pointe list price, same brand, form and weight</th>
              <th scope="col">Hi-Pointe promotional price</th>
              <th scope="col">
                <span class="visually-hidden">Pin</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {report.carried.map((deal) => (
              <tr key={deal.id}>
                <ProductCell deal={deal} />
                <td data-label="Competitor list price">{money(deal.listPrice)}</td>
                <td data-label="Competitor promotional price" data-key="">
                  <span>
                    {money(deal.promoPrice)}
                    <span class="deal-off">{deal.percentOff}% off</span>
                  </span>
                </td>
                <td data-label="Hi-Pointe list price, same brand, form and weight">
                  <span>
                    {priceList(deal.hiPointeListPrices, money, 'Not listed')}
                    <span class="deal-form">
                      {deal.hiPointeProducts} {deal.hiPointeProducts === 1 ? 'product' : 'products'}
                    </span>
                  </span>
                </td>
                <td data-label="Hi-Pointe promotional price">{priceList(deal.hiPointePromoPrices, money, 'Not on promotion')}</td>
                <td class="deal-pin">
                  <PinButton item={pinOf(deal, report.capturedOn)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Exportable>
    </>
  );
}

function Largest({ report }: { report: DealsReport }) {
  return (
    <>
      <p class="basis">The {report.largest.length} largest discounts today across all competitors, single items in flower, vape, pre-rolls, concentrates and edibles.</p>
      <Exportable
        title={`Largest competitor discounts today${report.capturedOn === null ? '' : `, ${longDate(report.capturedOn)}`}`}
        note="Single items in flower, vape, pre-rolls, concentrates and edibles."
        rows={async () => ({ headers: ['Store', ...DEAL_HEADERS], rows: report.largest.map((deal) => [deal.store, ...dealRow(deal)]) })}
      >
        <table class="data-table deals-table">
          <thead>
            <tr>
              <th scope="col">Product</th>
              <th scope="col">List price</th>
              <th scope="col">Promotional price</th>
              <th scope="col">Out the door, adult-use</th>
              <th scope="col">Out the door, medical</th>
              <th scope="col">
                <span class="visually-hidden">Pin</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {report.largest.map((deal) => (
              <tr key={deal.id}>
                <ProductCell deal={deal} />
                <td data-label="List price">{money(deal.listPrice)}</td>
                <td data-label="Promotional price" data-key="">
                  <span>
                    {money(deal.promoPrice)}
                    <span class="deal-off">{deal.percentOff}% off</span>
                  </span>
                </td>
                <td data-label="Out the door, adult-use">{money(deal.outTheDoorAdultUse)}</td>
                <td data-label="Out the door, medical">{money(deal.outTheDoorMedical)}</td>
                <td class="deal-pin">
                  <PinButton item={pinOf(deal, report.capturedOn)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Exportable>
    </>
  );
}

function StoreDealsTable({ store, capturedOn }: { store: StoreDeals; capturedOn: string | null }) {
  return (
    <>
      <p class="deals-summary">
        {store.milesFromHiPointe} miles from Hi-Pointe. {store.singleItemsOnPromotion} single items on promotion.{' '}
        <Link href={storePath(store.store)}>Open {store.store}</Link>
      </p>
      <Exportable
        title={`Largest promotions today at ${store.store}${capturedOn === null ? '' : `, ${longDate(capturedOn)}`}`}
        note="The largest discounts on single items in flower, vape, pre-rolls, concentrates and edibles."
        rows={async () => ({ headers: DEAL_HEADERS, rows: store.deals.map(dealRow) })}
      >
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">Product</th>
              <th scope="col">List price</th>
              <th scope="col">Promotional price</th>
              <th scope="col">Out the door, adult-use</th>
              <th scope="col">Out the door, medical</th>
              <th scope="col">Tax gap, adult-use over medical</th>
              <th scope="col">
                <span class="visually-hidden">Pin</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {store.deals.map((deal) => (
              <tr key={deal.id}>
                <th scope="row">
                  <span class="deal-category">{deal.category}</span>
                  <span class="deal-product">{productLine(deal)}</span>
                  {deal.formWeight !== '' && <span class="deal-form">{deal.formWeight}</span>}
                </th>
                <td data-label="List price">{money(deal.listPrice)}</td>
                <td data-label="Promotional price" data-key="">
                  <span>
                    {money(deal.promoPrice)}
                    <span class="deal-off">{deal.percentOff}% off</span>
                  </span>
                </td>
                <td data-label="Out the door, adult-use">{money(deal.outTheDoorAdultUse)}</td>
                <td data-label="Out the door, medical">{money(deal.outTheDoorMedical)}</td>
                <td data-label="Tax gap, adult-use over medical">{money(deal.outTheDoorAdultUse - deal.outTheDoorMedical)}</td>
                <td class="deal-pin">
                  <PinButton
                    item={{
                      itemKey: `promotion:${store.store}:${deal.brand}:${deal.productName}:${deal.formWeight}`.slice(0, 200),
                      title: `${store.store}: ${productLine(deal)}`.slice(0, 200),
                      detail: `${deal.formWeight === '' ? deal.category : deal.formWeight}. List price ${money(deal.listPrice)}, promotional price ${money(deal.promoPrice)}${capturedOn === null ? '' : `, ${longDate(capturedOn)}`}`,
                      path: storePath(store.store),
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Exportable>
    </>
  );
}

export function Deals() {
  const report = useDeals();
  const phone = usePhone();
  const [selected, setSelected] = useState(0);
  const [view, setView] = useState<DealView>('carried');

  const store = report?.stores[selected];

  if (phone && report !== null && report.stores.length > 0) {
    return (
      <Screens label="Competitor promotions today">
        <Screen id="who-leads" title="Who leads today" detail="Store by store: how many, how much of the menu, how deep">
          <section class="plate deals">
            <Standing report={report} />
          </section>
        </Screen>
        <Screen id="also-at-hi-pointe" title="Products Hi-Pointe also carries" figure={String(report.carriedTotal)} detail="On promotion at a competitor today">
          <section class="plate deals">
            <Carried report={report} />
          </section>
        </Screen>
        <Screen id="largest" title="Largest discounts" figure={report.largest[0] === undefined ? '' : `${report.largest[0].percentOff}%`} detail="The deepest single-item discounts today">
          <section class="plate deals">
            <Largest report={report} />
          </section>
        </Screen>
        {report.stores.map((each) => (
          <Screen key={each.store} id={slugOf(each.store)} title={each.store} figure={String(each.productsOnPromotion)} detail={`On promotion, ${menuShare(each.productsOnPromotion, each.productsListed)}% of its menu`}>
            <section class="plate deals">
              <StoreDealsTable store={each} capturedOn={report.capturedOn} />
            </section>
          </Screen>
        ))}
      </Screens>
    );
  }

  return (
    <section class="plate deals" aria-labelledby="deals-title">
      <header class="deals-head">
        <h2 id="deals-title">Competitor promotions today</h2>
        <p class="basis">
          Which competitor is discounting the most, the largest discounts, and the promotions on products Hi-Pointe also carries.
          {report?.capturedOn != null && ` As of ${longDate(report.capturedOn)}.`}
        </p>
      </header>
      {report !== null && report.stores.length === 0 && <p class="empty">No promotions have been loaded.</p>}
      {report !== null && store !== undefined && (
        <>
          <Standing report={report} />
          <div class="segmented deals-views" role="group" aria-label="Promotions to show">
            {VIEWS.map(([value, label]) => (
              <button key={value} type="button" class="segment" aria-pressed={view === value} onClick={() => setView(value)}>
                {label}
              </button>
            ))}
          </div>
          {view === 'carried' && <Carried report={report} />}
          {view === 'largest' && <Largest report={report} />}
          {view === 'stores' && (
            <>
              <div class="views" role="group" aria-label="Competitor">
                {report.stores.map((candidate, index) => (
                  <button key={candidate.store} type="button" class="view-link" aria-pressed={index === selected} onClick={() => setSelected(index)}>
                    {candidate.store}
                  </button>
                ))}
              </div>
              <StoreDealsTable store={store} capturedOn={report.capturedOn} />
            </>
          )}
        </>
      )}
    </section>
  );
}
