import type { Project, ProjectShape, ProjectSpot, ProjectThing, SpotKind } from './api';

export const MIDDLE = 0;

export const BASE_SPOTS: Array<{ kind: SpotKind; name: string }> = [
  { kind: 'who', name: 'Who' },
  { kind: 'where', name: 'Where' },
  { kind: 'do', name: 'What we do' },
  { kind: 'promotion', name: 'Promotion' },
  { kind: 'hear', name: 'How people hear' },
  { kind: 'cost', name: 'What it costs' },
];

const PART_KINDS: Record<string, SpotKind> = {
  Artists: 'who',
  'Another business': 'who',
  'Our staff': 'who',
  'Our customers': 'who',
  'A public event': 'where',
  'Something free or discounted': 'promotion',
  'Press and social media': 'hear',
};

export const spotForPart = (part: string): { kind: SpotKind; name: string } => {
  const kind = PART_KINDS[part];
  return kind === undefined ? { kind: 'other', name: part } : BASE_SPOTS.find((spot) => spot.kind === kind)!;
};

export function startingSpots(shape?: ProjectShape): Array<{ kind: SpotKind; name: string }> {
  if (shape === undefined || shape.parts.length === 0) return BASE_SPOTS;
  const wanted = shape.parts.map(spotForPart);
  return [...BASE_SPOTS.filter((spot) => spot.kind !== 'promotion' || wanted.includes(spot)), ...wanted.filter((spot) => spot.kind === 'other')];
}

export const thingsOn = (project: Pick<Project, 'things'>, spot: number): ProjectThing[] => project.things.filter((thing) => thing.spot === spot);

export function isFilled(project: Pick<Project, 'things' | 'partners' | 'ideaList' | 'costs' | 'budgetCents' | 'shopping'>, spot: ProjectSpot): boolean {
  if (thingsOn(project, spot.spot).length > 0) return true;
  if (spot.kind === 'who') return project.partners.length > 0;
  if (spot.kind === 'do') return project.ideaList.some((idea) => idea.status === 'kept');
  if (spot.kind === 'cost') return project.costs.length > 0 || project.budgetCents !== null || project.shopping.some((item) => item.priceCents !== null);
  return false;
}
