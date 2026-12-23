import type { HeadToHead, StoreSummary } from '../../../src/shared/api';
import { chooseCompetitor, useHeadToHead } from '../competitors-store';
import { longDate } from '../dates';
import { piecesNote } from '../edible-value';
import { count, money, percentOf } from '../format';
import { CompareTable } from '../parts/CompareTable';
import { Exportable } from '../parts/Exportable';
import { PinButton } from '../parts/PinButton';
import { PriceSplit } from '../parts/PriceSplit';
import { Screen, Screens, WhenClosed } from '../parts/Screens';
import { Link } from '../router';
import { useStores } from '../stores-store';
import { slugOf, withTrail } from '../trail';
import { starsText } from '../google-rating';
import { usePhone } from '../phone';

const GAPS_SHOWN = 3;
export const EDIBLES_NOTE = 'Edibles are compared at the same THC, cannabinoids and extract, whatever the number of pieces.';
const HEAD_TO_HEAD = '/competitors/head-to-head';

export function storeRows(home: StoreSummary, store: StoreSummary, match: HeadToHead): Array<[string, string, string]> {
  return [
    ['Products listed', count(home.productsListed), count(store.productsListed)],
    ['Distinct flower strains', count(match.strains.hiPointe), count(match.strains.competitor)],
    ['Share of the menu on promotion today', percentOf(home.productsOnPromotion, home.productsListed), percentOf(store.productsOnPromotion, store.productsListed)],
    ...(home.productsOnOtherSale === null || store.productsOnOtherSale === null ? [] : [['Other products with a sale price', count(home.productsOnOtherSale), count(store.productsOnOtherSale)] as [string, string, string]]),
    ['Google rating', starsText(home), starsText(store)],
    ['Google reviews', count(home.googleReviewCount ?? 0), count(store.googleReviewCount ?? 0)],
    ...(home.googleRatingOn === null || store.googleRatingOn === null ? [] : [['Google figures as of', longDate(home.googleRatingOn), longDate(store.googleRatingOn)] as [string, string, string]]),
  ];
}

function CompetitorPlate({ home, store, match, path }: { home: StoreSummary; store: StoreSummary; match: HeadToHead; path: string }) {
  const phone = usePhone();
  const gaps = [...match.lowerPriced].sort((a, b) => b.list.hiPointe - b.list.competitor - (a.list.hiPointe - a.list.competitor)).slice(0, GAPS_SHOWN);
  return (
    <section class="plate overview-plate">
      <header class="section-plate-head">
        <div>
          <h2>{store.name}</h2>
          <p class="store-address">
            {store.milesFromHiPointe} miles from Hi-Pointe, straight line. {store.address}
          </p>
        </div>
        <PinButton
          item={{
            itemKey: `overview:${store.id}`,
            title: `Hi-Pointe and ${store.name}`,
            detail: `${match.sharedProducts} identical products: Hi-Pointe lists ${match.hiPointeLower} for less, ${match.samePrice} the same, ${store.name} lists ${match.competitorLower} for less`,
            path,
          }}
        />
      </header>
      <div class="overview-columns">
        <div>
          <h3>The two stores</h3>
          <Exportable title={`Hi-Pointe Cannabis and ${store.name}: the two stores, menus as of ${longDate(match.capturedOn)}`}>
            <CompareTable competitor={store.name} rows={storeRows(home, store, match)} />
          </Exportable>
        </div>
        <div>
          <h3>List prices on the {match.sharedProducts} identical products both stores carry</h3>
          <PriceSplit hiPointeLower={match.hiPointeLower} samePrice={match.samePrice} competitorLower={match.competitorLower} competitor={store.name} capturedOn={match.capturedOn} />
          {gaps.length > 0 && (
            <>
              <h3 class="overview-gaps-title">The largest list-price gaps where {store.name} is lower</h3>
              <ul class="gap-list">
                {gaps.map((product) => (
                  <li key={product.id}>
                    <span class="gap-product">
                      {product.brand}, {product.formWeight}
                      {piecesNote(product)}
                    </span>
                    <span class="gap-prices">
                      Hi-Pointe {money(product.list.hiPointe)}, {store.name} {money(product.list.competitor)}
                    </span>
                    <span class="gap-amount">{money(product.list.hiPointe - product.list.competitor)} lower</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
      <Link class="button overview-open" href={phone ? withTrail(HEAD_TO_HEAD, [slugOf(store.name)]) : HEAD_TO_HEAD} onNavigate={() => chooseCompetitor(store.name)}>
        Open the full head to head
      </Link>
    </section>
  );
}

export function CompetitorsOverview({ path }: { path: string }) {
  const stores = useStores();
  const report = useHeadToHead();
  if (stores === null || report === null) return <p class="empty">Loading the competitors.</p>;
  const home = stores.find((store) => store.isHiPointe);
  if (home === undefined || report.length === 0) return <p class="empty">No competitor data has been loaded yet.</p>;
  const dates = [...new Set(report.map((match) => match.capturedOn))].sort();
  const waiting = stores.filter((store) => store.menuCapturedOn === null).map((store) => store.name);

  return (
    <div class="overview">
      <WhenClosed>
        <p class="basis">
          Hi-Pointe against each competitor, one at a time, nearest first. Menus as of {dates.map(longDate).join(' and ')}. Price counts compare
          only the same brand, category, form and weight, single items, list price against list price. Prices within $1 count as the same.{' '}
          {EDIBLES_NOTE}
          {waiting.length > 0 && ` ${waiting.join(' and ')} will show here after the first menu is read.`}
        </p>
      </WhenClosed>
      <Screens label="Hi-Pointe against each competitor">
        {report.map((match) => {
          const store = stores.find((candidate) => candidate.id === match.storeId);
          return store === undefined ? null : (
            <Screen key={match.storeId} id={slugOf(store.name)} title={store.name} figure={String(match.competitorLower)} detail={`Lists for less, of ${match.sharedProducts} identical products`}>
              <CompetitorPlate home={home} store={store} match={match} path={path} />
            </Screen>
          );
        })}
      </Screens>
    </div>
  );
}
