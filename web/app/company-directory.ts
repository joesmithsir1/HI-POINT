import type { AreaBrand, AreaDispensary, Company, CultivationLicense, PinInput } from '../../src/shared/api';

export type DirectoryView = 'companies' | 'dispensaries' | 'brands' | 'licenses';

export const DIRECTORY_VIEWS: Array<[DirectoryView, string]> = [
  ['companies', 'Companies'],
  ['dispensaries', 'Dispensaries'],
  ['brands', 'Brands'],
  ['licenses', 'Cultivation licenses'],
];

function wordsOf(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter((word) => word !== '');
}

function holds(parts: string[], query: string): boolean {
  const text = parts.join(' ').toLowerCase();
  return wordsOf(query).every((word) => text.includes(word));
}

export function ownershipCounts(dispensaries: AreaDispensary[]): Array<{ group: string; dispensaries: number }> {
  const found = new Map<string, number>();
  for (const dispensary of dispensaries) found.set(dispensary.ownershipGroup, (found.get(dispensary.ownershipGroup) ?? 0) + 1);
  return [...found.entries()].map(([group, count]) => ({ group, dispensaries: count })).sort((a, b) => b.dispensaries - a.dispensaries || a.group.localeCompare(b.group));
}

export function companyTitle(company: Company): string {
  return company.tradesAs.length === 0 ? company.company : company.tradesAs.join(' and ');
}

export function companyDispensaries(company: Company, dispensaries: AreaDispensary[]): AreaDispensary[] {
  const names = company.tradesAs.map((name) => name.toLowerCase());
  return dispensaries.filter((dispensary) => names.some((name) => dispensary.tradesAs.toLowerCase().startsWith(name)));
}

export function searchCompanies(companies: Company[], query: string, group: string | null): Company[] {
  return companies.filter(
    (company) =>
      (group === null || company.ownershipGroup === group) &&
      holds([company.company, ...company.tradesAs, company.homeBase, ...company.brands, company.cultivationLocation, company.basis, company.ownershipGroup], query),
  );
}

export function searchDispensaries(dispensaries: AreaDispensary[], query: string, group: string | null): AreaDispensary[] {
  return dispensaries.filter(
    (dispensary) =>
      (group === null || dispensary.ownershipGroup === group) &&
      holds([dispensary.tradesAs, dispensary.nameOnStateRecord, dispensary.operator, dispensary.address, dispensary.city, dispensary.county, dispensary.license, dispensary.ownershipGroup], query),
  );
}

export function searchBrands(brands: AreaBrand[], query: string, group: string | null): AreaBrand[] {
  return brands.filter((brand) => (group === null || brand.ownershipGroup === group) && holds([brand.brand, brand.maker, brand.ownershipGroup], query));
}

export function searchLicenses(licenses: CultivationLicense[], query: string): CultivationLicense[] {
  return licenses.filter((license) => holds([license.originalLicensee, license.address, license.operatorToday, license.brandGrown], query));
}

export function place(dispensary: AreaDispensary): string {
  if (dispensary.address === '') return 'No store address on the state record';
  return dispensary.city === '' ? dispensary.address : `${dispensary.address}, ${dispensary.city}`;
}

export function companyPin(company: Company, stores: number): PinInput {
  const facts = [
    company.ownershipGroup,
    company.homeBase === '' ? '' : `Home base: ${company.homeBase}`,
    company.brands.length === 0 ? '' : `Brands: ${company.brands.join(', ')}`,
    stores === 0 ? '' : `Dispensaries in the St. Louis area: ${stores}`,
  ];
  return { itemKey: `area-company:${company.id}`, title: companyTitle(company).slice(0, 200), detail: facts.filter((fact) => fact !== '').join('. ').slice(0, 1000), path: '/' };
}

export function dispensaryPin(dispensary: AreaDispensary): PinInput {
  const facts = [place(dispensary), dispensary.ownershipGroup, dispensary.operator === '' ? '' : `Operator: ${dispensary.operator}`, dispensary.phone];
  return { itemKey: `area-dispensary:${dispensary.id}`, title: dispensary.tradesAs.slice(0, 200), detail: facts.filter((fact) => fact !== '').join('. ').slice(0, 1000), path: '/' };
}

