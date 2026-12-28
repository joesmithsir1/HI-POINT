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
