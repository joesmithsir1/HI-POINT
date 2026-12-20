export interface Section {
  id: string;
  path: string;
  label: string;
}

export interface View {
  id: string;
  label: string;
}

export const SECTIONS: Section[] = [
  { id: 'home', path: '/', label: 'Home' },
  { id: 'hi-pointe', path: '/hi-pointe', label: 'Hi-Pointe' },
  { id: 'competitors', path: '/competitors', label: 'Competitors' },
  { id: 'local-demographics', path: '/local-demographics', label: 'Local demographics' },
  { id: 'missouri-market-data', path: '/missouri-market-data', label: 'Missouri market data' },
  { id: 'missouri-regulations', path: '/missouri-regulations', label: 'Missouri regulations' },
];

export const COMPETITOR_VIEWS: View[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'head-to-head', label: 'Head to head' },
  { id: 'codes-hampton-avenue', label: 'CODES (Hampton Avenue)' },
  { id: 'key-missouri-richmond-heights', label: 'Key Missouri (Richmond Heights)' },
  { id: 'kind-goods-hampton-avenue', label: 'Kind Goods (Hampton Avenue)' },
  { id: 'good-day-farm-clayton', label: 'Good Day Farm (Clayton)' },
  { id: 'good-day-farm-central-west-end', label: 'Good Day Farm (Central West End)' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'st-louis-market', label: 'St. Louis market' },
];

const GENERAL_VIEWS = ['overview', 'head-to-head', 'reviews', 'st-louis-market'];

export function generalViews(): View[] {
  return COMPETITOR_VIEWS.filter((view) => GENERAL_VIEWS.includes(view.id));
}

export function storeViews(): View[] {
  return COMPETITOR_VIEWS.filter((view) => !GENERAL_VIEWS.includes(view.id));
}

export function storeNameParts(label: string): { name: string; place: string } {
  const parts = /^(.*) \((.*)\)$/.exec(label);
  return parts === null ? { name: label, place: '' } : { name: parts[1]!, place: parts[2]! };
}

export const PHONE_BAR_SECTIONS = 3;

export const REGULATIONS_PATH = '/missouri-regulations';

export type Route =
  | { kind: 'section'; section: Section; view: View | null; trail: string[] }
  | { kind: 'workspace' }
  | { kind: 'library' }
  | { kind: 'project'; id: number }
  | { kind: 'not-found' };

export function matchRoute(path: string): Route {
  const clean = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  if (clean === '/workspace') return { kind: 'workspace' };
  if (clean === '/workspace/library') return { kind: 'library' };
  const project = /^\/workspace\/projects\/([1-9][0-9]{0,9})$/.exec(clean);
  if (project !== null) return { kind: 'project', id: Number(project[1]) };
  if (clean === '/competitors' || clean.startsWith('/competitors/')) {
    const section = SECTIONS.find((candidate) => candidate.id === 'competitors')!;
    const viewId = clean === '/competitors' ? 'overview' : clean.slice('/competitors/'.length);
    const view = COMPETITOR_VIEWS.find((candidate) => candidate.id === viewId);
    return view === undefined ? { kind: 'not-found' } : { kind: 'section', section, view, trail: [] };
  }
  const rules = /^\/missouri-regulations\/([a-z0-9-]{1,80})(?:\/([a-z0-9-]{1,80}))?$/.exec(clean);
  if (rules !== null) {
    const section = SECTIONS.find((candidate) => candidate.path === REGULATIONS_PATH)!;
    return { kind: 'section', section, view: null, trail: rules[2] === undefined ? [rules[1]!] : [rules[1]!, rules[2]] };
  }
  const section = SECTIONS.find((candidate) => candidate.path === clean);
  return section === undefined ? { kind: 'not-found' } : { kind: 'section', section, view: null, trail: [] };
}

export function viewPath(view: View): string {
  return view.id === 'overview' ? '/competitors' : `/competitors/${view.id}`;
}
