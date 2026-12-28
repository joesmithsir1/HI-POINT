import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { StoreStanding, Traffic, TrafficCount } from '../../../src/shared/api';
import { currentTheme } from '../../shared/theme';
import { demandByZip, type ZipDemand } from '../best-targets';
import { carSales, DAYS_A_MONTH, stopsNeeded, WEEKS_A_MONTH, type Setup } from '../car-sales';
import { useCustomerGroups } from '../customer-groups-store';
import { dollars, roughly } from '../customer-groups';
import indexAddress from '../data/st-louis.json?url';
import groundAddress from '../data/st-louis.bin?url';
import { rounded } from '../demographics/consumers';
import { useDemographics } from '../demographics-store';
import { count } from '../format';
import { useMarket } from '../market-store';
import { compass, degreesOf, groundMarks, nearestMark, placed, type MapMark } from '../map3d/labels';
import { draggedBy, onGround, zoomedAt, kept, type Camera, type Sight } from '../map3d/camera';
import { insideRings, toMeters, type GroundIndex, type Point } from '../map3d/ground';
import { DARK, LIGHT, Scene, type Post } from '../map3d/scene';
import { CARS_VIEW, countKey, groupAsked, estimatedSales, EVERYONE, GROUP_PICKS, MAP_VALUES, middleOf, NEAR_VIEW, PHONE_NEAR_VIEW, STORE_VIEW, storeSpots, trafficLines, valueMark, valueOf, valueText, WHOLE_VIEW, zipFacts, type MapValue, type StoreSpot } from '../map-view';
import { timeOf } from '../open-hours';
import { usePhone } from '../phone';
import { goBack, navigate } from '../router';
import { roadLabel } from '../traffic';
import { useTraffic } from '../traffic-store';
import { useMonthlySales } from '../store-sales-store';
import { PinButton } from '../parts/PinButton';

type Panel = 'show' | 'cars' | 'details' | null;
type Picked = { kind: 'zip'; zip: string } | { kind: 'store'; spot: StoreSpot } | { kind: 'road'; id: number };

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const FIRST_SETUP: Setup = { roads: [], days: [4], fromHour: 16, toHour: 19, stops: 2, sale: 50.56 };
const LABEL_POOL = 90;

function useGround(): { index: GroundIndex | null; buffer: ArrayBuffer | null; failed: boolean } {
  const [ground, setGround] = useState<{ index: GroundIndex | null; buffer: ArrayBuffer | null; failed: boolean }>({ index: null, buffer: null, failed: false });
  useEffect(() => {
    void Promise.all([fetch(indexAddress).then((response) => (response.ok ? (response.json() as Promise<GroundIndex>) : Promise.reject(new Error()))), fetch(groundAddress).then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error())))])
      .then(([index, buffer]) => setGround({ index, buffer, failed: false }))
      .catch(() => setGround({ index: null, buffer: null, failed: true }));
  }, []);
  return ground;
}

