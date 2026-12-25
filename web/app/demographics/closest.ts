import type { Demographics } from '../../../src/shared/api';
import type { MapContext } from './context';
import { homesOn, type Homes, type Point } from './dots';
import { mapFrame, type Shapes } from './projection';

export const MAP_WIDE = 760;
export const MAP_PAD = 14;

export type ClosestData = Demographics & { shapes: Shapes; context: MapContext | null };

const known = new WeakMap<ClosestData, Homes | null>();

function find(data: ClosestData): Homes | null {
  const frame = mapFrame(data.shapes, MAP_WIDE, MAP_PAD);
  const at = (place: { longitude: number; latitude: number }): Point => frame.point(place.longitude, place.latitude);
  const home = data.stores.find((store) => store.isHiPointe);
  const empty = data.context === null ? [] : [...data.context.parks, ...data.context.water].map((area) => area.rings);
  return home === undefined ? null : homesOn(frame, data.shapes, empty, at(home), [...data.stores.filter((store) => !store.isHiPointe), ...data.dispensaries].map(at));
}

export function homesOf(data: ClosestData): Homes | null {
  if (!known.has(data)) known.set(data, find(data));
  return known.get(data)!;
}

export function closestText(closest: number, all: number, where: string): string {
  if (all <= 0) return '';
  const share = Math.round((closest / all) * 100);
  const many = share < 1 ? 'Fewer than 1 in 100 consumers' : `${share < 50 ? 'Only about' : 'About'} ${share} in 100 consumers`;
  return `${many} ${where} live closer to Hi-Pointe than to any other dispensary.${share < 50 ? ' The rest need a reason to come.' : ''}`;
}
