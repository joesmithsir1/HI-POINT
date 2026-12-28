import type { ComponentChildren } from 'preact';
import type { StoreSummary } from '../../../src/shared/api';
import { count, percentOf } from '../format';
import { chooseStore, useCustomerReviews, useMenuFit, useReviews } from '../competitors-store';
import { voiceOf } from '../customer-reviews';
import { edges, joined } from '../menu-fit';
import { BeatThem } from '../parts/BeatThem';
import { HoursToday } from '../parts/HoursToday';
import { PromotionList } from '../parts/PromotionList';
import { Screen, Screens, WhenClosed } from '../parts/Screens';
import { SideBySide } from '../parts/SideBySide';
import { navigate } from '../router';
import { MENU_VIEWS, menuPath } from '../sections';
import { StoreReviews } from './ReviewsPage';

const EVERY_MENU = menuPath(MENU_VIEWS.find((view) => view.id === 'every-menu')!);

function Reviews({ store, path }: { store: StoreSummary; path: string }) {
  const reviews = useReviews();
  const voices = useCustomerReviews();
  if (reviews === null || voices === null) return <p class="empty">Loading the reviews.</p>;
  const found = reviews.find((each) => each.storeId === store.id);
  return found === undefined ? <p class="empty">The reviews of this store have not been read.</p> : <StoreReviews store={found} voice={voiceOf(voices.stores, store.id)} path={path} />;
}

function Promotions({ store }: { store: StoreSummary }): ComponentChildren {
  return (
    <section class="plate store-panel">
      <h2>{store.name}: promotions</h2>
      <PromotionList store={store} />
    </section>
  );
}

export function StorePage({ store, path }: { store: StoreSummary; path: string }) {
  const fit = useMenuFit();
  const read = store.menuCapturedOn !== null;
  const strong = fit === null ? '' : joined(edges(fit, store.id).ours.map((edge) => edge.need.short).slice(0, 3)).replace(/^./, (letter) => letter.toUpperCase());
  const share = !store.productsOnOtherSale ? `${percentOf(store.productsOnPromotion, store.productsListed)} of the menu today` : `And ${count(store.productsOnOtherSale)} other sale prices`;
  return (
    <div class="store-page">
      <WhenClosed>
        <header class="store-head">
          <h2>{store.name}</h2>
          <p>
            {store.milesFromHiPointe} miles from Hi-Pointe. {store.address}
          </p>
          <HoursToday storeId={store.id} />
          {read && (
            <button
              data-hint="Opens this menu on the Menus page"
              class="button button-small"
              type="button"
              onClick={() => {
                chooseStore(store.id);
                navigate(EVERY_MENU);
              }}
            >
              See their menu
            </button>
          )}
        </header>
      </WhenClosed>
      <Screens parts look="tiles" label={store.name}>
        <Screen id="summary" title="How to beat them" detail={strong}>
          <BeatThem store={store} path={path} />
        </Screen>
        {read && (
          <Screen id="same-products" title="Same products" detail="What both stores carry, and who charges less">
            <SideBySide store={store} part="products" path={path} />
          </Screen>
        )}
        {read && (
          <Screen id="lower-prices" title="Lower prices there" detail="Largest gap first in each category">
            <SideBySide store={store} part="lower" path={path} />
          </Screen>
        )}
        {read && (
          <Screen id="strains" title="Strains" detail="At both stores, and only at one">
            <SideBySide store={store} part="strains" path={path} />
          </Screen>
        )}
        {read && (
          <Screen id="promotions" title="Promotions" figure={count(store.productsOnPromotion)} detail={share}>
            <Promotions store={store} />
          </Screen>
        )}
        <Screen id="reviews" title="Reviews" figure={store.googleRating === null ? '' : store.googleRating.toFixed(1)} detail={`${count(store.googleReviewCount ?? 0)} Google reviews`}>
          <Reviews store={store} path={path} />
        </Screen>
      </Screens>
    </div>
  );
}
