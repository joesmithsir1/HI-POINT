import { SectionPlate } from '../parts/SectionPlate';
import { Link } from '../router';
import { COMPETITOR_VIEWS, viewPath, type Section, type View } from '../sections';

const PLATES: Record<string, string[]> = {
  'hi-pointe': ['Menu', 'Promotions'],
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
  if (view.id === 'reviews') return ['Hi-Pointe Cannabis', ...COMPETITOR_VIEWS.slice(2, 7).map((competitor) => competitor.label)];
  return ['Menu', 'Promotions'];
}

export function SectionPage({ section, view }: { section: Section; view: View | null }) {
  const path = view === null ? section.path : viewPath(view);
  const plates = view === null ? (PLATES[section.id] ?? []) : competitorPlates(view);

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
      <div class="plate-grid">
        {plates.map((title) => (
          <SectionPlate key={`${path}:${title}`} title={title} path={path} />
        ))}
      </div>
    </div>
  );
}
