import { useMemo, useRef } from 'preact/hooks';
import type { ZipArea } from '../../../src/shared/api';
import type { DemographicData } from '../demographics-store';
import { rounded, roundedCount } from '../demographics/consumers';
import { groupHomes, homesOn, type Point } from '../demographics/dots';
import { labelSpots } from '../demographics/label-spots';
import { classBreaks, classOf, shadeOf } from '../demographics/measures';
import { mapFrame } from '../demographics/projection';
import { pictureOfSvg } from '../export/svg-picture';
import { usePhone } from '../phone';
import { Exportable } from './Exportable';
import { TopZipLabels, TopZipOutlines, type TopZip } from './TopZips';

const MAP_WIDE = 420;
const MAP_PAD = 8;
const LABEL_SCALE = 0.85;
const SHADES = 5;
const STORE_PIN = 22;
const LABEL_SCALE_SMALL = 1.1;

export function HomesMap({ data, zips, countOf, words, named }: { data: DemographicData; zips: ZipArea[]; countOf: (zip: ZipArea) => number; words: string; named: string[] }) {
  const small = usePhone();
  const svg = useRef<SVGSVGElement>(null);
  const frame = useMemo(() => mapFrame(Object.fromEntries(zips.map((zip) => [zip.zip, data.shapes[zip.zip] ?? []])), MAP_WIDE, MAP_PAD), [data.shapes, zips.length]);
  const home = data.stores.find((store) => store.isHiPointe);
  const homes = useMemo(() => {
    const at = (place: { longitude: number; latitude: number }): Point => frame.point(place.longitude, place.latitude);
    const empty = data.context === null ? [] : [...data.context.parks, ...data.context.water].map((area) => area.rings);
    const shapes = Object.fromEntries(zips.map((zip) => [zip.zip, data.shapes[zip.zip] ?? []]));
    return home === undefined ? null : homesOn(frame, shapes, empty, at(home), [...data.stores.filter((store) => !store.isHiPointe), ...data.dispensaries].map(at));
  }, [data, frame]);
  const groups = homes === null ? [] : groupHomes(zips, homes, countOf);
  const breaks = classBreaks(zips.map(countOf), SHADES);
  const top = named.flatMap((code): TopZip[] => zips.filter((zip) => zip.zip === code).map((zip) => ({ zip, count: roundedCount(countOf(zip)) })));
  const spots = useMemo(() => {
    const areas = top.map(({ zip }) => ({ at: frame.point(zip.labelLongitude, zip.labelLatitude), rings: (data.shapes[zip.zip] ?? []).map((ring) => ring.map(([longitude, latitude]) => frame.point(longitude, latitude))) }));
    const store = home === undefined ? [] : [{ at: frame.point(home.longitude, home.latitude), wide: STORE_PIN, tall: STORE_PIN }];
    return labelSpots(areas, store, [], small ? LABEL_SCALE_SMALL : LABEL_SCALE);
  }, [top.map((entry) => entry.zip.zip).join(' '), frame, small]);
  const closest = groups.reduce((sum, group) => sum + group.closest, 0);
  const highlight = named.length < zips.length ? 'The highlighted zip codes have the most.' : 'The zip codes are numbered from the most.';
  const title = `Where ${words} live, by zip code`;
  return (
    <Exportable title={title} table={false} picture={() => pictureOfSvg(svg.current!, title, `A brighter zip code has more ${words}, estimated. ${highlight}`, [])}>
      <svg class="zip-map homes-map" ref={svg} viewBox={`0 0 ${frame.width} ${frame.height.toFixed(0)}`} role="img" aria-label={title}>
        {zips.map((zip) => (
          <path key={zip.zip} class={`zip-shape zip-shade-${shadeOf(classOf(countOf(zip), breaks), breaks.length + 1, SHADES)}`} d={frame.path(data.shapes[zip.zip] ?? [])}>
            <title>{`${zip.zip}: an estimated ${rounded(countOf(zip))} ${words}`}</title>
          </path>
        ))}
        {homes !== null && <path class="map-closest" d={`${homes.closest.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')}Z`} />}
        <TopZipOutlines top={top} pathOf={(zip) => frame.path(data.shapes[zip] ?? [])} />
        {home !== undefined &&
          (() => {
            const [x, y] = frame.point(home.longitude, home.latitude);
            return (
              <g class="homes-store" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
                <path d="M0 -8L8 0L0 8L-8 0Z" />
                <title>Hi-Pointe Cannabis</title>
              </g>
            );
          })()}
        <TopZipLabels top={top} spots={spots} />
      </svg>
      <p class="basis homes-key">
        A brighter zip code has more of them. {highlight} An estimated {rounded(closest)} live inside the dashed line, closer to Hi-Pointe than to any other dispensary.
      </p>
    </Exportable>
  );
}
