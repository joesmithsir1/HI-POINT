import { useHeadToHead } from '../competitors-store';
import { count } from '../format';
import { Screen, Screens } from '../parts/Screens';
import { navigate } from '../router';
import { storeNameParts, storeViews, viewPath } from '../sections';
import { useStores } from '../stores-store';
import { CompetitorsOverview } from './CompetitorsOverview';

const COMPARE: Array<[string, string, string]> = [
  ['/competitors/head-to-head', 'Head to head', 'Beside one competitor'],
  ['/competitors/promotions', 'Promotions', 'What is on sale today'],
  ['/competitors/menu-changes', 'Menu changes', 'Since the menu before'],
  ['/competitors/price-history', 'Price history', 'One product over time'],
  ['/competitors/reviews', 'Reviews', 'What customers say'],
  ['/competitors/st-louis-market', 'St. Louis market', 'Every store, ranked'],
];

function Menu({ open }: { open: (id: string) => void }) {
  const stores = useStores();
  const report = useHeadToHead();
  return (
    <div class="phone-competitors">
      <h2 class="phone-heading">Competitors, nearest first</h2>
      <ul class="screen-menu is-rows">
        {storeViews(stores).map((view, index) => {
          const { name, place } = storeNameParts(view.label);
          const store = stores?.find((candidate) => candidate.name === view.label);
          return (
            <li key={view.id}>
              <button class="screen-link phone-rival" type="button" onClick={() => navigate(viewPath(view))}>
                <span class="phone-rival-number" aria-hidden="true">
                  {index + 1}
                </span>
                <span class="screen-link-title">{name}</span>
                <span class="screen-link-detail">
                  {store === undefined ? '' : `${store.milesFromHiPointe} miles, `}
                  {place}
                </span>
                <span class="screen-link-figure">
                  {store === undefined || store.menuCapturedOn === null ? '' : count(store.productsOnPromotion)}
                  {store?.menuCapturedOn !== null && <span>on promotion</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <h2 class="phone-heading">Compare</h2>
      <ul class="screen-menu is-tiles is-short">
        <li>
          <button class="screen-link" type="button" onClick={() => open('overview')}>
            <span class="screen-link-title">Overview</span>
            <span class="screen-link-detail">{report === null ? '' : `Prices against all ${report.length}`}</span>
          </button>
        </li>
        {COMPARE.map(([path, title, detail]) => (
          <li key={path}>
            <button class="screen-link" type="button" onClick={() => navigate(path)}>
              <span class="screen-link-title">{title}</span>
              <span class="screen-link-detail">{detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PhoneCompetitors({ path }: { path: string }) {
  return (
    <Screens menu={(open) => <Menu open={open} />}>
      <Screen id="overview" title="Overview">
        <CompetitorsOverview path={path} />
      </Screen>
    </Screens>
  );
}
