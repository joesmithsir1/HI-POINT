import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { readRelief } from '../web/app/relief/format';
import { eased, fit, MOST_PITCH, MOST_YAW, sway, toward, turnMatrix } from '../web/app/relief/motion';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

function file(name: string): ArrayBuffer {
  const bytes = readFileSync(join(ROOT, 'web/shared/models', name));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('a 3D model file', () => {
  it.each([
    ['heart.bin', 20000, 60000],
    ['crest.bin', 60000, 90000],
  ])('%s reads whole, with every triangle pointing at a real point', (name, fewest, most) => {
    const mesh = readRelief(file(name))!;
    expect(mesh).not.toBeNull();
    expect(mesh.indexCount / 3).toBeGreaterThan(fewest);
    expect(mesh.indexCount / 3).toBeLessThan(most);
    expect(mesh.positions).toHaveLength(mesh.vertexCount * 3);
    expect(mesh.normals).toHaveLength(mesh.vertexCount * 4);
    expect(mesh.indices).toHaveLength(mesh.indexCount);
    let highest = 0;
    for (const index of mesh.indices) if (index > highest) highest = index;
    expect(highest).toBe(mesh.vertexCount - 1);
    for (let axis = 0; axis < 3; axis += 1) expect(mesh.high[axis]!).toBeGreaterThan(mesh.low[axis]!);
    expect(mesh.high[0] - mesh.low[0]).toBeCloseTo(1.903, 2);
  });

  it('keeps the heart full and round and the sign thin', () => {
    const heart = readRelief(file('heart.bin'))!;
    const crest = readRelief(file('crest.bin'))!;
    expect(heart.high[2] - heart.low[2]).toBeGreaterThan(0.8);
    expect(crest.high[2] - crest.low[2]).toBeLessThan(0.15);
    expect(heart.frame[3]).toBe(2);
    expect(crest.frame[1]).toBeGreaterThan(crest.frame[0]);
  });

  it.each([
    ['too short', (bytes: Uint8Array) => bytes.slice(0, 40)],
    ['cut off', (bytes: Uint8Array) => bytes.slice(0, bytes.length - 4)],
    ['longer than its counts say', (bytes: Uint8Array) => new Uint8Array([...bytes.slice(0, 2000), ...new Uint8Array(8)])],
    ['another kind of file', (bytes: Uint8Array) => Uint8Array.from(bytes, (value, index) => (index === 0 ? 0x47 : value))],
  ])('is refused when it is %s', (_name, change) => {
    const changed = change(new Uint8Array(file('heart.bin')));
    expect(readRelief(changed.buffer.slice(changed.byteOffset, changed.byteOffset + changed.byteLength) as ArrayBuffer)).toBeNull();
  });

  it('is refused when it has more points than a 16-bit index can reach', () => {
    const vertexCount = 70000;
    const bytes = new Uint8Array(52 + vertexCount * 6 + vertexCount * 4 + 8);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, 0x31525048, true);
    view.setUint32(4, vertexCount, true);
    view.setUint32(8, 3, true);
    expect(readRelief(bytes.buffer)).toBeNull();
    view.setUint32(4, 2, true);
    const small = bytes.slice(0, 52 + 12 + 8 + 8);
    expect(readRelief(small.buffer.slice(0, small.byteLength) as ArrayBuffer)).not.toBeNull();
  });

  it('is small enough to load on a page', () => {
    const sizes = ['heart.bin', 'heart-color.webp', 'heart-normal.webp', 'crest.bin', 'crest-color.webp', 'crest-normal.webp', 'crest-surface.webp'].map(
      (name) => statSync(join(ROOT, 'web/shared/models', name)).size,
    );
    expect(sizes.every((size) => size > 10000)).toBe(true);
    expect(sizes[0]! + sizes[1]! + sizes[2]!).toBeLessThan(1_300_000);
    expect(sizes[3]! + sizes[4]! + sizes[5]! + sizes[6]!).toBeLessThan(1_400_000);
  });
});

