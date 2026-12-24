import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { StoreSummary } from '../../../src/shared/api';
import { count, percentOf } from '../format';
import { DEALS_HASH, DEALS_SCREEN } from '../house-promotions';
import { useHousePromotions } from '../house-promotions-store';
import { useCultivationStrains, useMenuFit } from '../competitors-store';
import { joined, verdicts, worstFirst, edges } from '../menu-fit';
import { withTransition } from '../motion';
import { usePhone } from '../phone';
import { BeatThem } from '../parts/BeatThem';
import { CompanyProfile } from '../parts/CompanyProfile';
import { Crossword } from '../parts/Crossword';
import { CultivationStrains } from '../parts/CultivationStrains';
import { MenuAnswer } from '../parts/MenuAnswer';
import { MenuBrowser } from '../parts/MenuBrowser';
import { HousePromotions } from '../parts/HousePromotions';
import { PricePoints } from '../parts/PricePoints';
import { PromotionList } from '../parts/PromotionList';
import { Screen, Screens, WhenClosed } from '../parts/Screens';
import { Wordmark } from '../parts/Wordmark';
import { useHash } from '../router';

type Tab = 'company' | 'deals' | 'summary' | 'price-points' | 'menu' | 'promotions';

const TABS: Array<[Tab, string]> = [
  ['summary', 'How to beat them'],
  ['price-points', 'Price points'],
  ['menu', 'Menu'],
  ['promotions', 'Promotions'],
];

function Summary({ store, path }: { store: StoreSummary; path: string }) {
  return store.isHiPointe ? <MenuAnswer store={store} path={path} /> : <BeatThem store={store} path={path} />;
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
  const fit = useMenuFit();
  const found = fit === null ? [] : store.isHiPointe ? worstFirst(verdicts(fit)).map((verdict) => verdict.category) : edges(fit, store.id).ours.map((edge) => edge.need.short);
  const answer = joined(found.slice(0, 3)).replace(/^./, (letter) => letter.toUpperCase());
  const shared = [
    <Screen key="summary" id="summary" title={store.isHiPointe ? 'What to change' : 'How to beat them'} detail={answer}>
      <Summary store={store} path={path} />
    </Screen>,
    ...(store.menuCapturedOn === null ? [] : [<Screen key="menu" id="menu" title="Menu" figure={count(store.productsListed)} detail="Products listed">
      <Panel store={store} title="menu">
        <MenuBrowser store={store} />
      </Panel>
    </Screen>,
    <Screen key="price-points" id="price-points" title="Price points" detail="Every price, by category">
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
        {shared[0]}
        {store.isHiPointe && (
          <Screen id="company" title="Company" detail="History, people, brands">
            <CompanyProfile path={path} />
          </Screen>
        )}
        {store.isHiPointe && (
          <Screen id={DEALS_SCREEN} title="Deals and rewards" detail="Standing promotions">
            <HousePromotions />
          </Screen>
        )}
        {shared.slice(1)}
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
  const tabs: Array<[Tab, string]> = store.isHiPointe ? [['summary', 'What to change'], ['company', 'Company'], ['deals', 'Deals and rewards'], ...TABS.slice(1)] : store.menuCapturedOn === null ? TABS.slice(0, 1) : TABS;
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
