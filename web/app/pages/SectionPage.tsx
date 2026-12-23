import { useStores } from '../stores-store';
import { usePhone } from '../phone';
import { PhoneCompetitors } from './PhoneCompetitors';
import { AiChatPage } from './AiChatPage';
import { CompetitorsOverview } from './CompetitorsOverview';
import { EdibleValuePage } from './EdibleValuePage';
import { HeadToHeadPage } from './HeadToHeadPage';
import { BestTargetsPage } from './BestTargetsPage';
import { CustomerGroupsPage } from './CustomerGroupsPage';
import { DemographicsPage } from './DemographicsPage';
import { MarketPage } from './MarketPage';
import { CompaniesPage, EventsPage, OfficesPage, OrganizationsPage } from './ReferencePages';
import { RegulationsPage } from './RegulationsPage';
import { ReviewsPage } from './ReviewsPage';
import { StLouisMarketPage } from './StLouisMarketPage';
import { StorePage } from './StorePage';
import { Link } from '../router';
import { generalViews, sectionTitle, storeNameParts, storeViews, viewPath, type Section, type View } from '../sections';

export function SectionPage({ section, view, trail }: { section: Section; view: View | null; trail: string[] }) {
  const path = view === null ? section.path : viewPath(view);
  const stores = useStores();
  const storeName = section.id === 'hi-pointe' ? 'Hi-Pointe Cannabis' : (view?.label ?? '');
  const store = stores?.find((candidate) => candidate.name === storeName);
  const isStorePage = section.id === 'hi-pointe' || (view !== null && storeViews().includes(view));

  const phone = usePhone();

  return (
    <div class="page">
      {section.id !== 'hi-pointe' && (
        <h1 class="page-title">
          <span>{sectionTitle(section)}</span>
        </h1>
      )}
      {view !== null && !phone && (
        <nav class="competitor-views" aria-label="Competitors">
          <div class="competitor-general">
            {generalViews().map((candidate) => (
              <Link key={candidate.id} class="view-link" href={viewPath(candidate)} current={candidate.id === view.id}>
                {candidate.label}
              </Link>
            ))}
          </div>
          <p class="competitor-views-title" id="competitor-stores-title">
            The competitors, nearest first
          </p>
          <div class="competitor-stores" role="group" aria-labelledby="competitor-stores-title">
            {storeViews().map((candidate, index) => {
              const { name, place } = storeNameParts(candidate.label);
              const miles = stores?.find((each) => each.name === candidate.label)?.milesFromHiPointe;
              return (
                <Link key={candidate.id} class="store-link" href={viewPath(candidate)} current={candidate.id === view.id}>
                  <span class="store-link-number" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span class="store-link-name">{name}</span>
                  <span class="store-link-place">
                    {place}
                    {miles === undefined ? '' : `, ${miles} miles`}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
      {isStorePage && stores !== null && store === undefined && <p class="empty">No data has been loaded for this store yet.</p>}
      {isStorePage && store !== undefined && <StorePage key={store.id} store={store} path={path} />}
      {view?.id === 'overview' && !phone && <CompetitorsOverview path={path} />}
      {view?.id === 'overview' && phone && <PhoneCompetitors path={path} />}
      {view?.id === 'head-to-head' && <HeadToHeadPage path={path} />}
      {view?.id === 'edibles-by-thc' && <EdibleValuePage path={path} />}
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
      {section.id === 'government-offices' && <OfficesPage />}
      {section.id === 'ai-chat' && <AiChatPage />}
    </div>
  );
}