describe('how a 3D model moves', () => {
  it('rocks gently and never far enough to show the back of the sign', () => {
    for (let seconds = 0; seconds < 60; seconds += 0.25) {
      const { yaw, pitch } = sway(seconds);
      expect(Math.abs(yaw)).toBeLessThanOrEqual(0.36);
      expect(Math.abs(pitch)).toBeLessThanOrEqual(0.07);
    }
    expect(sway(Math.PI).yaw).toBeCloseTo(0.36, 5);
  });

  it('turns toward the pointer, within limits, and stays level at the middle', () => {
    expect(toward(0.5, 0.5)).toEqual({ yaw: 0, pitch: 0 });
    expect(toward(1, 1)).toEqual({ yaw: MOST_YAW, pitch: MOST_PITCH });
    expect(toward(-3, 9)).toEqual({ yaw: -MOST_YAW, pitch: MOST_PITCH });
    expect(toward(0.75, 0.25).yaw).toBeCloseTo(MOST_YAW / 2, 6);
  });

  it('eases part of the way each frame', () => {
    expect(eased({ yaw: 0, pitch: 1 }, { yaw: 1, pitch: 0 }, 0.25)).toEqual({ yaw: 0.25, pitch: 0.75 });
  });

  it('turns about the upright axis for yaw and leaves length unchanged', () => {
    const still = turnMatrix({ yaw: 0, pitch: 0 });
    expect(still).toEqual([1, 0, -0, 0, 1, 0, 0, -0, 1]);
    const quarter = turnMatrix({ yaw: Math.PI / 2, pitch: 0 });
    const turned = [quarter[0]! * 1 + quarter[3]! * 0 + quarter[6]! * 0, quarter[1]!, quarter[2]!];
    expect(turned[0]).toBeCloseTo(0, 6);
    expect(turned[2]).toBeCloseTo(-1, 6);
    const any = turnMatrix({ yaw: 0.7, pitch: -0.2 });
    for (const column of [0, 3, 6]) expect(Math.hypot(any[column]!, any[column + 1]!, any[column + 2]!)).toBeCloseTo(1, 6);
  });

  it('fits the model inside the box whatever the box shape', () => {
    const [x, y] = fit(400, 200, 2, 1);
    expect(x * 2).toBeCloseTo(1.8, 6);
    expect(y * 1).toBeCloseTo(1.8, 6);
    const [narrowX, narrowY] = fit(100, 400, 2, 1);
    expect(narrowX * 2).toBeCloseTo(1.8, 6);
    expect(narrowY * 1).toBeLessThan(0.5);
    expect(fit(0, 100, 2, 1)).toEqual([0, 0]);
  });
});

