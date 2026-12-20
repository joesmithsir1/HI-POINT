import type { Bounds, MapFrame, Ring } from './projection';

export interface MapRoad {
  name: string;
  kind: 'interstate' | 'street';
  level?: 1 | 2;
  lines: Ring[];
}

export interface MapArea {
  name: string;
  rings: Ring[];
}

export type MapLabelKind = 'shield' | 'city' | 'neighborhood' | 'park' | 'water' | 'landmark' | 'street';

export interface MapLabel {
  text: string;
  kind: MapLabelKind;
  at: [number, number];
  level: 1 | 2;
  angle?: number;
}

export interface MapContext {
  bounds: Bounds;
  near: { zoom: number };
  roads: MapRoad[];
  water: MapArea[];
  parks: MapArea[];
  labels: MapLabel[];
  wide: {
    bounds: Bounds;
    roads: Array<{ name: string; lines: Ring[] }>;
    water: MapArea[];
    places: Array<{ name: string; at: [number, number] }>;
  };
}

export type MapView = 'all' | 'near';

export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function viewBoxAt(frame: Pick<MapFrame, 'width' | 'height'>, center: [number, number], zoom: number, progress: number): ViewBox {
  const scale = 1 + (zoom - 1) * progress;
  const width = frame.width / scale;
  const height = frame.height / scale;
  const x = frame.width / 2 + (center[0] - frame.width / 2) * progress - width / 2;
  const y = frame.height / 2 + (center[1] - frame.height / 2) * progress - height / 2;
  return {
    x: Math.min(Math.max(0, x), frame.width - width),
    y: Math.min(Math.max(0, y), frame.height - height),
    width,
    height,
  };
}

export function shownLabels(labels: MapLabel[], view: MapView, names: boolean, roads: boolean, parks: boolean): MapLabel[] {
  return labels.filter((label) => {
    if (label.level === 2 && view !== 'near') return false;
    if (label.kind === 'shield' || label.kind === 'street') return roads;
    if (label.kind === 'park' || label.kind === 'water') return parks;
    return names;
  });
}

export function eased(progress: number): number {
  return progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
}
