import type { ComponentChildren } from 'preact';
import { MenuAnswer } from '../parts/MenuAnswer';
import { CompanyPage } from './CompanyPage';
import { CustomersPage } from './CustomersPage';
import { EveryMenuPage } from './EveryMenuPage';
import { Screen, Screens } from '../parts/Screens';
import { useStores } from '../stores-store';
import { usePhone } from '../phone';
import { Deals } from '../parts/Deals';
import { MenuChanges } from '../parts/MenuChanges';
import { PhoneCompetitors } from './PhoneCompetitors';
import { AiChatPage } from './AiChatPage';
import { CompetitorsOverview } from './CompetitorsOverview';
import { PriceHistoryPage } from './PriceHistoryPage';
import { BestTargetsPage } from './BestTargetsPage';
import { CustomerGroupsPage } from './CustomerGroupsPage';
import { DemographicsPage } from './DemographicsPage';
import { MarketPage } from './MarketPage';
import { CompaniesPage, EventsPage, OrganizationsPage } from './ReferencePages';
import { RegulationsPage } from './RegulationsPage';
import { ReviewsPage } from './ReviewsPage';
import { StLouisMarketPage } from './StLouisMarketPage';
import { StorePage } from './StorePage';
import { Link, navigate } from '../router';
import { COMPETITOR_VIEWS, CUSTOMER_SECTIONS, isStoreView, MENU_VIEWS, menuPath, sectionTitle, storeNameParts, storeViews, viewPath, type Section, type View } from '../sections';

interface Tab {
  id: string;
  href: string;
  label: string;
}

function Tabs({ label, tabs, current }: { label: string; tabs: Tab[]; current: string }) {
  return (
    <nav class="page-tabs" aria-label={label}>
      {tabs.map((tab) => (
        <Link key={tab.id} class="view-link" href={tab.href} current={tab.id === current}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

function MenuView({ view, path }: { view: View; path: string }): ComponentChildren {
  const home = useStores()?.find((store) => store.isHiPointe);
  switch (view.id) {
    case 'every-menu':
      return <EveryMenuPage path={path} />;
    case 'menu-changes':
      return <MenuChanges />;
    case 'price-history':
      return <PriceHistoryPage path={path} />;
    default:
      return home === undefined ? <p class="empty">Loading the menu.</p> : <MenuAnswer store={home} path={path} />;
  }
}

const MENU_DETAILS: Record<string, string> = {
  'what-to-change': 'What Hi-Pointe has too much of, too little of, or priced high',
  'every-menu': 'Hi-Pointe and each competitor, every product and price',
  'menu-changes': 'What changed at each store since the menu before',
  'price-history': 'What a product has cost, and which sale prices hold',
};

function PhoneMenus() {
  return (
    <Screens label="Menus">
      {MENU_VIEWS.map((each) => (
        <Screen key={each.id} id={each.id} title={each.label} detail={MENU_DETAILS[each.id]!}>
          <MenuView view={each} path={menuPath(each)} />
        </Screen>
      ))}
    </Screens>
  );
}

export function SectionPage({ section, view, trail }: { section: Section; view: View | null; trail: string[] }) {
  const inMenus = section.id === 'menus';
  const path = view === null ? section.path : inMenus ? menuPath(view) : viewPath(view);
  const stores = useStores();
  const competitors = storeViews(stores);
  const isStorePage = isStoreView(view);
  const store = isStorePage ? stores?.find((candidate) => candidate.name === competitors.find((each) => each.id === view?.id)?.label) : undefined;
  const isCustomers = CUSTOMER_SECTIONS.some((each) => each.id === section.id);
  const phone = usePhone();

  return (
    <div class="page">
      {section.id !== 'hi-pointe' && (
        <h1 class="page-title">
          <span>{sectionTitle(section)}</span>
        </h1>
      )}
      {isCustomers && !phone && (
        <Tabs label="Customers" tabs={[{ id: 'customers', href: '/customers', label: 'All' }, ...CUSTOMER_SECTIONS.map((each) => ({ id: each.id, href: each.path, label: each.label }))]} current={section.id} />
      )}
      {inMenus && view !== null && !phone && <Tabs label="Menus" tabs={MENU_VIEWS.map((each) => ({ ...each, href: menuPath(each) }))} current={view.id} />}
      {section.id === 'competitors' && view !== null && !phone && (
        <>
          {isStorePage ? (
            <nav class="store-switch" aria-label="Competitors">
              <Link class="button button-small" href="/competitors">
                All competitors
              </Link>
              <div class="field">
                <label class="visually-hidden" for="competitor-store">
                  Competitor
                </label>
                <select id="competitor-store" value={view.id} onChange={(event) => navigate(viewPath({ id: event.currentTarget.value, label: '' }))}>
                  {competitors.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.label}
                    </option>
                  ))}
                </select>
              </div>
            </nav>
          ) : (
            <nav class="competitor-stores" aria-label="Competitors, nearest first">
              <Link class="store-link is-all" href="/competitors" current>
                <span class="store-link-name">Hi-Pointe and all of them</span>
              </Link>
              {competitors.map((candidate) => {
                const { name, place } = storeNameParts(candidate.label);
                return (
                  <Link key={candidate.id} class="store-link" href={viewPath(candidate)} current={candidate.id === view.id}>
                    <span class="store-link-name">{name}</span>
                    <span class="store-link-place">{place}</span>
                  </Link>
                );
              })}
            </nav>
          )}
          {!isStorePage && <Tabs label="Hi-Pointe and all of them" tabs={COMPETITOR_VIEWS.map((each) => ({ ...each, href: viewPath(each) }))} current={view.id} />}
        </>
      )}
      {inMenus && view !== null && (phone && path === section.path ? <PhoneMenus /> : <MenuView view={view} path={path} />)}
      {section.id === 'hi-pointe' && <CompanyPage path={path} />}
      {section.id === 'customers' && <CustomersPage />}
      {isStorePage && stores !== null && store === undefined && <p class="empty">This store is not one of the competitors on this site.</p>}
      {store !== undefined && <StorePage key={store.id} store={store} path={path} />}
      {view?.id === 'overview' && !phone && <CompetitorsOverview path={path} />}
      {view?.id === 'overview' && phone && <PhoneCompetitors path={path} />}
      {view?.id === 'promotions' && <Deals />}
      {view?.id === 'reviews' && <ReviewsPage path={path} />}
      {view?.id === 'st-louis-market' && <StLouisMarketPage path={path} />}
      {section.id === 'local-demographics' && <DemographicsPage path={path} />}
      {section.id === 'best-targets' && <BestTargetsPage path={path} />}
      {section.id === 'customer-groups' && <CustomerGroupsPage path={path} />}
      {section.id === 'missouri-market-data' && <MarketPage path={path} />}
      {section.id === 'missouri-regulations' && <RegulationsPage trail={trail} />}
      {section.id === 'st-louis-events' && <EventsPage path={path} />}
      {section.id === 'st-louis-cannabis-companies' && <CompaniesPage />}
      {section.id === 'organizations' && <OrganizationsPage />}
      {section.id === 'ai-chat' && <AiChatPage />}
    </div>
  );
}
