import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const ART = 'web/shared/art';
const LIGHTS = ['outer', 'inner', 'word'];

function pixels(name: string): [number, number] {
  const bytes = readFileSync(join(ROOT, ART, name));
  const kind = bytes.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)];
  if (kind === 'VP8 ') return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
  throw new Error(`${name} is not a WebP image this test can measure`);
}

function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`${selector} has no rule`);
  return css.slice(start, css.indexOf('}', start));
}

function timing(block: string): string[] {
  const list = /animation:\s*([^;]+);/.exec(block)![1]!.split(',').map((part) => part.trim().replace(/\s+/g, ' '));
  const delays = /animation-delay: ([^;]+);/.exec(block)?.[1]?.split(',').map((part) => part.trim());
  const durations = /animation-duration: ([^;]+);/.exec(block)?.[1]?.split(',').map((part) => part.trim());
  return list.map((entry, index) => {
    const [name, duration, delay, ...rest] = entry.split(' ');
    return [name, durations?.[index] ?? duration, delays?.[index] ?? delay, ...rest].join(' ');
  });
}

describe('the brick wall', () => {
  const css = read('web/app/styles/wall.css');
  const shell = read('web/app/Shell.tsx');

  it('is behind the top bar and the left panel, under everything in them, and is not read aloud', () => {
    expect(shell).toMatch(/<header class="masthead">\s*<Wall \/>\s*<Link class="neon"/);
    expect(shell).toMatch(/<nav class="tabs" aria-label="Sections" data-fold=\{narrow \? 'narrow' : 'wide'\}>\s*<Wall \/>/);
    expect(read('web/app/parts/Wall.tsx')).toMatch(
      /<span class="wall" aria-hidden="true">\s*<span class="wall-brick" \/>\s*<span class="wall-light wall-light-outer" \/>\s*<span class="wall-light wall-light-inner" \/>\s*<span class="wall-light wall-light-word" \/>\s*<\/span>/,
    );
    expect(rule(css, '.wall')).toMatch(/position: absolute;\s*inset: 0;\s*z-index: -1;\s*overflow: hidden;\s*pointer-events: none;/);
    expect(read('web/app/styles/index.css')).toContain("@import './wall.css';");
  });

  it('is ghosted in dark and light, and fades out toward the buttons on the right of the top bar', () => {
    expect(rule(css, '.shell')).toMatch(/--brick-ghost: 0\.32;/);
    expect(rule(css, ":root[data-theme='light'] .shell")).toMatch(/--brick-ghost: 0\.36;/);
    expect(rule(css, '.wall-brick')).toMatch(/opacity: var\(--brick-ghost\);/);
    expect(rule(css, ":root[data-theme='light'] .wall-brick")).toContain('brick-light.webp');
    expect(rule(css, '.masthead > .wall')).toMatch(/bottom: 2px;\s*mask-image: linear-gradient\(90deg, #000000 0, #000000 34%, transparent 86%\);/);
  });

  it('draws each brick at half the size of its picture, so it is sharp on a dense screen', () => {
    expect(pixels('brick-dark.webp')).toEqual([1104, 528]);
    expect(pixels('brick-light.webp')).toEqual([1104, 528]);
    expect(rule(css, '.wall-brick')).toMatch(/\/ calc\(552px \* var\(--wall-scale\)\) calc\(264px \* var\(--wall-scale\)\) repeat;/);
  });

  it('runs as one wall from the top bar down the left panel: the panel starts its bricks one bar height up', () => {
    expect(rule(css, '.shell')).toMatch(/--bar-height: 81px;/);
    expect(css).toMatch(/@media \(min-width: 700px\) \{\s*\.masthead \{\s*min-height: var\(--bar-height\);/);
    expect(rule(css, '.tabs > .wall .wall-brick')).toMatch(/background-position: var\(--wall-x\) calc\(var\(--wall-y\) - var\(--bar-height\)\);/);
    expect(rule(css, '.tabs > .wall .wall-light')).toMatch(/top: calc\(var\(--wall-y\) - var\(--bar-height\) - 64px \* var\(--wall-scale\)\);/);
  });
});

describe('the neon light on the brick', () => {
  const css = read('web/app/styles/wall.css');
  const sign = read('web/app/styles/shell.css');

  it('is three separate layers, one for each tube and one for the lettering, placed over the bricks they were lit on', () => {
    for (const name of LIGHTS) {
      expect(pixels(`neon-light-${name}.webp`), name).toEqual([1408, 608]);
      expect(rule(css, `.wall-light-${name}`)).toContain(`neon-light-${name}.webp`);
    }
    const layer = rule(css, '.wall-light');
    expect(layer).toMatch(/top: calc\(var\(--wall-y\) - 64px \* var\(--wall-scale\)\);\s*left: calc\(var\(--wall-x\) - 64px \* var\(--wall-scale\)\);/);
    expect(layer).toMatch(/width: calc\(704px \* var\(--wall-scale\)\);\s*height: calc\(304px \* var\(--wall-scale\)\);/);
    expect(layer).toMatch(/mix-blend-mode: plus-lighter;/);
    expect(rule(css, ":root[data-theme='light'] .wall-light")).toMatch(/mix-blend-mode: normal;/);
  });

  it('comes on and flickers with the tube or lettering that casts it, on exactly the same clock', () => {
    const tubes = timing(rule(sign, '.neon::before,\n.neon::after'));
    const after = sign.indexOf('.neon::after {\n  inset: 9px;');
    const inner = timing(`${rule(sign, '.neon::before,\n.neon::after')}${sign.slice(after, sign.indexOf('}', after))}`);
    const word = timing(rule(sign, '.neon-word'));
    expect(tubes).toEqual(['neon-on 2200ms 200ms both', 'neon-flicker 19s 11s infinite']);
    expect(inner).toEqual(['neon-on 2200ms 520ms both', 'neon-flicker 29s 17s infinite']);
    expect(word).toEqual(['neon-on 2600ms 900ms both', 'neon-flicker 13s 7s infinite']);
    expect(timing(rule(css, '.wall-light-outer'))).toEqual(tubes);
    expect(timing(rule(css, '.wall-light-inner'))).toEqual(inner);
    expect(timing(rule(css, '.wall-light-word'))).toEqual(word);
  });

  it('holds still for people who ask for less motion', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.wall-light \{\s*animation: none;/);
  });

  it('follows the smaller sign on a phone: the wall and its light shrink and move together', () => {
    expect(css).toMatch(/@media \(max-width: 699px\) \{\s*\.shell \{\s*--wall-x: -4\.3px;\s*--wall-y: 14px;\s*--wall-scale: 0\.69;/);
    expect(rule(css, '.wall-brick')).toMatch(/var\(--wall-x\) var\(--wall-y\) \//);
  });

  it('keeps the five pictures small', () => {
    const sizes = ['brick-dark.webp', 'brick-light.webp', ...LIGHTS.map((name) => `neon-light-${name}.webp`)].map((name) => statSync(join(ROOT, ART, name)).size);
    for (const size of sizes) expect(size).toBeLessThan(70_000);
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(260_000);
  });
});

describe('the brick on the sign-in screen', () => {
  it('is the whole background, ghosted, strongest behind the logo and the form and dimmer toward the edges', () => {
    expect(read('web/sign-in/index.html')).toMatch(/<body>\s*<div class="entry-wall" aria-hidden="true"><\/div>/);
    const css = read('web/sign-in/sign-in.css');
    const wall = rule(css, '.entry-wall');
    expect(wall).toMatch(/position: fixed;\s*inset: 0;\s*z-index: -1;/);
    expect(wall).toMatch(/brick-dark\.webp'\) center 0 \/ 552px 264px repeat;/);
    expect(wall).toMatch(/mask-image: radial-gradient\(ellipse 80% 78% at 50% 42%, #000000 35%, rgb\(0 0 0 \/ 0\.3\) 100%\);\s*opacity: 0\.55;\s*pointer-events: none;/);
    expect(rule(css, ":root[data-theme='light'] .entry-wall")).toMatch(/brick-light\.webp'\);\s*opacity: 0\.32;/);
    expect(css).not.toMatch(/neon-light/);
  });
});
