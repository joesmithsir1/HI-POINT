import { milesBetween } from './best-targets';
import neighborhoods from './data/neighborhoods.json';
import type { ClosestData } from './demographics/closest';
import { inside } from './demographics/dots';
import type { Ring } from './demographics/projection';
import { homeSpots, placesOf, type LonLat, type Place, type Rival } from './store-to-beat';

const MILES_A_DEGREE = 69.093;
const TURNS = 720;
const REACH = 12;
const STREET_STEP = 0.02;
const STREET_LEAST = 0.4;
const STREETS = 6;
const ZIP_LEAST = 0.05;
const NAME_LEAST = 0.1;
const NAMES = 5;
const LOCAL_NAMES: Record<string, string> = { 'I-64': 'Highway 40 (I-64)' };

export function winArea(data: ClosestData, place: Place, farther: number): Ring {
  const home = data.stores.find((store) => store.isHiPointe);
  if (home === undefined) return [];
  const squeeze = Math.cos((place.at[1] * Math.PI) / 180) * MILES_A_DEGREE;
  const from = ([longitude, latitude]: LonLat): [number, number] => [(longitude - place.at[0]) * squeeze, (latitude - place.at[1]) * MILES_A_DEGREE];
  const others = placesOf(data).map((other) => from(other.at)).filter(([x, y]) => Math.hypot(x, y) > 1e-6);
  const [homeX, homeY] = from([home.longitude, home.latitude]);
  const apart = Math.hypot(homeX, homeY);
  const away = Math.atan2(-homeY, -homeX);
  const outer: Ring = [];
  const inner: Ring = [];
  const at = (angle: number, miles: number): LonLat => [place.at[0] + (Math.cos(angle) * miles) / squeeze, place.at[1] + (Math.sin(angle) * miles) / MILES_A_DEGREE];
  for (let turn = 0; turn <= TURNS; turn += 1) {
    const angle = away + (turn / TURNS) * 2 * Math.PI;
    const [x, y] = [Math.cos(angle), Math.sin(angle)];
    let far = REACH;
    for (const other of others) {
      const toward = other[0] * x + other[1] * y;
      if (toward > 0) far = Math.min(far, (other[0] ** 2 + other[1] ** 2) / (2 * toward));
    }
    const toHome = farther + homeX * x + homeY * y;
    const near = apart <= farther ? 0 : toHome <= 0 ? far : Math.min(far, (apart ** 2 - farther ** 2) / (2 * toHome));
    outer.push(at(angle, far));
    inner.push(at(angle, near));
  }
  return [...outer, ...inner.reverse()];
}

export interface AdArea {
  zip: string;
  spend: number;
  names: string[];
}

export function adAreas(data: ClosestData, rival: Rival, farther: number): AdArea[] {
  const spots = homeSpots(data);
  return rival.zips
    .filter((each) => each.spend >= rival.spend * ZIP_LEAST)
    .map((each) => {
      const near = neighborhoods.filter((entry) => entry.zip === each.zip).map((entry) => ({ name: entry.name, at: entry.at as LonLat, homes: 0 }));
      const mine = near.length === 0 ? [] : (spots[each.zip] ?? []).filter((spot) => spot.place.key === rival.place.key && spot.farther <= farther);
      for (const spot of mine) near.reduce((best, entry) => (milesBetween(spot.at, entry.at) < milesBetween(spot.at, best.at) ? entry : best)).homes += 1;
      return { ...each, names: near.filter((entry) => entry.homes >= mine.length * NAME_LEAST && entry.homes > 0).sort((a, b) => b.homes - a.homes).slice(0, NAMES).map((entry) => entry.name) };
    });
}

export interface AdStreet {
  name: string;
  along: Array<{ at: LonLat; angle: number }>;
}

export function streetsThrough(data: ClosestData, rival: Rival, ring: Ring): AdStreet[] {
  const shapes = rival.zips.map((each) => data.shapes[each.zip] ?? []);
  const within = (at: LonLat): boolean => inside(at, [ring]) && shapes.some((rings) => inside(at, rings));
  return (data.context?.roads ?? [])
    .map((road) => {
      const found: Array<{ at: LonLat; angle: number }> = [];
      let miles = 0;
      for (const line of road.lines) {
        for (let index = 1; index < line.length; index += 1) {
          const [start, end] = [line[index - 1]!, line[index]!];
          const long = milesBetween(start, end);
          const steps = Math.max(1, Math.round(long / STREET_STEP));
          const [across, up] = [(end[0] - start[0]) * Math.cos((start[1] * Math.PI) / 180), end[1] - start[1]];
          const angle = Math.atan(-up / (across === 0 ? 1e-9 : across)) * (180 / Math.PI);
          for (let step = 0; step < steps; step += 1) {
            const part = (step + 0.5) / steps;
            const at: LonLat = [start[0] + (end[0] - start[0]) * part, start[1] + (end[1] - start[1]) * part];
            if (!within(at)) continue;
            miles += long / steps;
            found.push({ at, angle });
          }
        }
      }
      return { name: LOCAL_NAMES[road.name] ?? road.name, miles, along: found };
    })
    .filter((road) => road.miles >= STREET_LEAST)
    .sort((a, b) => b.miles - a.miles)
    .slice(0, STREETS)
    .map(({ name, along }) => ({ name, along }));
}
