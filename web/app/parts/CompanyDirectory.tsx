import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { AreaDispensary, Company, CompanyDirectory as Directory } from '../../../src/shared/api';
import {
  DIRECTORY_VIEWS,
  companyDispensaries,
  companyPin,
  companyTitle,
  dispensaryPin,
  ownershipCounts,
  place,
  searchBrands,
  searchCompanies,
  searchDispensaries,
  searchLicenses,
  type DirectoryView,
} from '../company-directory';
import { useCompanyDirectory } from '../competitors-store';
import { longDate } from '../dates';
import { barShare } from '../market/st-louis';
import { usePhone } from '../phone';
import { PinButton } from './PinButton';
import { LicenseChanges } from './StateChanges';
import { Screen, Screens } from './Screens';
import { centralTime, centralWeekday } from '../../shared/central-time';
import { minutesOf } from '../../../src/shared/store-hours';
import { matches, openState, servicesLine, type ServiceFilter } from '../store-services';
import { CompanyDetails, HoursChart, ServiceTiles, StoreEditor, StoreHours } from './StoreHours';

function useMinute(): { weekday: string; minute: number } {
  const read = (): { weekday: string; minute: number } => {
    const now = Math.floor(Date.now() / 1000);
    return { weekday: centralWeekday(now), minute: minutesOf(centralTime(now)) ?? 0 };
  };
  const [clock, setClock] = useState(read);
  useEffect(() => {
    const timer = setInterval(() => setClock(read()), 60000);
    return () => clearInterval(timer);
  }, []);
  return clock;
}

function Facts({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl class="panel-facts directory-facts">
      {rows
        .filter(([, value]) => value !== '')
        .flatMap(([label, value]) => [<dt key={`${label}:label`}>{label}</dt>, <dd key={`${label}:value`}>{value}</dd>])}
    </dl>
  );
}

function CompanyEntry({ company, dispensaries, details }: { company: Company; dispensaries: AreaDispensary[]; details: Directory['details'] }) {
  const stores = companyDispensaries(company, dispensaries);
  return (
    <details class="company-more directory-entry">
      <summary>
        <span class="company-more-mark" aria-hidden="true" />
        <span class="directory-name">
          {companyTitle(company)}
          <span class="directory-group">{company.ownershipGroup}</span>
        </span>
      </summary>
      <Facts
        rows={[
          ['Company', company.company],
          ['Home base', company.homeBase],
          ['Brands', company.brands.join(', ')],
          ['Grows its own flower', company.cultivation],
          ['Cultivation', company.cultivationLocation],
          ['Basis for ownership', company.basis],
          ['Dispensaries in the St. Louis area', stores.length === 0 ? '' : `${stores.length}: ${stores.map((store) => (store.city === '' ? 'No address on the state record' : store.city)).join(', ')}`],
        ]}
      />
      <CompanyDetails details={details} companyId={company.id} />
      <div class="directory-pin">
        <PinButton item={companyPin(company, stores.length)} />
      </div>
    </details>
  );
}

function DispensaryEntry({ dispensary, weekday, minute, onEdit }: { dispensary: AreaDispensary; weekday: string; minute: number; onEdit: () => void }) {
  const state = openState(dispensary, weekday, minute);
  const services = servicesLine(dispensary);
  return (
    <details class="company-more directory-entry">
      <summary>
        <span class="company-more-mark" aria-hidden="true" />
        <span class="directory-name">
          {dispensary.tradesAs}
          <span class="directory-group">
            {place(dispensary)}
            {dispensary.milesFromHiPointe === null ? '' : `. ${dispensary.milesFromHiPointe.toFixed(2)} miles from Hi-Pointe`}
          </span>
          {(state !== '' || services !== '') && (
            <span class="directory-status">
              {state !== '' && <span class={`open-state${state === 'Open now' ? ' open-state-open' : ''}`}>{state}</span>}
              {services !== '' && <span class="directory-services">{services}</span>}
            </span>
          )}
        </span>
      </summary>
      <StoreHours dispensary={dispensary} weekday={weekday} onEdit={onEdit} />
      <Facts
        rows={[
          ['Ownership group', dispensary.ownershipGroup],
          ['Operator', dispensary.operator],
          ['Operator grows its own flower', dispensary.growsOwnFlower],
          ['Name on the state record', dispensary.nameOnStateRecord],
          ['License', dispensary.license],
          ['County', dispensary.county],
          ['Phone', dispensary.phone],
        ]}
      />
      <div class="directory-pin">
        <PinButton item={dispensaryPin(dispensary)} />
      </div>
    </details>
  );
}