function steer(canvas: HTMLCanvasElement, scene: Scene, onPress: (x: number, y: number) => void): () => void {
  const fingers = new Map<number, Point>();
  let moved = 0;
  let turning = false;
  const spot = (event: PointerEvent | WheelEvent): Point => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  const size = (): [number, number] => [canvas.clientWidth, canvas.clientHeight];
  const pair = (): { middle: Point; gap: number; angle: number } => {
    const [a, b] = [...fingers.values()] as [Point, Point];
    return { middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], gap: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  };
  const down = (event: PointerEvent): void => {
    canvas.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, spot(event));
    if (fingers.size === 1) {
      moved = 0;
      turning = event.button === 2 || event.shiftKey || event.ctrlKey;
    } else moved = 99;
    scene.halt();
  };
  const move = (event: PointerEvent): void => {
    const before = fingers.get(event.pointerId);
    if (before === undefined) return;
    const now = spot(event);
    if (fingers.size === 1) {
      moved += Math.hypot(now[0] - before[0], now[1] - before[1]);
      fingers.set(event.pointerId, now);
      if (moved < 5) return;
      if (turning) scene.move(kept({ ...scene.camera, heading: scene.camera.heading + (now[0] - before[0]) * 0.006, pitch: scene.camera.pitch + (now[1] - before[1]) * 0.005 }));
      else scene.move(draggedBy(scene.camera, ...size(), before, now));
      return;
    }
    if (fingers.size !== 2) return;
    const from = pair();
    fingers.set(event.pointerId, now);
    const to = pair();
    const turn = Math.atan2(Math.sin(to.angle - from.angle), Math.cos(to.angle - from.angle));
    const closer = zoomedAt(scene.camera, ...size(), to.middle[0], to.middle[1], from.gap / to.gap);
    scene.move(kept({ ...closer, heading: closer.heading - turn, pitch: closer.pitch + (to.middle[1] - from.middle[1]) * 0.006 }));
  };
  const up = (event: PointerEvent): void => {
    if (!fingers.delete(event.pointerId)) return;
    if (fingers.size === 0 && moved < 5 && event.type === 'pointerup') onPress(...spot(event));
  };
  const wheel = (event: WheelEvent): void => {
    event.preventDefault();
    const amount = event.deltaMode === 1 ? event.deltaY * 30 : event.deltaY;
    scene.move(zoomedAt(scene.camera, ...size(), ...spot(event), Math.exp(Math.max(-240, Math.min(240, amount)) * 0.0016)));
  };
  const menu = (event: Event): void => event.preventDefault();
  const key = (event: KeyboardEvent): void => {
    const step = scene.camera.distance * 0.12;
    const { heading } = scene.camera;
    const go = (ahead: number, across: number): Partial<Camera> => ({ x: scene.camera.x + Math.sin(heading) * ahead + Math.cos(heading) * across, y: scene.camera.y + Math.cos(heading) * ahead - Math.sin(heading) * across });
    const moves: Record<string, Partial<Camera>> = {
      ArrowUp: go(step, 0), ArrowDown: go(-step, 0), ArrowLeft: go(0, -step), ArrowRight: go(0, step),
      '+': { distance: scene.camera.distance * 0.8 }, '=': { distance: scene.camera.distance * 0.8 }, '-': { distance: scene.camera.distance * 1.25 },
      q: { heading: heading - 0.15 }, e: { heading: heading + 0.15 }, r: { pitch: scene.camera.pitch + 0.1 }, f: { pitch: scene.camera.pitch - 0.1 },
    };
    const change = moves[event.key];
    if (change === undefined) return;
    event.preventDefault();
    scene.move(kept({ ...scene.camera, ...change }));
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('contextmenu', menu);
  canvas.addEventListener('keydown', key);
  return () => {
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
    canvas.removeEventListener('wheel', wheel);
    canvas.removeEventListener('contextmenu', menu);
    canvas.removeEventListener('keydown', key);
  };
}

function writeLabels(holder: HTMLElement, marks: MapMark[], camera: Camera, sight: Sight): void {
  const shown = placed(marks, camera, sight);
  while (holder.children.length < Math.min(LABEL_POOL, shown.length)) {
    const label = document.createElement('span');
    label.append(document.createElement('b'), document.createElement('small'));
    holder.append(label);
  }
  [...holder.children].forEach((child, each) => {
    const label = child as HTMLElement;
    const entry = shown[each];
    if (entry === undefined) {
      label.hidden = true;
      return;
    }
    const { mark } = entry;
    label.hidden = false;
    const kind = `map-label is-${mark.kind}${mark.chosen === true ? ' is-chosen' : ''}`;
    if (label.className !== kind) label.className = kind;
    const [name, detail] = [label.firstChild as HTMLElement, label.lastChild as HTMLElement];
    if (name.textContent !== mark.text) name.textContent = mark.text;
    if (detail.textContent !== (mark.detail ?? '')) detail.textContent = mark.detail ?? '';
    label.style.transform = `translate(${entry.x.toFixed(1)}px, ${entry.y.toFixed(1)}px) translate(-50%, -50%) rotate(${degreesOf(entry.turn).toFixed(1)}deg)`;
  });
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label class="map-check">
      <input type="checkbox" checked={on} onChange={(event) => onChange(event.currentTarget.checked)} />
      {label}
    </label>
  );
}

function RoadPick({ name, roads, chosen, onFlip }: { name: string; roads: TrafficCount[]; chosen: number[]; onFlip: (id: number) => void }) {
  return (
    <fieldset class="cars-roads-list">
      <legend>{name}</legend>
      {roads.map((road) => (
        <label key={road.id} class="map-check">
          <input type="checkbox" checked={chosen.includes(road.id)} onChange={() => onFlip(road.id)} />
          <span>{road.kind === 'highway' ? road.stretch : roadLabel(road)}</span>
          <strong>{count(road.vehiclesPerDay)}</strong>
        </label>
      ))}
    </fieldset>
  );
}

const flip = (list: number[], value: number): number[] => (list.includes(value) ? list.filter((each) => each !== value) : [...list, value].sort((a, b) => a - b));
const HOURS = Array.from({ length: 25 }, (_unused, hour) => hour);

