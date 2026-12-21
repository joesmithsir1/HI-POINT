import { AreaEvents } from '../parts/AreaEvents';
import { CompanyDirectory } from '../parts/CompanyDirectory';
import { Organizations } from '../parts/Organizations';
import { TeamSchedules } from '../parts/TeamSchedules';

export function EventsPage({ path }: { path: string }) {
  return (
    <div class="reference-page">
      <AreaEvents />
      <TeamSchedules path={path} />
    </div>
  );
}

export function CompaniesPage() {
  return (
    <div class="reference-page">
      <section class="plate reference-directory" aria-label="St. Louis cannabis companies">
        <CompanyDirectory />
      </section>
    </div>
  );
}

export function OrganizationsPage() {
  return (
    <div class="reference-page">
      <Organizations show="groups" />
    </div>
  );
}

export function OfficesPage() {
  return (
    <div class="reference-page">
      <Organizations show="offices" />
    </div>
  );
}
