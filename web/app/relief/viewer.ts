import { readRelief, type ReliefMesh } from './format';
import { eased, fit, sway, toward, turnMatrix, type Turn } from './motion';

export interface ReliefModel {
  mesh: string;
  color: string;
  normal: string;
  surface?: string;
  mapping: 'cube' | 'planar';
  finish: 'matte' | 'metal';
  spins: boolean;
}

const CAMERA = 6;
const SPIN_RATE = 0.28;
const FACE_TARGETS = [0x8515, 0x8516, 0x8517, 0x8518, 0x8519, 0x851a];

const VERTEX = `
attribute vec3 a_position;
attribute vec3 a_normal;
uniform vec3 u_low;
uniform vec3 u_high;
uniform mat3 u_turn;
uniform vec2 u_scale;
varying vec3 v_object;
varying vec3 v_normal;
varying vec3 v_world;
void main() {
  vec3 p = u_low + (a_position + 32768.0) / 65535.0 * (u_high - u_low);
  v_object = p;
  v_normal = a_normal / 127.0;
  vec3 w = u_turn * (p - 0.5 * (u_low + u_high));
  v_world = w;
  gl_Position = vec4(w.x * u_scale.x, w.y * u_scale.y, -w.z * 0.5, 1.0 - w.z / ${CAMERA}.0);
}`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_color;
uniform sampler2D u_normal;
uniform sampler2D u_surface;
uniform samplerCube u_colorCube;
uniform samplerCube u_normalCube;
uniform mat3 u_turn;
uniform vec4 u_frame;
uniform float u_cube;
uniform float u_metal;
varying vec3 v_object;
varying vec3 v_normal;
varying vec3 v_world;

vec3 room(vec3 r, float rough) {
  float up = r.y * 0.5 + 0.5;
  vec3 c = mix(vec3(0.05, 0.055, 0.065), vec3(0.82, 0.85, 0.9), up * up);
  float tight = mix(26.0, 3.0, rough);
  c += vec3(2.4) * pow(max(dot(r, normalize(vec3(-0.5, 0.62, 0.6))), 0.0), tight);
  c += vec3(0.5, 0.56, 0.72) * pow(max(dot(r, normalize(vec3(0.75, 0.1, 0.65))), 0.0), tight * 0.5);
  c += vec3(0.22) * pow(1.0 - abs(r.y), 6.0);
  return c;
}