function Cars({ traffic, hours, setup, onSetup, estimate }: { traffic: Traffic; hours: string[] | null; setup: Setup; onSetup: (change: (setup: Setup) => Setup) => void; estimate: number }) {
  const [goal, setGoal] = useState('');
  const result = carSales(traffic.counts, traffic.counter?.rows ?? [], hours, setup);
  const most = Math.max(1, ...result.hours.map((line) => line.cars));
  const needed = stopsNeeded(Number(goal.replace(/[$,\s]/g, '')) || 0, result, setup);
  const change = (part: Partial<Setup>): void => onSetup((now) => ({ ...now, ...part }));
  const road = (id: number): void => onSetup((now) => ({ ...now, roads: flip(now.roads, id) }));
  const highways = traffic.counts.filter((each) => each.kind === 'highway');
  const streets = traffic.counts.filter((each) => each.kind === 'street');
  const beside = streets.find((each) => each.road === 'McCausland Ave' && each.passesStore);
  const customersNow = estimate / FIRST_SETUP.sale / DAYS_A_MONTH;
  const chosen = [...highways, ...streets].filter((each) => setup.roads.includes(each.id));
  return (
    <>
      <h2>Cars to sales</h2>
      {chosen.length === 0 || setup.days.length === 0 ? (
        <p class="cars-answer-empty">Pick at least one road and one day.</p>
      ) : (
        <div class="cars-answer">
          <p class="cars-answer-figure" role="status">
            {roughly(result.month)}
          </p>
          <p>
            <strong>added sales a month.</strong> Each week {count(Math.round(result.cars))} cars pass, {count(Math.round(result.customers))} pull in, and they spend about {roughly(result.sales)}.
          </p>
          <ol class="map-hour-bars">
            {result.hours.map((line) => (
              <li key={line.hour} class={line.open ? '' : 'is-closed'}>
                <span class="map-hour-bar">
                  <span style={{ height: `${(line.cars / most) * 100}%` }} />
                </span>
                <strong>{line.open ? roughly(line.sales) : 'Closed'}</strong>
                <span>{timeOf(line.hour * 60)}</span>
              </li>
            ))}
          </ol>
          {result.closedCars > 0.5 && (
            <p class="map-closed">
              {count(Math.round(result.closedCars))} of the cars pass while Hi-Pointe is closed. At the same rate they would add {roughly(result.closedSales * WEEKS_A_MONTH)} a month.
            </p>
          )}
        </div>
      )}
      <details class="company-more cars-roads">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          Roads: {chosen.length === 0 ? 'none chosen' : chosen.map((each) => each.road.replace(/ \(.*\)$/, '')).filter((name, each, all) => all.indexOf(name) === each).join(', ')}
        </summary>
        <RoadPick name="Highway 40, cars a day" roads={highways} chosen={setup.roads} onFlip={road} />
        <RoadPick name="Streets, cars a day" roads={streets} chosen={setup.roads} onFlip={road} />
      </details>
      <p class="basis">You can also press a road’s number on the map.</p>
      <fieldset class="map-days">
        <legend>Days</legend>
        {DAYS.map((day, each) => (
          <button key={day} type="button" class="map-day" aria-pressed={setup.days.includes(each)} aria-label={DAY_NAMES[each]} onClick={() => onSetup((now) => ({ ...now, days: flip(now.days, each) }))}>
            {day}
          </button>
        ))}
      </fieldset>
      <div class="map-hours">
        <div class="field">
          <label for="cars-from">From</label>
          <select id="cars-from" value={String(setup.fromHour)} onChange={(event) => change({ fromHour: Number(event.currentTarget.value), toHour: Math.max(setup.toHour, Number(event.currentTarget.value) + 1) })}>
            {HOURS.slice(0, 24).map((hour) => (
              <option key={hour} value={String(hour)}>
                {timeOf(hour * 60)}
              </option>
            ))}
          </select>
        </div>
        <div class="field">
          <label for="cars-to">To</label>
          <select id="cars-to" value={String(setup.toHour)} onChange={(event) => change({ toHour: Number(event.currentTarget.value), fromHour: Math.min(setup.fromHour, Number(event.currentTarget.value) - 1) })}>
            {HOURS.slice(1).map((hour) => (
              <option key={hour} value={String(hour)}>
                {timeOf(hour * 60)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div class="field">
        <label for="cars-stops">
          Cars that pull in, out of every 1,000: <strong>{setup.stops}</strong>
        </label>
        <input id="cars-stops" type="range" min="0.5" max="30" step="0.5" value={setup.stops} onInput={(event) => change({ stops: Number(event.currentTarget.value) })} />
        {beside !== undefined && (
          <p class="basis">
            For scale, Hi-Pointe’s estimated customers now, about {count(Math.round(customersNow))} a day, equal {((customersNow / beside.vehiclesPerDay) * 1000).toFixed(0)} for every 1,000 cars that pass its door on McCausland Ave.
          </p>
        )}
      </div>
      <div class="field">
        <label for="cars-sale">Dollars each one spends</label>
        <input id="cars-sale" type="number" min="1" step="0.5" value={setup.sale} onInput={(event) => change({ sale: Math.max(0, Number(event.currentTarget.value)) })} />
        <p class="basis">$50.56 is the national average for a walk-in dispensary order. Put in Hi-Pointe’s own average if you have it.</p>
      </div>
      <div class="field">
        <label for="cars-goal">Or start from a goal: added sales a month, in dollars</label>
        <input id="cars-goal" type="text" inputMode="decimal" value={goal} onInput={(event) => setGoal(event.currentTarget.value)} />
        {needed !== null && (
          <p class="map-goal" role="status">
            {needed > 1000 ? 'That is more cars than pass on these roads at these hours.' : `${needed < 10 ? needed.toFixed(1) : Math.round(needed)} of every 1,000 cars would have to pull in.`}
          </p>
        )}
      </div>
      <details class="company-more">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          How this is worked out
        </summary>
        <p class="basis">
          Cars a day are the state’s {traffic.countYear} counts. How they spread over the hours and days comes from the counter on I-64, 3.7 miles west, and is applied to every road. When several parts of the same road are chosen, only the busiest is counted. A car that uses two different roads is counted on both. No published study gives the share of passing cars that stop at a dispensary, so that figure is yours to set.
        </p>
        <p class="basis">The pink cars on the map stand for the ones that pull in. More of them are shown than the real rate, so they can be seen.</p>
      </details>
    </>
  );
}

export function MapPage() {
  const phone = usePhone();
  const near = phone ? PHONE_NEAR_VIEW : NEAR_VIEW;
  const ground = useGround();
  const { data, failed: homesFailed } = useDemographics();
  const { groups, failed: groupsFailed } = useCustomerGroups();
  const { market, failed: marketFailed } = useMarket();
  const { traffic, failed: trafficFailed } = useTraffic();
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const marks = useRef<MapMark[]>([]);
  const press = useRef<(x: number, y: number) => void>(() => undefined);
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(false);
  const [facing, setFacing] = useState('north');
  const [panel, setPanel] = useState<Panel>(phone ? null : 'show');
  const [value, setValue] = useState<MapValue>('elsewhere');
  const [pick, setPick] = useState(() => groupAsked(location.search));
  const [shows, setShows] = useState({ traffic: true, stores: true, names: true, buildings: true });
  const [picked, setPicked] = useState<Picked | null>(null);
  const [setup, setSetup] = useState<Setup>(FIRST_SETUP);
  const [circling, setCircling] = useState(false);

  const monthlySales = useMonthlySales();
  const zips = useMemo(() => (data === null || groups === null || market === null ? [] : demandByZip(data, groups, market, monthlySales)), [data, groups, market, monthlySales]);
  const spots = useMemo(() => (ground.index === null || data === null ? [] : storeSpots(ground.index, data)), [ground.index, data]);
  const base = useMemo(() => (ground.index === null ? [] : groundMarks(ground.index)), [ground.index]);
  const estimate = useMemo(() => estimatedSales(zips), [zips]);
  const hours = groups?.standing.find((store: StoreStanding) => store.isHiPointe)?.hours ?? null;
  const cars = panel === 'cars';
  const chosenRoads = cars ? setup.roads : picked?.kind === 'road' ? [picked.id] : [];

  useEffect(() => {
    if (ground.index === null || ground.buffer === null || canvas.current === null || labels.current === null) return;
    const holder = labels.current;
    let made: Scene;
    try {
      made = new Scene(canvas.current, ground.index, ground.buffer, { ...WHOLE_VIEW }, matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      setBroken(true);
      return;
    }
    scene.current = made;
    made.palette = currentTheme() === 'light' ? LIGHT : DARK;
    made.onFrame = (camera, sight) => {
      writeLabels(holder, marks.current, camera, sight);
      setFacing(compass(camera.heading));
    };
    const stop = steer(canvas.current, made, (x, y) => press.current(x, y));
    const sized = new ResizeObserver(() => made.wake());
    sized.observe(canvas.current);
    const themed = new MutationObserver(() => {
      made.palette = currentTheme() === 'light' ? LIGHT : DARK;
      made.wake();
    });
    themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    setReady(true);
    made.fly(near, 3200);
    return () => {
      stop();
      sized.disconnect();
      themed.disconnect();
      made.close();
      scene.current = null;
    };
  }, [ground.index, ground.buffer]);

  useEffect(() => {
    const made = scene.current;
    if (!ready || made === null || ground.index === null) return;
    const { index } = ground;
    const amounts = new Map(value === 'none' ? [] : zips.map((zip) => [zip.zip.zip, valueOf(zip, value, pick)] as const));
    const most = Math.max(1, ...amounts.values());
    const chosenZip = picked?.kind === 'zip' ? picked.zip : null;
    const spotOf = (zip: ZipDemand): Point => toMeters(index, zip.zip.labelLongitude, zip.zip.labelLatitude);
    const posts: Post[] = [
      ...(cars
        ? []
        : zips.filter((zip) => amounts.has(zip.zip.zip)).map((zip): Post => {
            const [x, y] = spotOf(zip);
            return { x, y, share: amounts.get(zip.zip.zip)! / most, kind: 'value', chosen: zip.zip.zip === chosenZip };
          })),
      ...spots.filter((spot) => spot.kind === 'own' || shows.stores).map((spot): Post => ({ x: spot.x, y: spot.y, share: 1, kind: spot.kind, chosen: picked?.kind === 'store' && picked.spot.id === spot.id })),
    ];
    made.show({
      posts,
      zipShare: cars ? {} : Object.fromEntries([...amounts].map(([zip, amount]) => [zip, amount / most])),
      chosenZip,
      traffic: traffic === null || (!shows.traffic && !cars) ? [] : trafficLines(index, traffic, chosenRoads),
      buildings: shows.buildings,
    });
    const report = traffic;
    const drawn = report === null || (!shows.traffic && !cars) ? [] : report.counts.filter((road) => index.counted[countKey(road)] !== undefined);
    const build = (): MapMark[] => [
      ...(shows.names ? base : base.filter((mark) => mark.kind === 'landmark' && mark.rank < 36)),
      ...(cars ? [] : zips.filter((zip) => amounts.has(zip.zip.zip)).map((zip) => valueMark(zip, value, pick, spotOf(zip), made.reach({ share: amounts.get(zip.zip.zip)! / most, kind: 'value' }).tall, zip.zip.zip === chosenZip))),
      ...spots
        .filter((spot) => spot.kind === 'own' || shows.stores)
        .map((spot): MapMark => ({ id: spot.id, text: spot.name, kind: spot.kind === 'own' ? 'own' : 'store', x: spot.x, y: spot.y, z: made.reach({ share: 1, kind: spot.kind }).tall, rank: spot.kind === 'own' ? 0 : spot.kind === 'tracked' ? 5 : 22, farthest: spot.kind === 'own' ? 90_000 : spot.kind === 'tracked' ? 16_000 : 7000, chosen: picked?.kind === 'store' && picked.spot.id === spot.id })),
      ...drawn.map((road): MapMark => {
        const [x, y] = middleOf(index.counted[countKey(road)]!, index.unit);
        return { id: `road:${road.id}`, text: count(road.vehiclesPerDay), kind: 'traffic', x, y, rank: chosenRoads.includes(road.id) ? 3 : 15 - road.vehiclesPerDay / 50_000, farthest: road.kind === 'highway' ? 14_000 : 6500, chosen: chosenRoads.includes(road.id) && drawn.length < 40 };
      }),
    ];
    const frame = made.onFrame;
    made.onFrame = (camera, sight) => {
      marks.current = build();
      frame(camera, sight);
    };
    made.wake();
    return () => {
      made.onFrame = frame;
    };
  }, [ready, zips, spots, base, traffic, value, pick, shows, picked, cars, setup.roads]);

  useEffect(() => {
    const made = scene.current;
    if (!ready || made === null || ground.index === null) return;
    if (!cars || traffic === null || setup.roads.length === 0) return made.cars([], 0);
    const { counted } = ground.index;
    const span = Math.max(1, setup.toHour - setup.fromHour) * Math.max(1, setup.days.length);
    made.cars(
      setup.roads.flatMap((id) => {
        const road = traffic.counts.find((each) => each.id === id);
        const lines = road === undefined ? undefined : counted[countKey(road)];
        return lines === undefined ? [] : [{ lines, perHour: carSales(traffic.counts, traffic.counter?.rows ?? [], null, { ...setup, roads: [id] }).cars / span }];
      }),
      setup.stops,
    );
  }, [ready, cars, setup, traffic]);

  press.current = (x, y) => {
    const made = scene.current;
    if (made === null || ground.index === null) return;
    const near = nearestMark(marks.current.filter((mark) => /^(store|dispensary|road|zip):/.test(mark.id)), made.sight, x, y, 26);
    if (near !== null) {
      const [kind, id] = [near.id.split(':')[0], near.id.slice(near.id.indexOf(':') + 1)];
      if (kind === 'road') {
        if (cars) return setSetup((now) => ({ ...now, roads: flip(now.roads, Number(id)) }));
        setPicked({ kind: 'road', id: Number(id) });
      } else if (kind === 'zip') setPicked({ kind: 'zip', zip: id });
      else setPicked({ kind: 'store', spot: spots.find((spot) => spot.id === near.id)! });
      if (!cars) setPanel('details');
      return;
    }
    if (cars) return;
    const spot = onGround(made.camera, made.sight.width, made.sight.height, x, y);
    if (spot === null) return;
    const [east, north] = [spot[0] / ground.index.unit, spot[1] / ground.index.unit];
    const zip = Object.entries(ground.index.zips).find(([, { o }]) => insideRings(o, east, north))?.[0];
    if (zip === undefined) return setPicked(null);
    setPicked({ kind: 'zip', zip });
    setPanel('details');
  };

  const fly = (camera: Camera): void => {
    setCircling(false);
    scene.current?.fly(camera);
  };
  const openCars = (wanted: number[]): void => {
    const beside = traffic?.counts.filter((each) => each.kind === 'street' && each.passesStore).map((each) => each.id) ?? [];
    setSetup((now) => ({ ...now, roads: wanted.length > 0 ? wanted : now.roads.length > 0 ? now.roads : beside }));
    setPicked(null);
    setPanel('cars');
    if (wanted.length === 0) fly(CARS_VIEW);
  };
  const nudge = (change: (camera: Camera) => Partial<Camera>): void => {
    const made = scene.current;
    if (made !== null) made.fly(kept({ ...made.camera, ...change(made.camera) }), 350);
  };
  const failed = ground.failed || homesFailed || groupsFailed || marketFailed || trafficFailed;
  const about = MAP_VALUES.find((each) => each.id === value)!;
  const zip = picked?.kind === 'zip' ? zipFacts(zips, picked.zip) : null;
  const road = picked?.kind === 'road' ? traffic?.counts.find((each) => each.id === picked.id) : undefined;

  let details: ComponentChildren = <p class="empty">Press a store, a road or a ZIP code on the map.</p>;
  if (picked?.kind === 'zip' && zip === null) details = <p class="empty">ZIP code {picked.zip} is not one of the {zips.length} covered here.</p>;
  if (zip !== null)
    details = (
      <>
        <h2>ZIP code {zip.zip}</h2>
        <p class="map-detail-lead">
          Number {zip.rank} of {zips.length} for what people spend at other dispensaries.
        </p>
        <dl class="map-facts">
          <div>
            <dt>Spent at other dispensaries a month</dt>
            <dd>{dollars(zip.elsewhere)}</dd>
          </div>
          <div>
            <dt>Spent on cannabis a month, by people who live there</dt>
            <dd>{dollars(zip.spent)}</dd>
          </div>
          <div>
            <dt>Hi-Pointe’s estimated part of that</dt>
            <dd>{(zip.share * 100).toFixed(1)}%</dd>
          </div>
          <div>
            <dt>Estimated consumers</dt>
            <dd>{rounded(zip.consumers)}</dd>
          </div>
          <div>
            <dt>Median household income</dt>
            <dd>{zip.income === null ? 'Not published' : dollars(zip.income)}</dd>
          </div>
          <div>
            <dt>Miles from the middle of the ZIP code to Hi-Pointe</dt>
            <dd>{zip.miles.toFixed(1)}</dd>
          </div>
          <div>
            <dt>Miles to the closest other dispensary</dt>
            <dd>{zip.nearest.toFixed(1)}</dd>
          </div>
        </dl>
        <h3>Who spends the most at other dispensaries</h3>
        <ol class="map-top-groups">
          {zip.groups.map((group) => (
            <li key={group.name}>
              <span>{group.name}</span>
              <strong>{dollars(group.elsewhere)}</strong>
            </li>
          ))}
        </ol>
        <PinButton item={{ itemKey: `map:zip:${zip.zip}`, title: `ZIP code ${zip.zip}: ${dollars(zip.elsewhere)} a month spent at other dispensaries`, detail: `${dollars(zip.spent)} a month is spent on cannabis by people who live there. Hi-Pointe’s estimated part is ${(zip.share * 100).toFixed(1)}%. Most of it from: ${zip.groups[0]!.name}.`, path: '/map' }} />
      </>
    );
  if (picked?.kind === 'store') {
    const { spot } = picked;
    const standing = groups?.standing.find((store) => store.store === spot.name);
    details = (
      <>
        <h2>{spot.name}</h2>
        {spot.address !== '' && <p class="map-detail-lead">{spot.address}</p>}
        <dl class="map-facts">
          {spot.kind !== 'own' && (
            <div>
              <dt>Miles from Hi-Pointe</dt>
              <dd>{spot.miles.toFixed(1)}</dd>
            </div>
          )}
          {standing?.hours != null && (
            <div>
              <dt>Hours on Friday</dt>
              <dd>{standing.hours[4]}</dd>
            </div>
          )}
          {standing !== undefined && (
            <div>
              <dt>Flower strains listed</dt>
              <dd>{count(standing.strains)}</dd>
            </div>
          )}
          {standing !== undefined && !standing.isHiPointe && (
            <div>
              <dt>Products both stores sell where it is priced lower</dt>
              <dd>
                {count(standing.competitorLower)} of {count(standing.shared)}
              </dd>
            </div>
          )}
        </dl>
      </>
    );
  }
  if (road !== undefined)
    details = (
      <>
        <h2>{road.road}</h2>
        <p class="map-detail-lead">{road.stretch}</p>
        <dl class="map-facts">
          <div>
            <dt>Vehicles a day, {traffic?.countYear}</dt>
            <dd>{count(road.vehiclesPerDay)}</dd>
          </div>
          {road.directions.length > 1 &&
            road.directions.map((direction) => (
              <div key={direction.name}>
                <dt>{direction.name}</dt>
                <dd>{count(direction.vehiclesPerDay)}</dd>
              </div>
            ))}
        </dl>
        <button
          data-hint="Opens the cars to sales tool with this road chosen"
          type="button"
          class="button"
          onClick={() => openCars([road.id])}
        >
          See what its cars could bring in
        </button>
      </>
    );

  const ramps = traffic?.counts.filter((each) => each.kind === 'ramp') ?? [];

  return (
    <main id="main" class="map-page">
      <header class="map-bar">
        <button data-hint="Goes back to the page you came from" class="button button-small" type="button" onClick={() => (history.length > 1 ? goBack() : navigate('/'))}>
          Back
        </button>
        <h1>St. Louis map</h1>
        <nav class="map-tools" aria-label="Map tools">
          {([['show', 'What it shows'], ['cars', 'Cars to sales'], ['details', 'Details']] as const).map(([id, label]) => (
            <button key={id} type="button" class="map-tool" aria-pressed={panel === id} onClick={() => (id === 'cars' && panel !== 'cars' ? openCars([]) : setPanel(panel === id ? null : id))}>
              {label}
            </button>
          ))}
        </nav>
      </header>
      <div class="map-stage">
        <div class="map-view">
        <canvas ref={canvas} class="map-canvas" tabIndex={0} role="img" aria-label="A map of St. Louis in three dimensions. Every figure on it is also listed in the panels." />
        <div ref={labels} class="map-labels" aria-hidden="true" />
        {(broken || failed) && (
          <div class="map-notice notice">
            <p>{broken ? 'This device cannot draw the map in three dimensions.' : 'The map did not load. Reload this page.'}</p>
            <button data-hint="Opens the flat map" class="button" type="button" onClick={() => navigate('/local-demographics')}>
              Open the flat map
            </button>
          </div>
        )}
        {!ready && !broken && !failed && <p class="map-loading">Loading the map.</p>}
        <div class="map-steer" role="group" aria-label="Move the map">
          <button type="button" data-hint="Moves closer" aria-label="Closer" onClick={() => nudge((camera) => ({ distance: camera.distance * 0.6 }))}>
            +
          </button>
          <button type="button" data-hint="Moves farther away" aria-label="Farther" onClick={() => nudge((camera) => ({ distance: camera.distance * 1.65 }))}>
            −
          </button>
          <button type="button" data-hint="Turns the map left" aria-label="Turn left" onClick={() => nudge((camera) => ({ heading: camera.heading + 0.5 }))}>
            ↺
          </button>
          <button type="button" data-hint="Turns the map right" aria-label="Turn right" onClick={() => nudge((camera) => ({ heading: camera.heading - 0.5 }))}>
            ↻
          </button>
          <button type="button" data-hint="Tilts toward the horizon" aria-label="Tilt toward the horizon" onClick={() => nudge((camera) => ({ pitch: camera.pitch - 0.22 }))}>
            ⌃
          </button>
          <button type="button" data-hint="Tilts toward straight down" aria-label="Tilt toward straight down" onClick={() => nudge((camera) => ({ pitch: camera.pitch + 0.22 }))}>
            ⌄
          </button>
        </div>
        <div class="map-places" role="group" aria-label="Places to fly to">
          <button data-hint="Flies down to the store" type="button" onClick={() => fly(STORE_VIEW)}>
            Hi-Pointe
          </button>
          <button data-hint="Shows the streets around the store" type="button" onClick={() => fly(near)}>
            Neighborhood
          </button>
          <button data-hint="Shows every ZIP code" type="button" onClick={() => fly(WHOLE_VIEW)}>
            Whole area
          </button>
          <button data-hint="Looks straight down with north at the top" type="button" onClick={() => nudge(() => ({ heading: 0, pitch: Math.PI / 2 }))}>
            From above
          </button>
          <button
            data-hint="Circles slowly around what you are looking at"
            type="button"
            aria-pressed={circling}
            onClick={() => {
              scene.current?.circle(!circling);
              setCircling(!circling);
            }}
          >
            Circle
          </button>
        </div>
        <p class="map-credit">
          <span class="map-facing">Facing {facing}. </span>Map data:{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer noopener">
            © OpenStreetMap
          </a>
          ,{' '}
          <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer noopener">
            © OpenMapTiles
          </a>
          , Microsoft
        </p>
        </div>
        {panel !== null && (
          <aside class="map-panel" aria-label="Map panel">
            <button data-hint="Closes this panel" class="map-close" type="button" aria-label="Close this panel" onClick={() => setPanel(null)}>
              ×
            </button>
            {panel === 'show' && (
              <>
                <h2>What the columns show</h2>
                <div class="field">
                  <label for="map-value">Figure for each ZIP code</label>
                  <select id="map-value" value={value} onChange={(event) => setValue(event.currentTarget.value as MapValue)}>
                    {MAP_VALUES.map((each) => (
                      <option key={each.id} value={each.id}>
                        {each.label}
                      </option>
                    ))}
                  </select>
                </div>
                {value !== 'income' && value !== 'none' && (
                  <div class="field">
                    <label for="map-group">Who</label>
                    <select id="map-group" value={pick} onChange={(event) => setPick(event.currentTarget.value)}>
                      {GROUP_PICKS.map((each) => (
                        <option key={each.id} value={each.id}>
                          {each.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <p class="basis">{about.about} The taller the column, the larger the figure.</p>
                {value !== 'none' && (
                  <ol class="map-top-groups">
                    {[...zips]
                      .sort((a, b) => valueOf(b, value, pick) - valueOf(a, value, pick))
                      .slice(0, 6)
                      .map((each) => (
                        <li key={each.zip.zip}>
                          <button
                            type="button"
                            onClick={() => {
                              const [x, y] = toMeters(ground.index!, each.zip.labelLongitude, each.zip.labelLatitude);
                              setPicked({ kind: 'zip', zip: each.zip.zip });
                              fly({ x, y, distance: 6500, heading: scene.current?.camera.heading ?? 0, pitch: 0.85 });
                            }}
                          >
                            <span>{each.zip.zip}</span>
                            <strong>{valueText(value, each, pick)}</strong>
                          </button>
                        </li>
                      ))}
                  </ol>
                )}
                <h3>On the map</h3>
                <Toggle label="Traffic. The wider the road, the more cars" on={shows.traffic} onChange={(on) => setShows({ ...shows, traffic: on })} />
                <Toggle label="Dispensaries" on={shows.stores} onChange={(on) => setShows({ ...shows, stores: on })} />
                <Toggle label="Buildings" on={shows.buildings} onChange={(on) => setShows({ ...shows, buildings: on })} />
                <Toggle label="Street and neighborhood names" on={shows.names} onChange={(on) => setShows({ ...shows, names: on })} />
                <h3>Colors</h3>
                <ul class="map-key">
                  <li class="is-own">Hi-Pointe</li>
                  <li class="is-tracked">The {spots.filter((spot) => spot.kind === 'tracked').length} closest competitors</li>
                  <li class="is-store">Other dispensaries</li>
                  <li class="is-value">Figure for a ZIP code</li>
                  <li class="is-traffic">Cars a day</li>
                </ul>
              </>
            )}
            {panel === 'cars' && (traffic === null ? <p class="empty">Loading the traffic counts.</p> : <Cars traffic={traffic} hours={hours} setup={setup} onSetup={setSetup} estimate={Math.max(1, estimate)} />)}
            {panel === 'details' && details}
            {panel === 'show' && ramps.length > 0 && shows.traffic && (
              <details class="company-more">
                <summary>
                  <span class="company-more-mark" aria-hidden="true" />
                  Highway 40 ramps, cars a day
                </summary>
                <ul class="map-ramps">
                  {ramps.map((ramp) => (
                    <li key={ramp.id}>
                      <span>{ramp.road}</span>
                      <strong>{count(ramp.vehiclesPerDay)}</strong>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </aside>
        )}
      </div>
    </main>
  );
}
