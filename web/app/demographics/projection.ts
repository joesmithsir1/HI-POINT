export type Ring = Array<[number, number]>;
export type Shapes = Record<string, Ring[]>;

export type Bounds = [west: number, south: number, east: number, north: number];

export interface MapFrame {
  width: number;
  height: number;
  point: (longitude: number, latitude: number) => [number, number];
  path: (rings: Ring[]) => string;
  line: (points: Ring) => string;
  holds: (longitude: number, latitude: number) => boolean;
}

export function boundsOf(shapes: Shapes): Bounds {
  const points = Object.values(shapes).flat(2);
  return [
    Math.min(...points.map((point) => point[0])),
    Math.min(...points.map((point) => point[1])),
    Math.max(...points.map((point) => point[0])),
    Math.max(...points.map((point) => point[1])),
  ];
}

export function mapFrame(shapes: Shapes, width: number, pad: number): MapFrame {
  return frameOf(boundsOf(shapes), width, pad);
}

export function frameOf([west, south, east, north]: Bounds, width: number, pad: number): MapFrame {
  const squeeze = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const scale = (width - pad * 2) / ((east - west) * squeeze);
  const point = (longitude: number, latitude: number): [number, number] => [pad + (longitude - west) * squeeze * scale, pad + (north - latitude) * scale];
  const line = (points: Ring): string =>
    points.map(([longitude, latitude], index) => `${index === 0 ? 'M' : 'L'}${point(longitude, latitude).map((value) => value.toFixed(1)).join(' ')}`).join('');
  return {
    width,
    height: (north - south) * scale + pad * 2,
    point,
    path: (rings) => rings.map((ring) => `${line(ring)}Z`).join(''),
    line,
    holds: (longitude, latitude) => longitude >= west && longitude <= east && latitude >= south && latitude <= north,
  };
}

const MOVES: Array<[number, number]> = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0], [0, -2], [0, 2]];

export function clearOf([x, y]: [number, number], marks: Array<[number, number]>, wide: number, tall: number): [number, number] {
  for (const [across, down] of MOVES) {
    const spot: [number, number] = [x + across * wide, y + down * tall];
    if (marks.every(([markX, markY]) => Math.abs(markX - spot[0]) >= wide || Math.abs(markY - spot[1]) >= tall)) return spot;
  }
  return [x, y];
}
