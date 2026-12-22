import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { DemographicArea, ZipArea } from '../../../src/shared/api';
import { useDemographics, type DemographicData } from '../demographics-store';
import { MAP_CHOICES } from '../demographics/consumers';
import { classBreaks, classOf, legendSteps, MEASURE_GROUPS, MEASURES, measureText, shadeOf, type Measure } from '../demographics/measures';
import { eased, viewBoxAt, type MapView } from '../demographics/context';
import { clearOf, mapFrame } from '../demographics/projection';
import { count } from '../format';
import { districtName, districtsOfZip, districtsOnMap, districtsText, zipSplit } from '../market/figures';
import { useMarket } from '../market-store';
import { withTransition } from '../motion';
import { usePhone } from '../phone';
import { DistrictCompare, STATE_STUDIES } from '../parts/DistrictCompare';
import { Consumers } from '../parts/Consumers';
import { AreaLocator, MapGround, MapNames, MapRoads } from '../parts/MapReference';
import { Link } from '../router';
import { Exportable } from '../parts/Exportable';
import { pictureOfSvg, type KeyEntry } from '../export/svg-picture';
import { PinButton } from '../parts/PinButton';
import { Screen, Screens } from '../parts/Screens';
import { Traffic } from '../parts/Traffic';

const MAP_WIDE = 760;
const MAP_PAD = 14;
const SHADES = 5;
const STORE_ZIP = '63139';
const LABEL_ROOM = { wide: 27, tall: 17 };
const LABEL_ROOM_SMALL = { wide: 44, tall: 27 };
const SURVEY = 'American Community Survey, 2020 to 2024 five-year estimates, by zip code area';
const ZOOM_MS = 520;
const MAP_VIEWS: MapView[] = ['all', 'near'];
const MAP_LAYERS: Array<[keyof MapLayers, string]> = [
  ['roads', 'Roads'],
  ['parks', 'Parks and water'],
  ['names', 'Place names'],
  ['others', 'Other licensed dispensaries'],
];

export interface MapLayers {
  others: boolean;
  roads: boolean;
  parks: boolean;
  names: boolean;
}

function partsText(item: Element, joiner: string): string {
  return [...item.childNodes]
    .map((node) => (node.textContent ?? '').replace(/\s+/g, ' ').trim())
    .filter((text) => text !== '')
    .join(joiner);
}

function mapKey(svg: SVGSVGElement): KeyEntry[] {
  const frame = svg.closest('.zip-map-frame');
  if (frame === null) return [];
  const shades = [...frame.querySelectorAll('.zip-legend li')].map((item) => ({
    color: getComputedStyle(item.querySelector('.zip-swatch') ?? item).backgroundColor,
    text: partsText(item, ', '),
  }));
  const places = [...frame.querySelectorAll('.map-places li')].map((item) => ({ color: null, text: partsText(item, ' ') }));
  return [...shades, ...places];
}

