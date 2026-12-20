import { useEffect, useState } from 'preact/hooks';
import type { Deal, DealsReport } from '../../../src/shared/api';
import { api } from '../api';
import { longDate } from '../dates';
import { money, productTitle } from '../format';
import { Link } from '../router';
import { COMPETITOR_VIEWS, viewPath } from '../sections';
import { DEAL_HEADERS, dealRow } from '../export/rows';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

function storePath(store: string): string {
  const view = COMPETITOR_VIEWS.find((candidate) => candidate.label === store);
  return view === undefined ? '/competitors' : viewPath(view);
}

function productLine(deal: Deal): string {
  return productTitle(deal.brand, deal.productName);
}

export function Deals() {
  const [report, setReport] = useState<DealsReport | null>(null);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    void api<DealsReport>('GET', '/api/deals').then((result) => setReport(result.data));
  }, []);

  const store = report?.stores[selected];

  return (
    <section class="plate deals" aria-labelledby="deals-title">
      <header class="deals-head">
        <h2 id="deals-title">Competitor promotions today</h2>
        <p class="basis">
          The largest discounts at each competitor on single items in flower, vape, pre-rolls, concentrates and edibles.
          {report?.capturedOn != null && ` As of ${longDate(report.capturedOn)}.`}
        </p>
      </header>
      {report !== null && report.stores.length === 0 && <p class="empty">No promotions have been loaded.</p>}
      {report !== null && store !== undefined && (
        <>
          <div class="views" role="group" aria-label="Competitor">
            {report.stores.map((candidate, index) => (
              <button key={candidate.store} type="button" class="view-link" aria-pressed={index === selected} onClick={() => setSelected(index)}>
                {candidate.store}
              </button>
            ))}
          </div>
          <p class="deals-summary">
            {store.milesFromHiPointe} miles from Hi-Pointe. {store.singleItemsOnPromotion} single items on promotion.{' '}
            <Link href={storePath(store.store)}>Open {store.store}</Link>
          </p>
          <Exportable
            title={`Largest promotions today at ${store.store}${report.capturedOn === null ? '' : `, ${longDate(report.capturedOn)}`}`}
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
                    <td data-label="Promotional price">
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
                          detail: `${deal.formWeight === '' ? deal.category : deal.formWeight}. List price ${money(deal.listPrice)}, promotional price ${money(deal.promoPrice)}${report.capturedOn === null ? '' : `, ${longDate(report.capturedOn)}`}`,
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
      )}
    </section>
  );
}
