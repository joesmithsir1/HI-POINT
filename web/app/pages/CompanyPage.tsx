import { useEffect, useState } from 'preact/hooks';
import { count } from '../format';
import { DEALS_HASH, DEALS_SCREEN } from '../house-promotions';
import { useCultivationStrains } from '../competitors-store';
import { withTransition } from '../motion';
import { usePhone } from '../phone';
import { CompanyProfile } from '../parts/CompanyProfile';
import { Crossword } from '../parts/Crossword';
import { CultivationStrains } from '../parts/CultivationStrains';
import { HoursToday } from '../parts/HoursToday';
import { HousePromotions } from '../parts/HousePromotions';
import { Screen, Screens, WhenClosed } from '../parts/Screens';
import { Wordmark } from '../parts/Wordmark';
import { useHash } from '../router';

type Tab = 'company' | 'deals';

const TABS: Array<[Tab, string]> = [
  ['company', 'Company'],
  ['deals', 'Deals and rewards'],
];

function PhoneCompany({ path }: { path: string }) {
  const strains = useCultivationStrains();
  return (
    <div class="store-page">
      <WhenClosed>
        <header class="phone-store is-home">
          <h1>
            <Wordmark />
          </h1>
          <span class="skyline" aria-hidden="true" />
          <HoursToday />
        </header>
      </WhenClosed>
      <Screens look="tiles" label="Hi-Pointe Cannabis">
        <Screen id="company" title="Company" detail="History, people, brands">
          <CompanyProfile path={path} />
        </Screen>
        <Screen id={DEALS_SCREEN} title="Deals and rewards" detail="Standing promotions">
          <HousePromotions />
        </Screen>
        <Screen id="strains" title="Strains" figure={strains === null ? '' : count(strains.strains.length)} detail="Grown in-house">
          <CultivationStrains />
        </Screen>
        <Screen id="crossword" title="Crossword" detail="Not a contest">
          <Crossword />
          <p class="basis phone-crossword-note">Tap the crossword to write a board.</p>
        </Screen>
      </Screens>
    </div>
  );
}

export function CompanyPage({ path }: { path: string }) {
  const hash = useHash();
  const phone = usePhone();
  const [tab, setTab] = useState<Tab>(hash === DEALS_HASH ? 'deals' : 'company');

  useEffect(() => {
    if (hash === DEALS_HASH) setTab('deals');
  }, [hash]);

  function choose(value: Tab): void {
    if (location.hash !== '') history.replaceState(history.state, '', location.pathname);
    void withTransition(() => setTab(value));
  }

  if (phone) return <PhoneCompany path={path} />;

  return (
    <div class="store-page">
      <HoursToday />
      <div class="segmented store-tabs" data-count={TABS.length} role="group" aria-label="Hi-Pointe Cannabis views">
        {TABS.map(([value, label]) => (
          <button key={value} type="button" class="segment" aria-pressed={tab === value} onClick={() => choose(value)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'company' ? <CompanyProfile path={path} /> : <HousePromotions />}
    </div>
  );
}
