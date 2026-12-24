const STEP = /^[a-z0-9-]{1,80}$/;

export function trailOf(search: string): string[] {
  const steps = new URLSearchParams(search).get('go')?.split('.') ?? [];
  return steps.length <= 6 && steps.every((step) => STEP.test(step)) ? steps : [];
}

export function withTrail(path: string, trail: string[]): string {
  return trail.length === 0 ? path : `${path}?go=${trail.join('.')}`;
}

export function slugOf(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const CUSTOMER_PATHS = new Set(['/best-targets', '/customer-groups', '/local-demographics', '/map', '/missouri-market-data']);

export function parentPath(path: string, trail: string[]): string {
  if (trail.length > 0) return withTrail(path, trail.slice(0, -1));
  if (path.startsWith('/workspace/')) return '/workspace';
  if (CUSTOMER_PATHS.has(path)) return '/customers';
  const cut = path.lastIndexOf('/');
  return cut <= 0 ? '/' : path.slice(0, cut);
}

const HASH_SCREENS: Array<[string, RegExp]> = [
  ['/hi-pointe', /^#(deals)$/],
  ['/missouri-market-data', /^#market-([a-z-]+)$/],
];

export function phonePath(path: string): string {
  const [place = '', hash = ''] = path.split(/(?=#)/);
  const screen = HASH_SCREENS.find(([page]) => page === place)?.[1].exec(hash)?.[1];
  return screen === undefined ? path : withTrail(place, [screen]);
}
