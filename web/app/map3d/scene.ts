import { flown, HALF_SEEN, sightOf, type Camera, type Sight } from './camera';
import { BLOCK_BYTES, blocks, lineLength, pointAlong, readParts, RIBBON_BYTES, ribbon, ROAD_CLASSES, type GroundIndex, type Mesh, type Point, type RoadClass } from './ground';

export type Color = [number, number, number];

export interface Palette {
  sky: Color;
  land: Color;
  park: Color;
  water: Color;
  road: Record<RoadClass, Color>;
  block: Color;
  own: Color;
  store: Color;
  tracked: Color;
  value: Color;
  valueLow: Color;
  traffic: Color;
  outline: Color;
  car: Color;
  steel: Color;
}

export const DARK: Palette = {
  sky: [0.012, 0.013, 0.018],
  land: [0.045, 0.047, 0.055],
  park: [0.045, 0.12, 0.08],
  water: [0.03, 0.075, 0.12],
  road: { minor: [0.19, 0.195, 0.215], third: [0.25, 0.255, 0.28], second: [0.31, 0.315, 0.345], main: [0.38, 0.39, 0.42], ramp: [0.32, 0.33, 0.36], motorway: [0.46, 0.47, 0.51] },
  block: [0.36, 0.365, 0.39],
  own: [1, 0.24, 0.62],
  store: [0.62, 0.63, 0.67],
  tracked: [0.96, 0.96, 0.98],
  value: [0.12, 0.71, 1],
  valueLow: [0.06, 0.2, 0.32],
  traffic: [0.63, 0.42, 1],
  outline: [0.45, 0.47, 0.53],
  car: [1, 0.97, 0.88],
  steel: [0.78, 0.8, 0.84],
};

export const LIGHT: Palette = {
  sky: [0.8, 0.81, 0.83],
  land: [0.85, 0.855, 0.865],
  park: [0.72, 0.8, 0.72],
  water: [0.6, 0.71, 0.8],
  road: { minor: [0.96, 0.96, 0.965], third: [1, 1, 1], second: [1, 1, 1], main: [1, 1, 1], ramp: [0.95, 0.95, 0.96], motorway: [0.42, 0.43, 0.47] },
  block: [0.74, 0.745, 0.76],
  own: [0.72, 0, 0.4],
  store: [0.35, 0.36, 0.4],
  tracked: [0.04, 0.04, 0.05],
  value: [0, 0.35, 0.58],
  valueLow: [0.62, 0.74, 0.83],
  traffic: [0.33, 0.13, 0.72],
  outline: [0.3, 0.31, 0.35],
  car: [0.05, 0.05, 0.07],
  steel: [0.5, 0.52, 0.56],
};

const HALF_WIDTH: Record<RoadClass, [meters: number, pixels: number, farthest: number]> = {
  minor: [4, 0.45, 11_000],
  third: [5.5, 0.6, 30_000],
  second: [7, 0.8, 60_000],
  main: [8, 1, 60_000],
  ramp: [4.5, 0.6, 14_000],
  motorway: [9, 1.3, 60_000],
};

const RIBBON_VERTEX = `#version 300 es
in vec2 a_at; in vec2 a_way; in float a_side;
uniform mat4 u_view; uniform float u_unit, u_meters, u_pixels, u_perPixel;
out float v_side; out float v_far;
void main() {
  vec2 at = a_at * u_unit;
  vec4 mid = u_view * vec4(at, 0.0, 1.0);
  float wide = max(u_meters, u_pixels * u_perPixel * mid.w);
  gl_Position = u_view * vec4(at + a_way / 63.0 * wide, 0.0, 1.0);
  v_side = a_side; v_far = mid.w;
}`;

const FLAT_VERTEX = `#version 300 es
in vec2 a_at; uniform mat4 u_view; uniform float u_unit; out float v_side; out float v_far;
void main() { gl_Position = u_view * vec4(a_at * u_unit, 0.0, 1.0); v_side = 0.0; v_far = gl_Position.w; }`;

