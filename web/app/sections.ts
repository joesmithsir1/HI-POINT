export interface Section {
  id: string;
  path: string;
  label: string;
  title?: string;
  tile?: string;
}

export interface SectionGroup {
  title: string;
  sections: Section[];
}

export interface View {
  id: string;
  label: string;
}

export const MAIN_SECTIONS: Section[] = [
  { id: 'home', path: '/', label: 'Home' },
  { id: 'hi-pointe', path: '/hi-pointe', label: 'Hi-Pointe' },
  { id: 'competitors', path: '/competitors', label: 'Competitors' },
];

export const MARKET_GROUP: SectionGroup = {
  title: 'Customers and market',
  sections: [
    { id: 'best-targets', path: '/best-targets', label: 'Best targets', tile: 'Targets' },
    { id: 'map', path: '/map', label: 'St. Louis map', tile: 'Map' },
    { id: 'customer-groups', path: '/customer-groups', label: 'Customer groups', tile: 'Customers' },
    { id: 'local-demographics', path: '/local-demographics', label: 'Local demographics', tile: 'Demographics' },
    { id: 'missouri-market-data', path: '/missouri-market-data', label: 'Missouri market data', tile: 'Market data' },
  ],
};

export const REFERENCE_GROUPS: SectionGroup[] = [
  {
    title: 'St. Louis',
    sections: [
      { id: 'st-louis-events', path: '/st-louis-events', label: 'St. Louis events', tile: 'Events' },
      { id: 'st-louis-cannabis-companies', path: '/st-louis-cannabis-companies', label: 'Cannabis companies', title: 'St. Louis cannabis companies', tile: 'Companies' },
    ],
  },
  {
    title: 'Rules',
    sections: [{ id: 'missouri-regulations', path: '/missouri-regulations', label: 'Missouri regulations', tile: 'Regulations' }],
  },
  {
    title: 'Groups and offices',
    sections: [
      { id: 'organizations', path: '/organizations', label: 'Organizations', title: 'Business and community organizations' },
      { id: 'government-offices', path: '/government-offices', label: 'Government offices', title: 'Government offices and authorities', tile: 'Offices' },
    ],
  },
];

export const REFERENCE_SECTIONS: Section[] = REFERENCE_GROUPS.flatMap((group) => group.sections);

export const AI_SECTION: Section = { id: 'ai-chat', path: '/ai-chat', label: 'AI chat', tile: 'Ask AI' };

export const SECTIONS: Section[] = [...MAIN_SECTIONS, ...MARKET_GROUP.sections, ...REFERENCE_SECTIONS, AI_SECTION];

export function sectionTitle(section: Section): string {
  return section.title ?? section.label;
}

export const COMPETITOR_VIEWS: View[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'head-to-head', label: 'Head to head' },
  { id: 'edibles-by-thc', label: 'Edibles by THC' },
  { id: 'codes-hampton-avenue', label: 'CODES (Hampton Avenue)' },
  { id: 'root-66-dogtown', label: 'Root 66 (Dogtown)' },
  { id: 'swade-delmar', label: 'SWADE (Delmar)' },
  { id: 'kind-goods-hampton-avenue', label: 'Kind Goods (Hampton Avenue)' },
  { id: 'good-day-farm-clayton', label: 'Good Day Farm (Clayton)' },
  { id: 'key-missouri-richmond-heights', label: 'Key Missouri (Richmond Heights)' },
  { id: 'good-day-farm-central-west-end', label: 'Good Day Farm (Central West End)' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'st-louis-market', label: 'St. Louis market' },
];

const GENERAL_VIEWS = ['overview', 'head-to-head', 'edibles-by-thc', 'reviews', 'st-louis-market'];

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

export const REGULATIONS_PATH = '/missouri-regulations';

export type Route =
  | { kind: 'section'; section: Section; view: View | null; trail: string[] }
  | { kind: 'workspace' }
  | { kind: 'library' }
  | { kind: 'project'; id: number }
  | { kind: 'board'; id: number }
  | { kind: 'wall'; id: number }
  | { kind: 'endless-wall' }
  | { kind: 'not-found' };

export function matchRoute(path: string): Route {
  const clean = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  if (clean === '/workspace') return { kind: 'workspace' };
  if (clean === '/workspace/library') return { kind: 'library' };
  const project = /^\/workspace\/projects\/([1-9][0-9]{0,9})$/.exec(clean);
  if (project !== null) return { kind: 'project', id: Number(project[1]) };
  const board = /^\/workspace\/projects\/([1-9][0-9]{0,9})\/board$/.exec(clean);
  if (board !== null) return { kind: 'board', id: Number(board[1]) };
  if (clean === '/crossword-wall/endless') return { kind: 'endless-wall' };
  const wall = /^\/crossword-wall\/([1-9][0-9]{0,9})$/.exec(clean);
  if (wall !== null) return { kind: 'wall', id: Number(wall[1]) };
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