function ZipMap({ data, measure, chosen, view, layers, onChoose }: { data: DemographicData; measure: Measure; chosen: string; view: MapView; layers: MapLayers; onChoose: (zip: string) => void }) {
  const frame = useMemo(() => mapFrame(data.shapes, MAP_WIDE, MAP_PAD), [data.shapes]);
  const small = usePhone();
  const context = data.context;
  const zoom = context?.near.zoom ?? 1;
  const homeStore = data.stores.find((store) => store.isHiPointe);
  const center = useMemo<[number, number]>(
    () => (homeStore === undefined ? [frame.width / 2, frame.height / 2] : frame.point(homeStore.longitude, homeStore.latitude)),
    [frame, homeStore?.longitude, homeStore?.latitude],
  );
  const svg = useRef<SVGSVGElement>(null);
  const progress = useRef(view === 'near' ? 1 : 0);
  const showOthers = layers.others;

  function place(amount: number): void {
    const box = viewBoxAt(frame, center, zoom, amount);
    svg.current?.setAttribute('viewBox', `${box.x.toFixed(1)} ${box.y.toFixed(1)} ${box.width.toFixed(1)} ${box.height.toFixed(1)}`);
    svg.current?.style.setProperty('--z', (1 + (zoom - 1) * amount).toFixed(3));
  }

  useEffect(() => {
    const from = progress.current;
    const to = view === 'near' ? 1 : 0;
    if (from === to) return place(to);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      progress.current = to;
      return place(to);
    }
    const started = performance.now();
    let frameId = 0;
    const step = (now: number): void => {
      const part = Math.min(1, (now - started) / ZOOM_MS);
      progress.current = from + (to - from) * part;
      place(from + (to - from) * eased(part));
      if (part < 1) frameId = requestAnimationFrame(step);
    };
    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [view, frame, center, zoom]);

  const values = data.zips.map((zip) => zip[measure.key]).filter((value): value is number => value !== null);
  const breaks = classBreaks(values, SHADES);
  const steps = legendSteps(measure, values, breaks);
  const shade = (zip: ZipArea): string => {
    const value = zip[measure.key];
    return value === null ? 'zip-empty' : `zip-shade-${shadeOf(classOf(value, breaks), breaks.length + 1, SHADES)}`;
  };
  const competitors = data.stores.filter((store) => !store.isHiPointe);
  const home = data.stores.find((store) => store.isHiPointe);
  const ordered = [...data.zips].sort((a, b) => Number(a.zip === chosen) - Number(b.zip === chosen));
  const marks = data.stores.map((store) => frame.point(store.longitude, store.latitude));
  const room = small ? LABEL_ROOM_SMALL : LABEL_ROOM;

  const pictureTitle = `Zip codes around Hi-Pointe Cannabis shaded by ${measure.label}`;
  return (
    <Exportable title={pictureTitle} table={false} picture={() => pictureOfSvg(svg.current!, pictureTitle, measure.basis, mapKey(svg.current!))}>
      <div class="zip-map-frame">
        <svg class="zip-map" ref={svg} data-view={view} viewBox={`0 0 ${frame.width} ${frame.height.toFixed(0)}`} role="group" aria-label={`Map of ${data.zips.length} zip codes shaded by ${measure.label}`}>
          {ordered.map((zip) => (
            <path
              key={zip.zip}
              class={`zip-shape ${shade(zip)}${zip.zip === chosen ? ' is-chosen' : ''}`}
              d={frame.path(data.shapes[zip.zip] ?? [])}
              tabIndex={0}
              role="button"
              aria-pressed={zip.zip === chosen}
              aria-label={`Zip code ${zip.zip}: ${measureText(measure, zip[measure.key])}`}
              onClick={() => onChoose(zip.zip)}
              onMouseEnter={() => onChoose(zip.zip)}
              onFocus={() => onChoose(zip.zip)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onChoose(zip.zip);
                }
              }}
            />
          ))}
          {context !== null && <MapGround context={context} frame={frame} parks={layers.parks} />}
          {context !== null && <MapRoads context={context} frame={frame} roads={layers.roads} />}
          {data.zips.map((zip) => {
            const [x, y] = clearOf(frame.point(zip.labelLongitude, zip.labelLatitude), marks, room.wide, room.tall);
            return (
              <text key={zip.zip} class={`zip-label${zip.zip === chosen ? ' is-chosen' : ''}`} x={x.toFixed(1)} y={y.toFixed(1)} text-anchor="middle" dominant-baseline="middle">
                {zip.zip}
              </text>
            );
          })}
          {context !== null && <MapNames context={context} frame={frame} view={view} names={layers.names} roads={layers.roads} parks={layers.parks} />}
          {showOthers &&
            data.dispensaries
              .filter((dispensary) => frame.holds(dispensary.longitude, dispensary.latitude))
              .map((dispensary) => {
                const [x, y] = frame.point(dispensary.longitude, dispensary.latitude);
                return (
                  <circle key={dispensary.license} class="map-dispensary" cx={x.toFixed(1)} cy={y.toFixed(1)} r="3.2">
                    <title>{`${dispensary.name}, ${dispensary.address}, ${dispensary.city}`}</title>
                  </circle>
                );
              })}
          {competitors.map((store, index) => {
            const [x, y] = frame.point(store.longitude, store.latitude);
            return (
              <g key={store.id} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
                <g class="map-pin map-competitor">
                  <circle r="9" />
                  <text text-anchor="middle" dominant-baseline="central">
                    {index + 1}
                  </text>
                </g>
                <title>{`${store.name}, ${store.miles} miles from Hi-Pointe`}</title>
              </g>
            );
          })}
          {home !== undefined &&
            (() => {
              const [x, y] = frame.point(home.longitude, home.latitude);
              return (
                <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
                  <g class="map-pin map-home">
                    <path d="M0 -11L11 0L0 11L-11 0Z" />
                  </g>
                  <title>Hi-Pointe Cannabis</title>
                </g>
              );
            })()}
        </svg>
        <div class="zip-map-key">
          <p class="zip-key-title">{measure.short}</p>
          <ul class="zip-legend">
            {steps.map((step) => (
              <li key={step.step}>
                <span class={`zip-swatch zip-shade-${shadeOf(step.step, breaks.length + 1, SHADES)}`} aria-hidden="true" />
                <span>{step.from === step.to ? step.from : `${step.from} to ${step.to}`}</span>
                <span class="zip-legend-count">
                  {step.areas} {step.areas === 1 ? 'zip code' : 'zip codes'}
                </span>
              </li>
            ))}
          </ul>
          <ul class="map-places">
            <li>
              <span class="map-place-home" aria-hidden="true" />
              Hi-Pointe Cannabis
            </li>
            {competitors.map((store, index) => (
              <li key={store.id}>
                <span class="map-place-number" aria-hidden="true">
                  {index + 1}
                </span>
                {store.name}, {store.miles} miles
              </li>
            ))}
            {showOthers && (
              <li>
                <span class="map-place-dot" aria-hidden="true" />
                Other licensed dispensaries on the state list
              </li>
            )}
            {context !== null && layers.roads && (
              <>
                <li>
                  <span class="map-key-road map-key-interstate" aria-hidden="true" />
                  Interstate, with its number
                </li>
                <li>
                  <span class="map-key-road" aria-hidden="true" />
                  Main road
                </li>
              </>
            )}
            {context !== null && layers.parks && (
              <>
                <li>
                  <span class="map-key-park" aria-hidden="true" />
                  Park
                </li>
                <li>
                  <span class="map-key-water" aria-hidden="true" />
                  River or lake
                </li>
              </>
            )}
          </ul>
          {context !== null && <AreaLocator context={context} home={homeStore === undefined ? null : [homeStore.longitude, homeStore.latitude]} />}
        </div>
      </div>
    </Exportable>
  );
}

