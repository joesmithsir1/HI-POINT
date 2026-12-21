import { useState } from 'preact/hooks';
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
import { PinButton } from './PinButton';

function Facts({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl class="panel-facts directory-facts">
      {rows
        .filter(([, value]) => value !== '')
        .flatMap(([label, value]) => [<dt key={`${label}:label`}>{label}</dt>, <dd key={`${label}:value`}>{value}</dd>])}
    </dl>
  );
}

function CompanyEntry({ company, dispensaries }: { company: Company; dispensaries: AreaDispensary[] }) {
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
      <div class="directory-pin">
        <PinButton item={companyPin(company, stores.length)} />
      </div>
    </details>
  );
}

function DispensaryEntry({ dispensary }: { dispensary: AreaDispensary }) {
  return (
    <details class="company-more directory-entry">
      <summary>
        <span class="company-more-mark" aria-hidden="true" />
        <span class="directory-name">
          {dispensary.tradesAs}
          <span class="directory-group">{place(dispensary)}</span>
        </span>
      </summary>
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

function Loaded({ directory }: { directory: Directory }) {
  const [view, setView] = useState<DirectoryView>('companies');
  const [typed, setTyped] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const counts = ownershipCounts(directory.dispensaries);
  const most = counts[0]?.dispensaries ?? 0;
  const companies = searchCompanies(directory.companies, typed, group);
  const dispensaries = searchDispensaries(directory.dispensaries, typed, group);
  const brands = searchBrands(directory.brands, typed, group);
  const licenses = searchLicenses(directory.licenses, typed);
  const found = { companies: companies.length, dispensaries: dispensaries.length, brands: brands.length, licenses: licenses.length };

  return (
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
      <div class="segmented directory-views" role="group" aria-label="List to show">
        {DIRECTORY_VIEWS.map(([id, label]) => (
          <button key={id} type="button" class="segment" aria-pressed={view === id} onClick={() => setView(id)}>
            {label} ({found[id]})
          </button>
        ))}
      </div>
      <div class="search-row directory-search" role="search">
        <label class="visually-hidden" for="directory-search">
          Search companies, dispensaries, brands and cultivation licenses
        </label>
        <input id="directory-search" type="search" placeholder="Search a name, brand, city or owner" value={typed} onInput={(event) => setTyped(event.currentTarget.value)} />
      </div>
      {found[view] === 0 && <p class="empty">Nothing matches. Clear the search or the ownership group.</p>}
      {view === 'companies' && companies.map((company) => <CompanyEntry key={company.id} company={company} dispensaries={directory.dispensaries} />)}
      {view === 'dispensaries' && dispensaries.map((dispensary) => <DispensaryEntry key={dispensary.id} dispensary={dispensary} />)}
      {view === 'brands' &&
        brands.map((brand) => (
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
        licenses.map((license) => (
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
    </>
  );
}

export function CompanyDirectory() {
  const directory = useCompanyDirectory();
  if (directory === null) return <p class="empty">Loading the companies.</p>;
  if (directory.dispensaries.length === 0 && directory.companies.length === 0) return <p class="empty">No companies have been loaded yet.</p>;
  return <Loaded directory={directory} />;
}
