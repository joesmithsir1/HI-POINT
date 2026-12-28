import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { CarriedDeal, Deal, DealsReport, StoreDeal, StoreDeals } from '../../../src/shared/api';
import { priceList, promotionAnswer, saleShares } from '../deals';
import { useDeals } from '../deals-store';
import { longDate } from '../dates';
import { money, productTitle } from '../format';
import { Link } from '../router';
import { storePath } from '../sections';
import { DEAL_HEADERS, dealRow } from '../export/rows';
import { AnswerTitle } from './AnswerTitle';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

function productLine(deal: Deal): string {
  return productTitle(deal.brand, deal.productName);
}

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

function Shares({ report }: { report: DealsReport }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = saleShares(report);
  const most = rows[0]?.share || 1;
  const storeOf = (name: string): StoreDeals | undefined => report.stores.find((store) => store.store === name);
  return (
    <Exportable
      title={`Promotions today, store by store${report.capturedOn === null ? '' : `, ${longDate(report.capturedOn)}`}`}
      note="Promoted items Hi-Pointe also carries are single items of the same brand, category, form and weight. An edible package counts as one item, compared by its THC."
      rows={async () => ({
        headers: ['Store', 'Miles from Hi-Pointe', 'Products with a sale price', 'Share of its menu with a sale price', 'Menu as of', 'Largest discount on a single item', 'Promoted single items Hi-Pointe also carries', 'Of those, no sale price at Hi-Pointe'],
        rows: rows.map((row) => {
          const store = storeOf(row.store);
          const menuAsOf = store === undefined ? (report.hiPointe?.menuAsOf ?? null) : store.menuAsOf;
          return [
            row.store,
            store === undefined ? '0' : String(store.milesFromHiPointe),
            String(row.onSale),
            `${row.share}%`,
            menuAsOf === null ? '' : longDate(menuAsOf),
            store === undefined ? '' : `${store.deepestPercentOff}%`,
            store === undefined ? '' : String(store.alsoAtHiPointe),
            store === undefined ? '' : String(store.noSaleAtHiPointe),
          ];
        }),
      })}
    >
      <ul class="voices-rows share-rows">
        {rows.map((row) => {
          const store = storeOf(row.store);
          const cells = (
            <>
              <span class="voices-store">{row.store}</span>
              <span class="share-bar" aria-hidden="true">
                <span style={{ width: `${(row.share / most) * 100}%` }} />
              </span>
              <span class="voices-share">{row.share}% of its menu</span>
            </>
          );
          if (store === undefined)
            return (
              <li key={row.store} class="is-us">
                <div class="voices-row">{cells}</div>
              </li>
            );
          return (
            <li key={row.store}>
              <button type="button" class="voices-row" aria-expanded={open === row.store} onClick={() => setOpen(open === row.store ? null : row.store)}>
                {cells}
              </button>
              {open === row.store && (
                <div class="voices-open">
                  <StoreDealsTable store={store} capturedOn={report.capturedOn} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Exportable>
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
    priceList(deal.hiPointePromoPrices, money, 'No sale price'),
    String(deal.hiPointeProducts),
  ];
  return (
    <>
      <p class="basis">
        The {report.carried.length} largest discounts of {report.carriedTotal}. Same brand, category, form and weight, single items. An edible package counts as one item, compared by its THC.
      </p>
      <Exportable
        title={`Competitor promotions on products Hi-Pointe also carries${report.capturedOn === null ? '' : `, ${longDate(report.capturedOn)}`}`}
        note="Same brand, category, form and weight, single items. Largest discounts first."
        rows={async () => ({
          headers: ['Store', 'Category', 'Product', 'Form and weight', 'Competitor list price', 'Competitor promotional price', 'Percent off', 'Hi-Pointe list price', 'Hi-Pointe sale price', 'Hi-Pointe products of this brand, form and weight'],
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
              <th scope="col">Hi-Pointe sale price</th>
              <th scope="col">
                <span class="visually-hidden">Save</span>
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
                <td data-label="Hi-Pointe sale price">{priceList(deal.hiPointePromoPrices, money, 'No sale price')}</td>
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
                <span class="visually-hidden">Save</span>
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
        {store.alsoAtHiPointe} of its promotions are on products Hi-Pointe sells, {store.noSaleAtHiPointe} with no sale price at Hi-Pointe.{' '}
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
                <span class="visually-hidden">Save</span>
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

function More({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <details class="company-more voice-more">
      <summary>
        <span class="company-more-mark" aria-hidden="true" />
        {title}
      </summary>
      {children}
    </details>
  );
}

export function Deals() {
  const report = useDeals();
  if (report === null) return <p class="empty">Loading the promotions.</p>;
  if (report.stores.length === 0) return <p class="empty">No promotions have been loaded.</p>;
  const answer = promotionAnswer(report);
  return (
    <section class="plate deals answer-plate" aria-labelledby="deals-title">
      <header class="section-plate-head">
        <AnswerTitle id="deals-title" text={answer.text} />
        <PinButton item={{ itemKey: 'promotions:answer', title: answer.text, detail: answer.first.map((deal) => `${productLine(deal)}, ${deal.formWeight}: ${money(deal.promoPrice)} at ${deal.store}`).join('. '), path: '/competitors/promotions' }} />
      </header>
      {answer.proof !== '' && <p class="voices-proof">{answer.proof}</p>}
      {answer.first.length > 0 && (
        <>
          <h3 class="voices-where">Put a sale price on these first</h3>
          <ul class="fit-lines">
            {answer.first.map((deal) => (
              <li key={deal.id}>
                <span class="fit-what">
                  {deal.brand}
                  <span class="deal-form">{deal.formWeight}</span>
                </span>
                <span class="fit-here">No sale price at Hi-Pointe</span>
                <span class="fit-there">
                  {money(deal.promoPrice)} at {deal.store}, {deal.percentOff}% off
                  <span class="deal-form">{productLine(deal)}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 class="voices-where">How much of each menu has a sale price</h3>
      <Shares report={report} />
      <More title="Every large discount on a product Hi-Pointe also carries">
        <Carried report={report} />
      </More>
      <More title="The largest discounts on any product">
        <Largest report={report} />
      </More>
      <p class="basis">
        Hi-Pointe’s daily deals and store-wide discounts are not on the menu, so they are not counted here. Same brand, category, form and weight.{report.capturedOn !== null && ` Menus as of ${longDate(report.capturedOn)}.`}
      </p>
    </section>
  );
}