const PHONE_ROWS = 20;

function Loaded({ directory }: { directory: Directory }) {
  const [view, setView] = useState<DirectoryView>('companies');
  const [typed, setTyped] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [service, setService] = useState<ServiceFilter | null>(null);
  const [editing, setEditing] = useState<AreaDispensary | null>(null);
  const { weekday, minute } = useMinute();
  const phone = usePhone();
  const [rows, setRoom] = useState(PHONE_ROWS);
  const room = phone ? rows : Infinity;
  const counts = ownershipCounts(directory.dispensaries);
  const most = counts[0]?.dispensaries ?? 0;
  const companies = searchCompanies(directory.companies, typed, group);
  const dispensaries = searchDispensaries(directory.dispensaries, typed, group).filter((dispensary) => service === null || matches(dispensary, service, weekday, minute));
  const brands = searchBrands(directory.brands, typed, group);
  const licenses = searchLicenses(directory.licenses, typed);
  const found = { companies: companies.length, dispensaries: dispensaries.length, brands: brands.length, licenses: licenses.length };

  const lists = (view: DirectoryView): ComponentChildren => (
    <>
      {view === 'dispensaries' && (
        <>
          <ServiceTiles dispensaries={directory.dispensaries} weekday={weekday} minute={minute} chosen={service} onChoose={setService} />
          {!phone && <HoursChart dispensaries={directory.dispensaries} today={weekday} minute={minute} />}
        </>
      )}
      {found[view] === 0 && <p class="empty">Nothing matches. Clear the search, the ownership group or the service.</p>}
      {view === 'companies' && companies.slice(0, room).map((company) => <CompanyEntry key={company.id} company={company} dispensaries={directory.dispensaries} details={directory.details} />)}
      {view === 'dispensaries' && dispensaries.slice(0, room).map((dispensary) => <DispensaryEntry key={dispensary.id} dispensary={dispensary} weekday={weekday} minute={minute} onEdit={() => setEditing(dispensary)} />)}
      {view === 'brands' &&
        brands.slice(0, room).map((brand) => (
          <details class="company-more directory-entry" key={brand.id}>
            <summary>
              <span class="company-more-mark" aria-hidden="true" />
              <span class="directory-name">
                {brand.brand}
                <span class="directory-group">{brand.maker}</span>
              </span>
            </summary>
            <Facts
              rows={[
                ['Maker', brand.maker],
                ['Ownership group', brand.ownershipGroup],
                ['Maker grows in Missouri', brand.makerGrowsInMissouri],
              ]}
            />
          </details>
        ))}
      {view === 'licenses' &&
        licenses.slice(0, room).map((license) => (
          <details class="company-more directory-entry" key={license.id}>
            <summary>
              <span class="company-more-mark" aria-hidden="true" />
              <span class="directory-name">
                {license.originalLicensee}
                <span class="directory-group">{license.brandGrown}</span>
              </span>
            </summary>
            <Facts
              rows={[
                ['Original licensee, 2019', license.originalLicensee],
                ['Address', license.address],
                ['Operator today', license.operatorToday],
                ['Brand grown', license.brandGrown],
              ]}
            />
          </details>
        ))}
      {view === 'brands' && <p class="basis">Brands on shelves near Hi-Pointe.</p>}
      {view === 'licenses' && <p class="basis">The original 2019 St. Louis-area cultivation licensees and who operates each today.</p>}
      {found[view] > room && (
        <button data-hint="Shows the next entries in this list" class="button phone-add" type="button" onClick={() => setRoom(room + PHONE_ROWS)}>
          Show more, {found[view] - room} left
        </button>
      )}
    </>
  );
  const search = (
    <div class="search-row directory-search" role="search">
      <label class="visually-hidden" for="directory-search">
        Search companies, dispensaries, brands and cultivation licenses
      </label>
      <input id="directory-search" type="search" placeholder="Search a name, brand, city or owner" value={typed} onInput={(event) => setTyped(event.currentTarget.value)} />
    </div>
  );
  const owners = (
    <>
      <p class="basis directory-basis">
        {directory.dispensaries.length} dispensary entries in the seven-county St. Louis area on the state Verified Dispensary Map
        {directory.stateMapUpdatedOn === null ? '' : `, updated ${longDate(directory.stateMapUpdatedOn)}`}.
      </p>
      <h5>Who owns the {directory.dispensaries.length} dispensaries. Press a group to show only it.</h5>
      <div class="directory-groups" role="group" aria-label="Ownership group">
        {counts.map((entry) => (
          <button
            key={entry.group}
            type="button"
            class="directory-group-row"
            aria-pressed={group === entry.group}
            onClick={() => setGroup(group === entry.group ? null : entry.group)}
          >
            <span class="directory-group-name">{entry.group}</span>
            <span class="directory-group-count">{entry.dispensaries}</span>
            <span class="rank-track" aria-hidden="true">
              <span class="rank-fill" style={{ width: `${barShare(entry.dispensaries, most)}%` }} />
            </span>
          </button>
        ))}
      </div>
    </>
  );

  if (phone) {
    return (
      <>
        <Screens label="St. Louis cannabis companies">
          <Screen id="owners" title="Who owns the dispensaries" figure={String(counts.length)} detail={most === 0 ? 'Ownership groups' : `${counts[0]!.group} holds the most, ${most}`}>
            <section class="plate reference-directory">{owners}</section>
          </Screen>
          <Screen id="hours" title="Who is open today" detail="Hours of every dispensary near the store">
            <section class="plate reference-directory">
              <HoursChart dispensaries={directory.dispensaries} today={weekday} minute={minute} />
            </section>
          </Screen>
          <Screen id="license-changes" title="License changes" detail="New, moved, renamed and closed, last 90 days">
            <section class="plate reference-directory">
              <LicenseChanges />
            </section>
          </Screen>
          {DIRECTORY_VIEWS.map(([id, label]) => (
            <Screen key={id} id={id} title={label} figure={String(found[id])} detail={group === null ? undefined : `Only ${group}`}>
              <section class="plate reference-directory">
                {search}
                {group !== null && (
                  <button data-hint="Shows every ownership group again" class="button button-small directory-clear" type="button" onClick={() => setGroup(null)}>
                    Only {group}. Show all
                  </button>
                )}
                {lists(id)}
              </section>
            </Screen>
          ))}
        </Screens>
        <StoreEditor dispensary={editing} onClose={() => setEditing(null)} />
      </>
    );
  }

  return (
    <>
      {owners}
      <LicenseChanges />
      <div class="segmented directory-views" role="group" aria-label="List to show">
        {DIRECTORY_VIEWS.map(([id, label]) => (
          <button key={id} type="button" class="segment" aria-pressed={view === id} onClick={() => setView(id)}>
            {label} ({found[id]})
          </button>
        ))}
      </div>
      {search}
      {lists(view)}
      <StoreEditor dispensary={editing} onClose={() => setEditing(null)} />
    </>
  );
}

export function CompanyDirectory() {
  const directory = useCompanyDirectory();
  if (directory === null) return <p class="empty">Loading the companies.</p>;
  if (directory.dispensaries.length === 0 && directory.companies.length === 0) return <p class="empty">No companies have been loaded yet.</p>;
  return <Loaded directory={directory} />;
}