describe('the 3D pieces on the page', () => {
  const shell = read('web/app/Shell.tsx');
  const part = read('web/app/parts/Relief.tsx');
  const viewer = read('web/app/relief/viewer.ts');
  const css = read('web/app/styles/art.css');

  it('turns the heart slowly: under a third of a turn every seven seconds', () => {
    const viewer = read('web/app/relief/viewer.ts');
    const rate = Number(/const SPIN_RATE = ([\d.]+);/.exec(viewer)![1]);
    expect(rate).toBeGreaterThan(0.15);
    expect(rate).toBeLessThan(0.3);
    expect(viewer).toMatch(/spun \+= \(\(now - last\) \/ 1000\) \* SPIN_RATE;/);
  });

  it('puts the heart at the top right of a page, in the margin where there is one, never beside the skyline and crossword on the Hi-Pointe page, and only the silver sign at the end', () => {
    expect(shell).toMatch(/\{rail !== undefined && \(\s*<div class="rail">\s*\{banner === undefined && <Relief name="heart" \/>\}\s*\{rail\}\s*<\/div>\s*\)\}/);
    expect(shell).toMatch(/<div class="stage-foot">\s*<span class="ghost ghost-foot" data-scene=\{footScene\} aria-hidden="true" \/>\s*<Relief name="crest" \/>\s*<div class="tailpiece" aria-hidden="true">/);
  });

  it('stands the heart above the page title on a page with no margin', () => {
    expect(shell).toMatch(/\{rail === undefined && \(\s*<div class="stage-heart">\s*<Relief name="heart" \/>/);
    expect(css).toMatch(/\.stage-heart \{\s*position: absolute;\s*top: 10px;\s*right: 0;/);
    expect(shell.match(/<Relief name="heart" \/>/g)).toHaveLength(2);
  });

  it('turns the heart all the way round, matte, and rocks the sign, as metal', () => {
    expect(part).toContain("heart: { mesh: heartMesh, color: heartColor, normal: heartNormal, mapping: 'cube', finish: 'matte', spins: true },");
    expect(part).toContain("crest: { mesh: crestMesh, color: crestColor, normal: crestNormal, surface: crestSurface, mapping: 'planar', finish: 'metal', spins: false },");
  });

  it('loads a model only when it is about to be seen, and stops it when the page is left', () => {
    expect(part).toMatch(/new IntersectionObserver\(\s*\(entries\) => \{\s*if \(!entries\.some\(\(entry\) => entry\.isIntersecting\) \|\| canvas\.current === null\) return;\s*watcher\.disconnect\(\);\s*void startRelief\(/);
    expect(part).toMatch(/return \(\) => \{\s*left = true;\s*watcher\.disconnect\(\);\s*stop\?\.\(\);/);
    expect(part).toContain('if (holder.current !== null) watcher.observe(holder.current);');
    expect(part.match(/startRelief\(/g)).toHaveLength(1);
    expect(viewer).toContain("gl.getExtension('WEBGL_lose_context')?.loseContext();");
  });

  it('draws only while on screen and in an open tab, at a limited rate, and holds still for reduced motion', () => {
    expect(viewer).toContain('if (seen && !document.hidden && (moving || settling)) frame = requestAnimationFrame(draw);');
    expect(viewer).toContain('if (pointer === null && now - last < 30) {');
    expect(viewer).toContain("const still = matchMedia('(prefers-reduced-motion: reduce)');");
    expect(viewer).toContain('Math.min(devicePixelRatio, 2)');
  });

  it('falls back to the flat heart, and to nothing for the sign, when 3D cannot start', () => {
    expect(viewer).toMatch(/const gl = canvas\.getContext\('webgl', [^)]*\);\s*if \(gl === null\) return null;/);
    expect(viewer).toContain('if (mesh === null || color === null || normal === null) return null;');
    expect(css).toMatch(/\.relief-heart \{[^}]*background: url\('\.\.\/\.\.\/shared\/art\/stl-heart\.webp'\) center \/ 82% no-repeat;/);
    expect(css).toMatch(/\.relief-heart\.is-live \{\s*background: none;/);
    expect(css).toMatch(/\.relief-crest:not\(\.is-live\) \{\s*height: 0;/);
    expect(css).toMatch(/\.relief canvas \{[^}]*opacity: 0;/);
    expect(css).toMatch(/\.relief\.is-live canvas \{\s*opacity: 1;/);
  });

  it('shows the heart only on a laptop-width page', () => {
    expect(css).toMatch(/\.relief-heart \{\s*display: none;/);
    expect(css).toMatch(/@media \(min-width: 1100px\) \{\s*\.relief-heart \{\s*display: block;/);
  });

  it('uses no word the shader language reserves as a name', () => {
    const shaders = viewer.slice(viewer.indexOf('const VERTEX'), viewer.indexOf('function picture'));
    for (const word of ['flat', 'input', 'output', 'sample', 'filter', 'active', 'common', 'union', 'half', 'fixed', 'packed', 'noise', 'smooth', 'layout', 'centroid', 'superp']) {
      expect([word, new RegExp(`\\b(?:vec[234]|float|mat[34]) ${word}\\b`).test(shaders)]).toEqual([word, false]);
    }
  });
});