const FLAT_FRAGMENT = `#version 300 es
precision highp float;
in float v_side; in float v_far; uniform vec4 u_color; uniform vec3 u_sky; uniform float u_haze, u_glow; out vec4 color;
void main() {
  float haze = 1.0 - exp(-pow(v_far / u_haze, 2.0));
  float edge = u_glow > 0.5 ? pow(1.0 - abs(v_side), 0.7) : 1.0;
  color = vec4(mix(u_color.rgb, u_sky, haze), u_color.a * edge);
}`;

const BLOCK_VERTEX = `#version 300 es
in vec3 a_at; in vec3 a_facing; in float a_top; uniform mat4 u_view; uniform float u_unit; uniform vec3 u_eye;
out vec3 v_facing; out float v_top; out float v_far; out float v_high; out vec3 v_to;
void main() { vec3 at = a_at * u_unit; gl_Position = u_view * vec4(at, 1.0); v_facing = a_facing; v_top = a_top; v_far = gl_Position.w; v_high = at.z; v_to = u_eye - at; }`;

const BLOCK_FRAGMENT = `#version 300 es
precision highp float;
in vec3 v_facing; in float v_top; in float v_far; in float v_high; in vec3 v_to; uniform vec3 u_color, u_sky; uniform float u_haze, u_own; out vec4 color;
void main() {
  vec3 facing = normalize(v_facing);
  float sun = max(dot(facing, normalize(vec3(-0.45, -0.55, 0.7))), 0.0);
  float back = max(dot(facing, normalize(vec3(0.7, 0.35, 0.3))), 0.0);
  float shade = 0.42 + 0.62 * sun + 0.2 * back;
  shade *= mix(0.62, 1.0, clamp(v_top, 0.0, 1.0));
  float floors = facing.z < 0.5 && v_far < 2200.0 ? smoothstep(0.38, 0.5, abs(fract(v_high / 3.6) - 0.5)) * 0.1 * (1.0 - v_far / 2200.0) : 0.0;
  float rim = pow(1.0 - abs(dot(facing, normalize(v_to))), 4.0) * 0.12;
  vec3 lit = u_color * (shade - floors) + rim * u_color + u_own * u_color * 0.35;
  color = vec4(mix(lit, u_sky, 1.0 - exp(-pow(v_far / u_haze, 2.0))), 1.0);
}`;

const POST_VERTEX = `#version 300 es
in vec3 a_at; in vec3 a_facing; uniform mat4 u_view; uniform vec3 u_place, u_size; out vec3 v_facing; out float v_up; out float v_far;
void main() { gl_Position = u_view * vec4(u_place + a_at * u_size, 1.0); v_facing = a_facing; v_up = a_at.z; v_far = gl_Position.w; }`;

const POST_FRAGMENT = `#version 300 es
precision highp float;
in vec3 v_facing; in float v_up; in float v_far; uniform vec3 u_low, u_high, u_sky; uniform float u_haze, u_alpha; out vec4 color;
void main() {
  vec3 facing = normalize(v_facing);
  float light = 0.62 + 0.5 * max(dot(facing, normalize(vec3(-0.45, -0.55, 0.7))), 0.0);
  color = vec4(mix(mix(u_low, u_high, v_up) * light, u_sky, (1.0 - exp(-pow(v_far / u_haze, 2.0))) * 0.6), u_alpha);
}`;

const CAR_VERTEX = `#version 300 es
in vec3 a_car; uniform mat4 u_view; uniform float u_perPixel; out float v_kind;
void main() { gl_Position = u_view * vec4(a_car.xy, 2.0, 1.0); gl_PointSize = clamp(9.0 / (u_perPixel * gl_Position.w), 2.4, 13.0) * (a_car.z > 0.5 ? 1.7 : 1.0); v_kind = a_car.z; }`;