void main() {
  vec3 base;
  vec3 n;
  vec3 surface = vec3(1.0, 1.0, 0.0);
  if (u_cube > 0.5) {
    vec3 d = vec3(v_object.x - u_frame.x, v_object.y - u_frame.y, (v_object.z - u_frame.z) * u_frame.w);
    base = textureCube(u_colorCube, d).rgb;
    n = textureCube(u_normalCube, d).rgb * 2.0 - 1.0;
  } else {
    vec2 uv = vec2((v_object.x - u_frame.x) / (u_frame.y - u_frame.x), (u_frame.w - v_object.y) / (u_frame.w - u_frame.z));
    base = texture2D(u_color, uv).rgb;
    vec3 facing = normalize(v_normal);
    n = mix(facing, texture2D(u_normal, uv).rgb * 2.0 - 1.0, smoothstep(0.3, 0.6, facing.z));
    surface = texture2D(u_surface, uv).rgb;
  }
  base = pow(base, vec3(2.2));
  n = normalize(u_turn * n);
  vec3 toEye = normalize(vec3(0.0, 0.0, ${CAMERA}.0) - v_world);
  if (dot(n, toEye) < 0.0 && u_cube < 0.5) n = -n;
  vec3 key = normalize(vec3(-0.45, 0.6, 0.66));
  vec3 fill = normalize(vec3(0.6, -0.2, 0.5));
  float lit = max(dot(n, key), 0.0);
  vec3 c;
  if (u_metal > 0.5) {
    float rough = surface.g;
    float metal = surface.b;
    vec3 f0 = mix(vec3(0.04), base, metal);
    float edge = pow(1.0 - max(dot(n, toEye), 0.0), 5.0);
    c = room(reflect(-toEye, n), rough) * (f0 + (1.0 - f0) * edge * (1.0 - rough)) + base * (1.0 - metal) * (0.2 + 0.9 * lit);
  } else {
    c = base * (0.2 + 0.14 * (0.5 + 0.5 * n.y) + 1.15 * lit + 0.24 * max(dot(n, fill), 0.0));
  }
  c = c / (1.0 + 0.35 * c);
  gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`;

function picture(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(url));
    image.src = url;
  });
}

function shader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const made = gl.createShader(type);
  if (made === null) return null;
  gl.shaderSource(made, source);
  gl.compileShader(made);
  return gl.getShaderParameter(made, gl.COMPILE_STATUS) === true ? made : null;
}

function flatTexture(gl: WebGLRenderingContext, unit: number, image: TexImageSource | null): void {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  if (image === null) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 0, 255]));
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (image === null) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  } else {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
}

async function cubeTexture(gl: WebGLRenderingContext, unit: number, strip: HTMLImageElement | null): Promise<void> {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, gl.createTexture());
  const side = strip === null ? 1 : strip.naturalHeight;
  for (let face = 0; face < 6; face += 1) {
    if (strip === null) {
      gl.texImage2D(FACE_TARGETS[face]!, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 255, 255]));
    } else {
      const part = await createImageBitmap(strip, face * side, 0, side, side, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.texImage2D(FACE_TARGETS[face]!, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, part);
      part.close();
    }
  }
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (strip === null) {
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  } else {
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
}

export async function startRelief(canvas: HTMLCanvasElement, model: ReliefModel): Promise<(() => void) | null> {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (gl === null) return null;
  const [file, color, normal, surface] = await Promise.all([
    fetch(model.mesh).then((response) => (response.ok ? response.arrayBuffer() : null)),
    picture(model.color),
    picture(model.normal),
    model.surface === undefined ? null : picture(model.surface),
  ]).catch(() => [null, null, null, null] as const);
  const mesh: ReliefMesh | null = file === null ? null : readRelief(file);
  if (mesh === null || color === null || normal === null) return null;

  const vertex = shader(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = shader(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (vertex === null || fragment === null || program === null) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) return null;
  gl.useProgram(program);

  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const cube = model.mapping === 'cube';
  flatTexture(gl, 0, cube ? null : color);
  flatTexture(gl, 1, cube ? null : normal);
  flatTexture(gl, 2, surface);
  await cubeTexture(gl, 3, cube ? color : null);
  await cubeTexture(gl, 4, cube ? normal : null);

  const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
  gl.uniform1i(at('u_color'), 0);
  gl.uniform1i(at('u_normal'), 1);
  gl.uniform1i(at('u_surface'), 2);
  gl.uniform1i(at('u_colorCube'), 3);
  gl.uniform1i(at('u_normalCube'), 4);
  gl.uniform1f(at('u_cube'), cube ? 1 : 0);
  gl.uniform1f(at('u_metal'), model.finish === 'metal' ? 1 : 0);
  gl.uniform3fv(at('u_low'), mesh.low);
  gl.uniform3fv(at('u_high'), mesh.high);
  gl.uniform4fv(at('u_frame'), mesh.frame);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 3, gl.SHORT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
  const normalAt = gl.getAttribLocation(program, 'a_normal');
  if (normalAt >= 0) {
    gl.enableVertexAttribArray(normalAt);
    gl.vertexAttribPointer(normalAt, 3, gl.BYTE, false, 4, 0);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  const span = Math.hypot(mesh.high[0] - mesh.low[0], mesh.high[2] - mesh.low[2]);
  const wide = model.spins ? span : mesh.high[0] - mesh.low[0];
  const tall = mesh.high[1] - mesh.low[1];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const began = performance.now();
  let turn: Turn = { yaw: 0, pitch: 0 };
  let pointer: Turn | null = null;
  let spun = 0;
  let last = began;
  let frame = 0;
  let seen = false;
  let stopped = false;

  function draw(now: number): void {
    frame = 0;
    if (stopped) return;
    if (pointer === null && now - last < 30) {
      frame = requestAnimationFrame(draw);
      return;
    }
    const width = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
    const height = Math.round(canvas.clientHeight * Math.min(devicePixelRatio, 2));
    if (width === 0 || height === 0) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const seconds = (now - began) / 1000;
    const moving = !still.matches;
    if (moving && model.spins && pointer === null) spun += ((now - last) / 1000) * SPIN_RATE;
    last = now;
    const rest: Turn = model.spins ? { yaw: 0, pitch: moving ? sway(seconds).pitch : 0 } : moving ? sway(seconds) : { yaw: 0, pitch: 0 };
    turn = eased(turn, pointer ?? rest, 0.08);
    gl!.viewport(0, 0, width, height);
    gl!.uniformMatrix3fv(at('u_turn'), false, turnMatrix({ yaw: turn.yaw + spun, pitch: turn.pitch }));
    gl!.uniform2fv(at('u_scale'), fit(width, height, wide, tall));
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
    gl!.drawElements(gl!.TRIANGLES, mesh!.indexCount, gl!.UNSIGNED_SHORT, 0);
    const settling = Math.abs(turn.yaw - (pointer ?? rest).yaw) + Math.abs(turn.pitch - (pointer ?? rest).pitch) > 0.002;
    if (seen && !document.hidden && (moving || settling)) frame = requestAnimationFrame(draw);
  }

  function wake(): void {
    if (frame === 0 && !stopped) {
      last = performance.now();
      frame = requestAnimationFrame(draw);
    }
  }

  function onMove(event: PointerEvent): void {
    const box = canvas.getBoundingClientRect();
    pointer = toward((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
    wake();
  }

  function onLeave(): void {
    pointer = null;
    wake();
  }

  const watcher = new IntersectionObserver((entries) => {
    seen = entries.some((entry) => entry.isIntersecting);
    if (seen) wake();
  });
  watcher.observe(canvas);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    stopped = true;
  });

  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    watcher.disconnect();
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerleave', onLeave);
    document.removeEventListener('visibilitychange', wake);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
}
