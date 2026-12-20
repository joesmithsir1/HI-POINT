import { SectionPlate } from '../parts/SectionPlate';
import { Wordmark } from '../parts/Wordmark';
import { useStores } from '../stores-store';
import { CompetitorsOverview } from './CompetitorsOverview';
import { HeadToHeadPage } from './HeadToHeadPage';
import { DemographicsPage } from './DemographicsPage';
import { MarketPage } from './MarketPage';
import { RegulationsPage } from './RegulationsPage';
import { ReviewsPage } from './ReviewsPage';
import { StorePage } from './StorePage';
import { Link } from '../router';
import { COMPETITOR_VIEWS, viewPath, type Section, type View } from '../sections';

const PLATES: Record<string, string[]> = {
  organizations: [
    'Nonprofits, charities and community organizations',
    'Cannabis-friendly businesses',
    'Local publications',
    'Cannabis organizations',
    'Government offices and authorities',
  ],
};

export function SectionPage({ section, view, trail }: { section: Section; view: View | null; trail: string[] }) {
  const path = view === null ? section.path : viewPath(view);
  const stores = useStores();
  const storeName = section.id === 'hi-pointe' ? 'Hi-Pointe Cannabis' : (view?.label ?? '');
  const store = stores?.find((candidate) => candidate.name === storeName);
  const isStorePage = section.id === 'hi-pointe' || (view !== null && !['overview', 'head-to-head', 'reviews'].includes(view.id));
  const plates = view === null && !isStorePage ? (PLATES[section.id] ?? []) : [];

  return (
    <div class="page">
      {section.id === 'hi-pointe' ? (
        <h1 class="page-wordmark">
          <Wordmark />
        </h1>
      ) : (
        <h1>{section.label}</h1>
      )}
      {view !== null && (
        <nav class="views" aria-label="Competitors">
          {COMPETITOR_VIEWS.map((candidate) => (
            <Link key={candidate.id} class="view-link" href={viewPath(candidate)} current={candidate.id === view.id}>
              {candidate.label}
            </Link>
          ))}
        </nav>
      )}
      {isStorePage && stores !== null && store === undefined && <p class="empty">No data has been loaded for this store yet.</p>}
      {isStorePage && store !== undefined && <StorePage key={store.id} store={store} path={path} />}
      {view?.id === 'overview' && <CompetitorsOverview path={path} />}
      {view?.id === 'head-to-head' && <HeadToHeadPage path={path} />}
      {view?.id === 'reviews' && <ReviewsPage path={path} />}
      {section.id === 'local-demographics' && <DemographicsPage path={path} />}
      {section.id === 'missouri-market-data' && <MarketPage path={path} />}
      {section.id === 'missouri-regulations' && <RegulationsPage trail={trail} />}
      {plates.length > 0 && (
        <div class="plate-grid">
          {plates.map((title) => (
            <SectionPlate key={`${path}:${title}`} title={title} path={path} />
          ))}
        </div>
      )}
    </div>
  );
}