const CAR_FRAGMENT = `#version 300 es
precision highp float;
in float v_kind; uniform vec3 u_car, u_own; out vec4 color;
void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; color = vec4(v_kind > 0.5 ? u_own : u_car, 1.0 - smoothstep(0.55, 1.0, r)); }`;

interface Drawn {
  array: WebGLVertexArrayObject;
  count: number;
  type: number;
}

class Program {
  readonly program: WebGLProgram;
  private readonly spots = new Map<string, WebGLUniformLocation | null>();

  constructor(private readonly gl: WebGL2RenderingContext, vertex: string, fragment: string, attributes: string[]) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (gl.getShaderParameter(shader, gl.COMPILE_STATUS) !== true) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
      gl.attachShader(program, shader);
    }
    attributes.forEach((name, spot) => gl.bindAttribLocation(program, spot, name));
    gl.linkProgram(program);
    if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) throw new Error(gl.getProgramInfoLog(program) ?? 'program');
    this.program = program;
  }

  set(values: Record<string, number | readonly number[] | Float32Array>): void {
    const { gl } = this;
    gl.useProgram(this.program);
    for (const [name, value] of Object.entries(values)) {
      if (!this.spots.has(name)) this.spots.set(name, gl.getUniformLocation(this.program, name));
      const spot = this.spots.get(name)!;
      if (typeof value === 'number') gl.uniform1f(spot, value);
      else if (value.length === 16) gl.uniformMatrix4fv(spot, false, value as Float32Array);
      else if (value.length === 4) gl.uniform4f(spot, value[0]!, value[1]!, value[2]!, value[3]!);
      else gl.uniform3f(spot, value[0]!, value[1]!, value[2]!);
    }
  }
}

export interface Post {
  x: number;
  y: number;
  share: number;
  kind: 'own' | 'tracked' | 'store' | 'value';
  chosen: boolean;
}

export interface TrafficLine {
  id: number;
  lines: Point[][];
  share: number;
  chosen: boolean;
  dim: boolean;
}

export interface SceneState {
  posts: Post[];
  zipShare: Record<string, number>;
  chosenZip: string | null;
  traffic: TrafficLine[];
  buildings: boolean;
  streets: boolean;
}

export const NOTHING: SceneState = { posts: [], zipShare: {}, chosenZip: null, traffic: [], buildings: true, streets: true };

const ARCH = { x: 10_447, y: -872 };
const FEET = 0.3048;

