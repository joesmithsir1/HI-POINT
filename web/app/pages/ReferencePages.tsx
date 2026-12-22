import { AreaEvents } from '../parts/AreaEvents';
import { CompanyDirectory } from '../parts/CompanyDirectory';
import { Organizations } from '../parts/Organizations';
import { Screen } from '../parts/Screens';
import { TeamSchedules } from '../parts/TeamSchedules';
import { usePhone } from '../phone';

export function EventsPage({ path }: { path: string }) {
  const phone = usePhone();
  if (phone) {
    return (
      <div class="reference-page">
        <AreaEvents
          after={
            <Screen id="teams" title="St. Louis teams" detail="Cardinals, Blues and CITY SC schedules and standings">
              <TeamSchedules path={path} />
            </Screen>
          }
        />
      </div>
    );
  }
  return (
    <div class="reference-page">
      <AreaEvents />
      <TeamSchedules path={path} />
    </div>
  );
}

export function CompaniesPage() {
  if (usePhone()) {
    return (
      <div class="reference-page">
        <CompanyDirectory />
      </div>
    );
  }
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
