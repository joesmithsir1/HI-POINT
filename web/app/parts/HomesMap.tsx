import { useMemo, useRef } from 'preact/hooks';
import type { ZipArea } from '../../../src/shared/api';
import type { DemographicData } from '../demographics-store';
import { rounded } from '../demographics/consumers';
import { CONSUMERS_PER_DOT, dotPaths, groupHomes, homesOn, type Point } from '../demographics/dots';
import { mapFrame } from '../demographics/projection';
import { pictureOfSvg } from '../export/svg-picture';
import { Exportable } from './Exportable';

const MAP_WIDE = 420;
const MAP_PAD = 8;

export function HomesMap({ data, zips, countOf, words, named }: { data: DemographicData; zips: ZipArea[]; countOf: (zip: ZipArea) => number; words: string; named: string[] }) {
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
  const dots = homes === null ? null : dotPaths(groups, homes);
  const closest = groups.reduce((sum, group) => sum + group.closest, 0);
  const title = `Where ${words} live, by zip code`;
  return (
    <Exportable title={title} table={false} picture={() => pictureOfSvg(svg.current!, title, `One dot is ${CONSUMERS_PER_DOT} estimated ${words}. The zip codes with numbers have the most.`, [])}>
      <svg class="zip-map homes-map" ref={svg} viewBox={`0 0 ${frame.width} ${frame.height.toFixed(0)}`} role="img" aria-label={title}>
        {zips.map((zip) => (
          <path key={zip.zip} class="zip-shape zip-plain" d={frame.path(data.shapes[zip.zip] ?? [])}>
            <title>{`${zip.zip}: an estimated ${rounded(countOf(zip))} ${words}`}</title>
          </path>
        ))}
        {homes !== null && dots !== null && (
          <g class="map-dots">
            <path class="map-closest" d={`${homes.closest.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')}Z`} />
            <path class="dots-others" d={dots.others} />
            <path class="dots-closest" d={dots.closest} />
          </g>
        )}
        {zips
          .filter((zip) => named.includes(zip.zip))
          .map((zip) => {
            const [x, y] = frame.point(zip.labelLongitude, zip.labelLatitude);
            return (
              <text key={zip.zip} class="zip-label homes-label" x={x.toFixed(1)} y={y.toFixed(1)} text-anchor="middle" dominant-baseline="middle">
                {zip.zip}
              </text>
            );
          })}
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
      </svg>
      <p class="basis homes-key">
        One dot is {CONSUMERS_PER_DOT} {words}. Blue dots, an estimated {rounded(closest)}, live closer to Hi-Pointe than to any other dispensary.
      </p>
    </Exportable>
  );
}
