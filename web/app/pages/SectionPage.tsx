import { SectionPlate } from '../parts/SectionPlate';
import { useStores } from '../stores-store';
import { StorePage } from './StorePage';
import { Link } from '../router';
import { COMPETITOR_VIEWS, viewPath, type Section, type View } from '../sections';

const PLATES: Record<string, string[]> = {
  'local-demographics': ['Map', 'Zip codes', 'State report data for nearby districts'],
  'missouri-market-data': ['State reports'],
  'missouri-regulations': ['Dispensary', 'Cultivation', 'Manufacturing', 'Marketing and advertising'],
  organizations: [
    'Nonprofits, charities and community organizations',
    'Cannabis-friendly businesses',
    'Local publications',
    'Cannabis organizations',
    'Government offices and authorities',
  ],
};

function competitorPlates(view: View): string[] {
  if (view.id === 'overview') return ['Area overview'];
  if (view.id === 'head-to-head') return COMPETITOR_VIEWS.slice(2, 7).map((competitor) => `Hi-Pointe and ${competitor.label}`);
  return ['Hi-Pointe Cannabis', ...COMPETITOR_VIEWS.slice(2, 7).map((competitor) => competitor.label)];
}

export function SectionPage({ section, view }: { section: Section; view: View | null }) {
  const path = view === null ? section.path : viewPath(view);
  const stores = useStores();
  const storeName = section.id === 'hi-pointe' ? 'Hi-Pointe Cannabis' : (view?.label ?? '');
  const store = stores?.find((candidate) => candidate.name === storeName);
  const isStorePage = section.id === 'hi-pointe' || (view !== null && !['overview', 'head-to-head', 'reviews'].includes(view.id));
  const plates = isStorePage ? [] : view === null ? (PLATES[section.id] ?? []) : competitorPlates(view);

  return (
    <div class="page">
      <h1>{section.label}</h1>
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