function ZipDetail({ zip, measure, path }: { zip: ZipArea; measure: Measure; path: string }) {
  const { market } = useMarket();
  const districts = market === null ? '' : districtsText(districtsOfZip(market, zip.zip));
  return (
    <div class="zip-detail">
      <div class="zip-detail-head">
        <header class="section-plate-head">
          <div>
            <p class="project-kind">Zip code area, {zip.milesFromHiPointe === 0 ? 'the store stands in it' : `${zip.milesFromHiPointe} miles from the store at its nearest point`}</p>
            <h3 class="zip-detail-title">{zip.zip}</h3>
            {districts !== '' && <p class="project-kind">{districts}</p>}
          </div>
          <PinButton
            item={{ itemKey: `demographics:zip:${zip.zip}:${measure.key}`, title: `Zip code ${zip.zip}: ${measure.short}, ${measureText(measure, zip[measure.key])}`, detail: measure.basis, path }}
          />
        </header>
        <p class="zip-detail-value">{measureText(measure, zip[measure.key])}</p>
        <p class="basis">
          {measure.label}. {measure.basis}
        </p>
      </div>
      <div class="zip-detail-groups">
        {MEASURE_GROUPS.map((group) => (
          <details class="company-more zip-group" key={group} open={group === measure.group}>
            <summary>
              <span class="company-more-mark" aria-hidden="true" />
              {group}
            </summary>
            <dl class="zip-facts">
              {MEASURES.filter((candidate) => candidate.group === group).map((candidate) => (
                <div key={candidate.key} class={candidate.key === measure.key ? 'is-shown' : ''}>
                  <dt>{candidate.label}</dt>
                  <dd>{measureText(candidate, zip[candidate.key])}</dd>
                </div>
              ))}
            </dl>
          </details>
        ))}
      </div>
    </div>
  );
}