function archMesh(): { vertices: Float32Array; indices: Uint16Array } {
  const steps = 48;
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const across = -299.2239 + (598.4478 * step) / steps;
    const height = (693.8597 - 68.7672 * Math.cosh(0.0100333 * across)) * FEET;
    const slope = -68.7672 * 0.0100333 * Math.sinh(0.0100333 * across);
    const side = ((54 - (37 * Math.max(0, height / FEET)) / 625) / 2) * FEET;
    const size = Math.hypot(1, slope);
    const [outY, outZ] = [-slope / size, 1 / size];
    const middle = across * FEET;
    for (const [e, n] of [[-1, 0.577], [1, 0.577], [0, -1.155]] as const) {
      const facing = Math.hypot(e, n);
      vertices.push(ARCH.x + e * side, ARCH.y + middle + outY * n * side, Math.max(0, height + outZ * n * side), e / facing, (outY * n) / facing, (outZ * n) / facing);
    }
    if (step < steps) {
      const base = step * 3;
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) indices.push(base + a, base + b, base + 3 + a, base + b, base + 3 + b, base + 3 + a);
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

function postMesh(sides: number, taper: number): { vertices: Float32Array; indices: Uint16Array } {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let side = 0; side < sides; side += 1) {
    const [a, b] = [(side / sides) * Math.PI * 2, ((side + 1) / sides) * Math.PI * 2];
    const way = (a + b) / 2;
    const base = vertices.length / 6;
    for (const [angle, up] of [[a, 0], [b, 0], [a, 1], [b, 1]] as const) vertices.push(Math.cos(angle) * (up === 1 ? taper : 1), Math.sin(angle) * (up === 1 ? taper : 1), up, Math.cos(way), Math.sin(way), 0);
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    const top = vertices.length / 6;
    vertices.push(0, 0, 1, 0, 0, 1, Math.cos(a) * taper, Math.sin(a) * taper, 1, 0, 0, 1, Math.cos(b) * taper, Math.sin(b) * taper, 1, 0, 0, 1);
    indices.push(top, top + 1, top + 2);
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

const MOST_CARS = 1500;

interface Lane {
  line: Point[];
  length: number;
  cars: number;
  back: boolean;
}

export class Scene {
  palette: Palette = DARK;
  state: SceneState = NOTHING;
  camera: Camera;
  sight: Sight;
  onFrame: (camera: Camera, sight: Sight) => void = () => undefined;

  private readonly gl: WebGL2RenderingContext;
  private readonly unit: number;
  private readonly flat: Program;
  private readonly road: Program;
  private readonly block: Program;
  private readonly post: Program;
  private readonly car: Program;
  private readonly roads: Record<RoadClass, Drawn>;
  private readonly land: Drawn;
  private readonly water: Drawn;
  private readonly park: Drawn;
  private readonly zip: Drawn;
  private readonly outlines: Record<string, Drawn> = {};
  private readonly buildings: Drawn;
  private readonly tall: number;
  private readonly own: number;
  private readonly slab: Drawn;
  private readonly spike: Drawn;
  private readonly arch: Drawn;
  private traffic = new Map<number, Drawn>();
  private readonly carArray: WebGLVertexArrayObject;
  private readonly carBuffer: WebGLBuffer;
  private readonly carData = new Float32Array(MOST_CARS * 3);
  private lanes: Lane[] = [];
  private stops = 0;
  private flight: { from: Camera; to: Camera; began: number; lasts: number } | null = null;
  private circling = false;
  private frame = 0;
  private last = 0;
  private clock = 0;
  private lost = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly index: GroundIndex, buffer: ArrayBuffer, start: Camera, private readonly still: boolean) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (gl === null) throw new Error('no 3D');
    this.gl = gl;
    this.unit = index.unit;
    this.camera = start;
    this.sight = sightOf(start, 1, 1);
    this.flat = new Program(gl, FLAT_VERTEX, FLAT_FRAGMENT, ['a_at']);
    this.road = new Program(gl, RIBBON_VERTEX, FLAT_FRAGMENT, ['a_at', 'a_way', 'a_side']);
    this.block = new Program(gl, BLOCK_VERTEX, BLOCK_FRAGMENT, ['a_at', 'a_facing', 'a_top']);
    this.post = new Program(gl, POST_VERTEX, POST_FRAGMENT, ['a_at', 'a_facing']);
    this.car = new Program(gl, CAR_VERTEX, CAR_FRAGMENT, ['a_car']);
    const parts = readParts(index, buffer);
    this.roads = Object.fromEntries(ROAD_CLASSES.map((kind) => [kind, this.strip(ribbon(parts[`road_${kind}`]!, parts[`road_${kind}_n`]!))])) as Record<RoadClass, Drawn>;
    this.land = this.surface(new Int16Array([-32000, -27400, 21600, -27400, 21600, 22800, -32000, 22800]), new Uint32Array([0, 1, 2, 0, 2, 3]));
    this.water = this.surface(parts.water_v as Int16Array, parts.water_t as Uint32Array);
    this.park = this.surface(parts.park_v as Int16Array, parts.park_t as Uint32Array);
    this.zip = this.surface(parts.zip_v as Int16Array, parts.zip_t as Uint32Array);
    for (const [zip, { o }] of Object.entries(index.zips)) this.outlines[zip] = this.strip(ribbon(o.flat(2), o.map((ring) => ring.length)));
    const made = blocks(parts.b_n!, parts.b_h!, parts.b_v!, parts.b_t!, [0, 0]);
    this.tall = made.tall;
    this.own = made.own[1];
    this.buildings = this.solid(made);
    this.slab = this.shape(postMesh(4, 1));
    this.spike = this.shape(postMesh(6, 0.12));
    this.arch = this.shape(archMesh());
    this.carArray = gl.createVertexArray();
    this.carBuffer = gl.createBuffer();
    gl.bindVertexArray(this.carArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.carBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.carData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.bindVertexArray(null);
    canvas.addEventListener('webglcontextlost', () => {
      this.lost = true;
    });
  }

  private buffers(vertices: AllowSharedBufferSource, indices: AllowSharedBufferSource, layout: () => void): WebGLVertexArrayObject {
    const { gl } = this;
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    layout();
    gl.bindVertexArray(null);
    return array;
  }

  private attribute(spot: number, size: number, type: number, fits: boolean, stride: number, offset: number): void {
    this.gl.enableVertexAttribArray(spot);
    this.gl.vertexAttribPointer(spot, size, type, fits, stride, offset);
  }

  private surface(vertices: Int16Array, indices: Uint32Array): Drawn {
    const { gl } = this;
    return { array: this.buffers(vertices as BufferSource, indices as BufferSource, () => this.attribute(0, 2, gl.SHORT, false, 4, 0)), count: indices.length, type: gl.UNSIGNED_INT };
  }

  private strip({ vertices, indices }: Mesh): Drawn {
    const { gl } = this;
    const array = this.buffers(vertices, indices as BufferSource, () => {
      this.attribute(0, 2, gl.SHORT, false, RIBBON_BYTES, 0);
      this.attribute(1, 2, gl.BYTE, false, RIBBON_BYTES, 4);
      this.attribute(2, 1, gl.BYTE, false, RIBBON_BYTES, 6);
    });
    return { array, count: indices.length, type: gl.UNSIGNED_INT };
  }

  private solid({ vertices, indices }: Mesh): Drawn {
    const { gl } = this;
    const array = this.buffers(vertices, indices as BufferSource, () => {
      this.attribute(0, 3, gl.SHORT, false, BLOCK_BYTES, 0);
      this.attribute(1, 3, gl.BYTE, true, BLOCK_BYTES, 6);
      this.attribute(2, 1, gl.UNSIGNED_BYTE, true, BLOCK_BYTES, 9);
    });
    return { array, count: indices.length, type: gl.UNSIGNED_INT };
  }

  private shape({ vertices, indices }: { vertices: Float32Array; indices: Uint16Array }): Drawn {
    const { gl } = this;
    const array = this.buffers(vertices as BufferSource, indices as BufferSource, () => {
      this.attribute(0, 3, gl.FLOAT, false, 24, 0);
      this.attribute(1, 3, gl.FLOAT, false, 24, 12);
    });
    return { array, count: indices.length, type: gl.UNSIGNED_SHORT };
  }

  private draw(drawn: Drawn, from = 0, count = drawn.count): void {
    if (count <= 0) return;
    this.gl.bindVertexArray(drawn.array);
    this.gl.drawElements(this.gl.TRIANGLES, count, drawn.type, from * (drawn.type === this.gl.UNSIGNED_INT ? 4 : 2));
  }

  show(state: Partial<SceneState>): void {
    this.state = { ...this.state, ...state };
    for (const line of this.state.traffic) {
      if (!this.traffic.has(line.id)) this.traffic.set(line.id, this.strip(ribbon(line.lines.flat(2), line.lines.map((each) => each.length))));
    }
    this.wake();
  }

  cars(lines: Array<{ lines: Point[][]; perHour: number }>, stops: number): void {
    const all = lines.reduce((sum, line) => sum + line.perHour, 0);
    this.lanes = [];
    this.stops = stops;
    if (all > 0) {
      for (const road of lines) {
        const total = road.lines.reduce((sum, line) => sum + lineLength(line), 0);
        const split = road.lines.length === 1 ? road.lines.flatMap((line) => [{ line, back: false }, { line, back: true }]) : road.lines.map((line, each) => ({ line, back: each % 2 === 1 }));
        const lanes = split.reduce((sum, lane) => sum + lineLength(lane.line), 0);
        for (const { line, back } of split) {
          const length = lineLength(line);
          this.lanes.push({ line, back, length, cars: Math.round(Math.min(260, ((road.perHour / 3600 / 13) * total * this.unit) / 1.2) * (length / lanes)) });
        }
      }
    }
    this.wake();
  }

  fly(to: Camera, lasts = 1600): void {
    this.circling = false;
    if (this.still) {
      this.camera = to;
      this.flight = null;
    } else this.flight = { from: this.camera, to, began: performance.now(), lasts };
    this.wake();
  }

  circle(on: boolean): void {
    this.circling = on && !this.still;
    this.wake();
  }

  halt(): void {
    this.flight = null;
    this.circling = false;
  }

  move(camera: Camera): void {
    this.halt();
    this.camera = camera;
    this.wake();
  }

  wake(): void {
    if (this.frame === 0 && !this.lost) this.frame = requestAnimationFrame((now) => this.step(now));
  }

  private step(now: number): void {
    this.frame = 0;
    const passed = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.flight !== null) {
      const part = (now - this.flight.began) / this.flight.lasts;
      this.camera = flown(this.flight.from, this.flight.to, part);
      if (part >= 1) this.flight = null;
    } else if (this.circling) this.camera = { ...this.camera, heading: this.camera.heading + passed * 0.12 };
    if (this.lanes.length > 0) this.clock += passed;
    this.render();
    if (this.flight !== null || this.circling || (this.lanes.length > 0 && !this.still)) this.wake();
  }

  private render(): void {
    const { gl, canvas, palette, unit, state } = this;
    const dots = Math.min(devicePixelRatio || 1, 2);
    const [wide, high] = [canvas.clientWidth, canvas.clientHeight];
    if (wide === 0 || high === 0) return;
    if (canvas.width !== Math.round(wide * dots) || canvas.height !== Math.round(high * dots)) {
      canvas.width = Math.round(wide * dots);
      canvas.height = Math.round(high * dots);
    }
    const sight = sightOf(this.camera, wide, high);
    this.sight = sight;
    const far = this.camera.distance;
    const haze = far * 4.4 + 12_000;
    const common = { u_view: sight.matrix, u_unit: unit, u_sky: palette.sky, u_haze: haze };
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(...palette.sky, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const fill = (drawn: Drawn, color: Color, alpha = 1, from = 0, count = drawn.count): void => {
      this.flat.set({ ...common, u_color: [...color, alpha], u_glow: 0 });
      this.draw(drawn, from, count);
    };
    const line = (drawn: Drawn, color: Color, meters: number, pixels: number, alpha = 1, glow = 0): void => {
      this.road.set({ ...common, u_perPixel: sight.perPixel, u_meters: meters, u_pixels: pixels, u_color: [...color, alpha], u_glow: glow });
      this.draw(drawn);
    };
    this.flat.set({ ...common, u_unit: unit * 5, u_color: [...palette.land, 1], u_glow: 0 });
    this.draw(this.land);
    for (const [zip, share] of Object.entries(state.zipShare)) {
      const found = this.index.zips[zip];
      if (found !== undefined) fill(this.zip, palette.value, 0.03 + share * 0.16, found.t[0], found.t[1]);
    }
    fill(this.park, palette.park);
    fill(this.water, palette.water);
    if (state.streets) {
      for (const kind of ROAD_CLASSES) {
        const [meters, pixels, farthest] = HALF_WIDTH[kind];
        const seen = Math.min(1, Math.max(0, (farthest - far) / (farthest * 0.35)));
        if (seen > 0) line(this.roads[kind], palette.road[kind], meters, pixels, seen);
      }
    }
    if (Object.keys(state.zipShare).length > 0) for (const [zip, drawn] of Object.entries(this.outlines)) if (zip !== state.chosenZip) line(drawn, palette.outline, 3, 0.55, 0.5);
    if (state.chosenZip !== null && this.outlines[state.chosenZip] !== undefined) line(this.outlines[state.chosenZip]!, palette.value, 8, 1.8);
    for (const road of [...state.traffic].sort((a, b) => Number(a.chosen) - Number(b.chosen) || a.share - b.share)) {
      const drawn = this.traffic.get(road.id);
      if (drawn === undefined) continue;
      const [meters, pixels] = [4 + road.share * 9, 1.4 + road.share * 5];
      line(drawn, palette.traffic, meters * 1.8, pixels * 2.1, road.dim ? 0.1 : road.chosen ? 0.6 : 0.34, 1);
      line(drawn, palette.traffic, meters, pixels, road.dim ? 0.3 : 0.95);
      if (road.chosen) line(drawn, palette.tracked, meters * 0.18, Math.max(0.7, pixels * 0.18));
    }
    if (this.lanes.length > 0) this.drawCars(sight);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    if (state.buildings) {
      const set = (color: Color, own: number): void => this.block.set({ ...common, u_eye: sight.eye, u_color: color, u_own: own });
      set(palette.own, 1);
      this.draw(this.buildings, 0, this.own);
      set(palette.block, 0);
      this.draw(this.buildings, this.own, (far < 15_000 ? this.buildings.count : this.tall) - this.own);
    }
    const stand = { u_view: sight.matrix, u_sky: palette.sky, u_haze: haze, u_alpha: 1 };
    this.post.set({ ...stand, u_place: [0, 0, 0], u_size: [1, 1, 1], u_low: palette.steel, u_high: palette.steel });
    this.draw(this.arch);
    for (const post of state.posts) {
      const spot = this.reach(post);
      const color = palette[post.kind];
      this.post.set({ ...stand, u_place: [post.x, post.y, 0], u_size: [spot.wide, spot.wide, spot.tall], u_low: post.kind === 'value' ? palette.valueLow : color, u_high: post.chosen && post.kind === 'value' ? palette.tracked : color });
      this.draw(post.kind === 'value' ? this.slab : this.spike);
    }
    gl.bindVertexArray(null);
    this.onFrame(this.camera, sight);
  }

  reach(post: Pick<Post, 'share' | 'kind'>): { wide: number; tall: number } {
    const far = this.camera.distance * HALF_SEEN;
    if (post.kind === 'value') return { wide: far * 0.017, tall: Math.max(far * 0.012, far * 0.34 * post.share) };
    const [wide, tall] = post.kind === 'own' ? [0.02, 0.2] : post.kind === 'tracked' ? [0.012, 0.1] : [0.008, 0.055];
    return { wide: far * wide, tall: Math.max(far * tall, 26) };
  }

  private drawCars(sight: Sight): void {
    const { gl, unit, carData } = this;
    let count = 0;
    let numbered = 0;
    for (const lane of this.lanes) {
      const speed = 13 / (lane.length * unit);
      for (let each = 0; each < lane.cars && count < MOST_CARS; each += 1) {
        numbered += 1;
        const part = (each / lane.cars + ((numbered * 0.618) % 1) * (0.6 / lane.cars) + this.clock * speed) % 1;
        const [x, y] = pointAlong(lane.line, lane.back ? 1 - part : part);
        const pullsIn = this.stops > 0 && (numbered * 0.7548) % 1 < Math.max(0.012, this.stops / 1000);
        carData.set([x * unit, y * unit, pullsIn ? 1 : 0], count * 3);
        count += 1;
      }
    }
    gl.bindVertexArray(this.carArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.carBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, carData, 0, count * 3);
    this.car.set({ u_view: sight.matrix, u_perPixel: sight.perPixel, u_car: this.palette.car, u_own: this.palette.own });
    gl.drawArrays(gl.POINTS, 0, count);
  }

  close(): void {
    cancelAnimationFrame(this.frame);
    this.frame = -1;
    this.lost = true;
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
