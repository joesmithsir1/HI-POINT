import { shownLabels, type MapContext, type MapLabel, type MapView } from '../demographics/context';
import { frameOf, type MapFrame } from '../demographics/projection';

const SHIELD_TALL = 13;

function Label({ label, frame }: { label: MapLabel; frame: MapFrame }) {
  const [x, y] = frame.point(label.at[0], label.at[1]);
  if (label.kind === 'shield') {
    const wide = 8 + label.text.length * 5.6;
    return (
      <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
        <g class="map-pin map-shield">
          <rect x={-wide / 2} y={-SHIELD_TALL / 2} width={wide} height={SHIELD_TALL} rx="3" />
          <text text-anchor="middle" dominant-baseline="central">
            {label.text}
          </text>
        </g>
      </g>
    );
  }
  return (
    <text
      class={`map-name map-name-${label.kind}`}
      x={x.toFixed(1)}
      y={y.toFixed(1)}
      text-anchor="middle"
      dominant-baseline="middle"
      transform={label.angle === undefined ? undefined : `rotate(${label.angle} ${x.toFixed(1)} ${y.toFixed(1)})`}
    >
      {label.text}
    </text>
  );
}

export function MapGround({ context, frame, parks }: { context: MapContext; frame: MapFrame; parks: boolean }) {
  if (!parks) return null;
  return (
    <g class="map-ground">
      <defs>
        <pattern id="park-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line class="park-hatch-line" x1="0" y1="0" x2="0" y2="5" />
        </pattern>
      </defs>
      {context.water.map((water) => (
        <path key={water.name} class="map-water" d={frame.path(water.rings)}>
          <title>{water.name}</title>
        </path>
      ))}
      {context.parks.map((park) => (
        <path key={park.name} class="map-park" d={frame.path(park.rings)} fill="url(#park-hatch)">
          <title>{park.name}</title>
        </path>
      ))}
    </g>
  );
}

export function MapRoads({ context, frame, roads }: { context: MapContext; frame: MapFrame; roads: boolean }) {
  if (!roads) return null;
  const ordered = [...context.roads].sort((a, b) => Number(a.kind === 'interstate') - Number(b.kind === 'interstate'));
  return (
    <g class="map-roads">
      {ordered.map((road) => {
        const d = road.lines.map((line) => frame.line(line)).join('');
        return (
          <g key={road.name} class={`map-road map-road-${road.kind}`}>
            <path class="map-road-edge" d={d} />
            <path class="map-road-core" d={d} />
          </g>
        );
      })}
    </g>
  );
}

export function MapNames({ context, frame, view, names, roads, parks, isCovered = () => false }: { context: MapContext; frame: MapFrame; view: MapView; names: boolean; roads: boolean; parks: boolean; isCovered?: (label: MapLabel) => boolean }) {
  return (
    <g class="map-names">
      {shownLabels(context.labels, view, names, roads, parks).filter((label) => !isCovered(label)).map((label) => (
        <Label key={`${label.kind}:${label.text}:${label.at.join(',')}`} label={label} frame={frame} />
      ))}
    </g>
  );
}

const LOCATOR_WIDE = 320;
const LOCATOR_PAD = 4;
const LOCATOR_EDGE = 44;

export function AreaLocator({ context, home }: { context: MapContext; home: [number, number] | null }) {
  const frame = frameOf(context.wide.bounds, LOCATOR_WIDE, LOCATOR_PAD);
  const [west, south, east, north] = context.bounds;
  const [left, top] = frame.point(west, north);
  const [right, bottom] = frame.point(east, south);
  const mark = home === null ? null : frame.point(home[0], home[1]);
  return (
    <figure class="area-locator">
      <figcaption class="zip-key-title">Where this map sits in the St. Louis area</figcaption>
      <svg class="area-locator-map" viewBox={`0 0 ${frame.width} ${frame.height.toFixed(0)}`} role="img" aria-label="The St. Louis area with its interstates and rivers. A box marks the area the zip code map covers.">
        {context.wide.water.map((water) => (
          <path key={water.name} class="map-water" d={frame.path(water.rings)} />
        ))}
        {context.wide.roads.map((road) => (
          <path key={road.name} class="locator-road" d={road.lines.map((line) => frame.line(line)).join('')} />
        ))}
        <rect class="locator-box" x={left.toFixed(1)} y={top.toFixed(1)} width={(right - left).toFixed(1)} height={(bottom - top).toFixed(1)} />
        {context.wide.places.map((place) => {
          const [x, y] = frame.point(place.at[0], place.at[1]);
          const inside = x > left && x < right && y > top && y < bottom;
          const anchor = x > frame.width - LOCATOR_EDGE ? 'end' : x < LOCATOR_EDGE ? 'start' : 'middle';
          return inside ? null : (
            <g key={place.name} class="locator-place">
              <circle cx={x.toFixed(1)} cy={y.toFixed(1)} r="1.8" />
              <text x={x.toFixed(1)} y={(y - 5).toFixed(1)} text-anchor={anchor}>
                {place.name}
              </text>
            </g>
          );
        })}
        {mark !== null && <path class="locator-home" d={`M${mark[0]} ${mark[1] - 5}L${mark[0] + 5} ${mark[1]}L${mark[0]} ${mark[1] + 5}L${mark[0] - 5} ${mark[1]}Z`} />}
      </svg>
    </figure>
  );
}