function RankedZips({ data, measure, chosen, onChoose }: { data: DemographicData; measure: Measure; chosen: string; onChoose: (zip: string) => void }) {
  const ranked = [...data.zips].sort((a, b) => (b[measure.key] ?? -Infinity) - (a[measure.key] ?? -Infinity));
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>Zip codes, highest first: {measure.short.toLowerCase()}</h2>
          <p class="basis">
            {measure.label}. {measure.basis} Choose a row to show that zip code on the map.
          </p>
        </div>
      </header>
      <Exportable
        title={`Demographics of the ${data.zips.length} zip codes within 5 miles of Hi-Pointe Cannabis, every measure`}
        note={`${SURVEY}. Cannabis figures are estimates: Missouri rates of use and spending applied to the residents counted in each zip code. Consumers by product and by age use the shares in the Centers for Disease Control and Prevention’s 2022 survey of 22 states.`}
        rows={async () => ({
          headers: ['Zip code', 'Miles from the store at its nearest point', ...MEASURES.map((candidate) => candidate.label)],
          rows: data.zips.map((zip) => [`Zip ${zip.zip}`, zip.milesFromHiPointe.toFixed(2), ...MEASURES.map((candidate) => measureText(candidate, zip[candidate.key]))]),
        })}
      >
        <table class="data-table zip-table">
          <thead>
            <tr>
              <th scope="col">Zip code</th>
              <th scope="col">
                {measure.short}
              </th>
              <th scope="col">
                Residents
              </th>
              <th scope="col">
                Adults 21 and older
              </th>
              <th scope="col">
                Miles from the store
              </th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((zip) => (
              <tr key={zip.zip} class={zip.zip === chosen ? 'is-chosen' : ''}>
                <th scope="row">
                  <button class="zip-row-button" type="button" aria-pressed={zip.zip === chosen} onClick={() => onChoose(zip.zip)}>
                    {zip.zip}
                  </button>
                </th>
                <td data-label={measure.short}>
                  {measureText(measure, zip[measure.key])}
                </td>
                <td data-label="Residents">
                  {count(zip.population)}
                </td>
                <td data-label="Adults 21 and older">
                  {count(zip.adults21Plus)}
                </td>
                <td data-label="Miles from the store">
                  {zip.milesFromHiPointe.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Exportable>
    </section>
  );
}

function consumersRange(area: DemographicArea): string {
  return `${count(Math.round(area.estimatedConsumersLow / 10) * 10)} to ${count(Math.round(area.estimatedConsumersHigh / 10) * 10)}`;
}

function SevenAreas({ areas }: { areas: DemographicArea[] }) {
  const [group, setGroup] = useState(MEASURE_GROUPS[0]!);
  const measures = MEASURES.filter((measure) => measure.group === group);
  const estimates = group === 'Cannabis estimates';
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>The seven areas around the store</h2>
          <p class="basis">
            Richmond Heights, Clayton, Brentwood and Ladue are cities and use the Census Bureau’s own figures. Hi-Pointe, Dogtown and the Central West End are built from census block groups inside the
            city’s neighborhood boundaries, so their medians are calculated from brackets and are approximate. Dogtown includes Hi-Pointe. All seven areas counts each resident once.
          </p>
        </div>
      </header>
      <div class="segmented area-groups" role="group" aria-label="Kind of measure">
        {MEASURE_GROUPS.map((candidate) => (
          <button key={candidate} type="button" class="segment" aria-pressed={candidate === group} onClick={() => setGroup(candidate)}>
            {candidate}
          </button>
        ))}
      </div>
      <Exportable
        title={`The seven areas around Hi-Pointe Cannabis: ${group.toLowerCase()}`}
        note={estimates ? 'Estimates: Missouri rates of use and spending applied to the adults counted in each area.' : 'American Community Survey, 2020 to 2024 five-year estimates.'}
      >
        <div class="table-scroll">
          <table class="data-table area-table">
            <thead>
              <tr>
                <th scope="col">Area</th>
                {measures.map((measure) => (
                  <th key={measure.key} scope="col">
                    {measure.short}
                  </th>
                ))}
                {estimates && (
                  <th scope="col">
                    Range of estimated monthly consumers
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {areas.map((area) => (
                <tr key={area.name} class={`area-${area.kind}`}>
                  <th scope="row">{area.name}</th>
                  {measures.map((measure) => (
                    <td key={measure.key} data-label={measure.short}>
                      {measureText(measure, area[measure.key])}
                    </td>
                  ))}
                  {estimates && (
                    <td data-label="Range of estimated monthly consumers">
                      {consumersRange(area)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Exportable>
      <ul class="measure-notes">
        {measures
          .filter((measure) => estimates || measure.short !== measure.label)
          .map((measure) => (
            <li key={measure.key}>
              <strong>{measure.short}.</strong> {measure.short === measure.label ? '' : `${measure.label}. `}
              {estimates ? measure.basis : ''}
            </li>
          ))}
      </ul>
    </section>
  );
}

function DistrictsOnMap() {
  const { market } = useMarket();
  if (market === null) return null;
  const districts = districtsOnMap(market);
  const home = market.districts.find((district) => district.holdsHiPointe);
  const split = zipSplit(market);
  const year = Math.max(...market.years.map((entry) => entry.year));
  if (districts.length === 0) return null;
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>State report figures for the districts on this map</h2>
          <p class="basis">
            {home !== undefined && `Hi-Pointe is in ${districtName(home)}. `}Of the {split.zips} zip codes on the map,{' '}
            {split.whole.map((entry) => `${entry.zips} are wholly in District ${entry.district}`).join(', ')}
            {split.split > 0 && ` and ${split.split} are split between districts`}. {STATE_STUDIES}
          </p>
        </div>
        <Link class="button button-small" href="/missouri-market-data">
          Open Missouri market data
        </Link>
      </header>
      <DistrictCompare market={market} districts={districts} year={year} />
    </section>
  );
}

function MapAndRanking({ data, path, products }: { data: DemographicData; path: string; products: boolean }) {
  const [key, setKey] = useState(MEASURES[0]!.key);
  const [chosen, setChosen] = useState(STORE_ZIP);
  const [view, setView] = useState<MapView>('all');
  const [layers, setLayers] = useState<MapLayers>({ others: true, roads: true, parks: true, names: true });
  const toggle = (layer: keyof MapLayers): void => setLayers((current) => ({ ...current, [layer]: !current[layer] }));
  const measure = MEASURES.find((candidate) => candidate.key === key)!;
  const zip = data.zips.find((candidate) => candidate.zip === chosen) ?? data.zips[0]!;

  return (
    <Screens label="Map and zip codes">
      <Screen id="map" title="The map" detail={products ? 'Shade it by flower, vape, edible or other consumers' : 'Shade it by any measure'}>
        <section class="plate plate-marked">
          <header class="section-plate-head">
            <div>
              <h2>{products ? 'Where consumers of each product live' : 'Map by zip code'}</h2>
              <p class="basis">
                The {data.zips.length} zip codes with any part within 5 miles of the store. {SURVEY}. Zip code areas follow postal zip codes closely but not exactly. The store’s mailing address is 63117; it
                stands on the line between 63117 and 63139.
              </p>
            </div>
          </header>
          <div class="map-controls">
            {products ? (
              <div class="field map-products">
                <span class="field-label" id="map-product-label">
                  Shade the map by consumers of
                </span>
                <div class="segmented" role="group" aria-labelledby="map-product-label">
                  {MAP_CHOICES.map((choice) => (
                    <button key={choice.key} type="button" class="segment" aria-pressed={key === choice.key} onClick={() => setKey(choice.key)}>
                      {choice.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div class="field">
                <label for="map-measure">Shade the map by</label>
                <select id="map-measure" value={key} onChange={(event) => setKey(event.currentTarget.value as typeof key)}>
                  {MEASURE_GROUPS.map((group) => (
                    <optgroup key={group} label={group}>
                      {MEASURES.filter((candidate) => candidate.group === group).map((candidate) => (
                        <option key={candidate.key} value={candidate.key}>
                          {candidate.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            )}
            {data.context !== null && (
              <div class="field">
                <span class="field-label" id="map-view-label">
                  Area shown
                </span>
                <div class="segmented map-views" role="group" aria-labelledby="map-view-label">
                  {MAP_VIEWS.map((id) => (
                    <button key={id} type="button" class="segment" aria-pressed={view === id} onClick={() => setView(id)}>
                      {id === 'all' ? `All ${data.zips.length} zip codes` : 'Around the store'}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <fieldset class="map-layers">
              <legend>Show on the map</legend>
              {MAP_LAYERS.filter(([layer]) => layer === 'others' || data.context !== null).map(([layer, label]) => (
                <label class="map-toggle" key={layer}>
                  <input type="checkbox" checked={layers[layer]} onChange={() => toggle(layer)} />
                  {label}
                </label>
              ))}
            </fieldset>
          </div>
          <div class="zip-map-layout">
            <ZipMap data={data} measure={measure} chosen={zip.zip} view={view} layers={layers} onChoose={setChosen} />
            <ZipDetail zip={zip} measure={measure} path={path} />
          </div>
          <p class="basis map-basis">
            Dispensaries are the state’s list of licensed dispensaries with a street address. {data.dispensariesOnStateList} are on the list statewide.
            {data.context !== null && ' Roads, rivers, city names and campuses are from the U.S. Census Bureau, 2025. St. Louis neighborhoods and city parks are from the City of St. Louis.'}
          </p>
        </section>
      </Screen>
      <Screen id="zip-codes" title="Zip codes, highest first" figure={String(data.zips.length)} detail={measure.short}>
        <RankedZips data={data} measure={measure} chosen={zip.zip} onChoose={setChosen} />
      </Screen>
    </Screens>
  );
}

function Loaded({ path, part }: { path: string; part: 'consumers' | 'people' }) {
  const { data, failed } = useDemographics();
  if (failed) return <p class="notice">The demographics did not load. Reload this page.</p>;
  if (data === null) return <p class="empty">Loading the demographics.</p>;
  if (part === 'consumers') return <Consumers data={data} path={path} map={<MapAndRanking data={data} path={path} products />} />;
  return (
    <div class="demographics">
      <Screens label="People who live here">
        <Screen id="zip-codes" title="Map and zip codes" figure={String(data.zips.length)} detail="Income, age, renting, students and more">
          <MapAndRanking data={data} path={path} products={false} />
        </Screen>
        <Screen id="areas" title="The seven areas around the store" figure={String(data.areas.length)} detail="Hi-Pointe, Dogtown, Clayton and the rest">
          <SevenAreas areas={data.areas} />
        </Screen>
        <Screen id="districts" title="State report figures nearby" detail="The market study districts on this map">
          <DistrictsOnMap />
        </Screen>
      </Screens>
    </div>
  );
}

type Part = 'consumers' | 'people' | 'traffic';

const PARTS: Array<[Part, string, string]> = [
  ['consumers', 'Who consumes what', 'Flower, vape, edibles and concentrates, by age and by zip code'],
  ['people', 'People who live here', 'Income, age, renting and the seven areas around the store'],
  ['traffic', 'Traffic past the store', 'Vehicles a day on Highway 40 and the streets, and the busiest hours'],
];

export function DemographicsPage({ path }: { path: string }) {
  const [part, setPart] = useState<Part>('consumers');
  const phone = usePhone();
  if (phone) {
    return (
      <Screens label="Local demographics">
        {PARTS.map(([value, label, detail]) => (
          <Screen key={value} id={value} title={label} detail={detail}>
            {value === 'traffic' ? <Traffic path={path} /> : <Loaded path={path} part={value} />}
          </Screen>
        ))}
      </Screens>
    );
  }
  return (
    <div class="demographics-parts">
      <div class="segmented demographics-switch" role="group" aria-label="Local demographics views">
        {PARTS.map(([value, label]) => (
          <button key={value} type="button" class="segment" aria-pressed={part === value} onClick={() => void withTransition(() => setPart(value))}>
            {label}
          </button>
        ))}
      </div>
      {part === 'traffic' ? <Traffic path={path} /> : <Loaded key={part} path={path} part={part} />}
    </div>
  );
}

