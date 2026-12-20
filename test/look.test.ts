import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

describe('the Hi-Pointe name as a header', () => {
  it('is their own wordmark on the Hi-Pointe page, with the name still read out', () => {
    const page = read('web/app/pages/SectionPage.tsx');
    expect(page).toMatch(/section\.id === 'hi-pointe' \? \(\s*<h1 class="page-wordmark">\s*<Wordmark \/>\s*<\/h1>/);
    expect(read('web/app/parts/Wordmark.tsx')).toContain('<span class="wordmark" role="img" aria-label="Hi-Pointe Cannabis" />');
    expect(read('web/app/styles/art.css')).toMatch(/\.wordmark \{[^}]*mask: url\('\.\.\/\.\.\/shared\/art\/hi-pointe-wordmark\.webp'\) center \/ contain no-repeat;/);
    expect(statSync(join(ROOT, 'web/shared/art/hi-pointe-wordmark.webp')).size).toBeGreaterThan(8000);
  });

  it('is set in capital lettering where it sits inside a longer header', () => {
    expect(read('web/app/pages/HeadToHeadPage.tsx')).toContain('<HiPointeName /> Cannabis and {store.name}');
    expect(read('web/app/styles/art.css')).toMatch(/\.hi-pointe-name \{[^}]*font-weight: 800;[^}]*text-transform: uppercase;/);
  });
});

describe('the neon sign in the top bar', () => {
  const shell = read('web/app/Shell.tsx');
  const css = read('web/app/styles/shell.css');

  it('is on every page but Home, links to Home, and reads as the store name', () => {
    expect(shell).toMatch(/\{current\?\.id !== 'home' && \(\s*<Link class="neon" href="\/" aria-label="Hi-Pointe Cannabis, Home">\s*<span class="neon-word" aria-hidden="true">\s*HI-POINTE\s*<\/span>/);
    expect(shell).not.toContain('masthead-crest');
  });

  it('flickers on once and stays still for people who ask for less motion', () => {
    expect(css).toMatch(/\.neon-word \{[^}]*animation: neon-on 2600ms 900ms both;/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.neon::before,\s*\.neon::after,\s*\.neon-word \{\s*animation: none;/);
    expect(css).toMatch(/@keyframes neon-on \{[\s\S]*?100% \{\s*opacity: 1;/);
  });
});

describe('the sign-in page', () => {
  const html = read('web/sign-in/index.html');
  const css = read('web/sign-in/sign-in.css');
  const script = read('web/sign-in/main.ts');

  it('shows the logo alone first, with the form behind it, and no neon sign', () => {
    expect(html).toMatch(/<div class="entry-stage" id="entry-stage">\s*<div class="entry-face">\s*<div class="crest entry-crest">\s*<img [^>]*alt="Hi-Pointe Cannabis"[^>]*\/>\s*<\/div>\s*<\/div>\s*<form class="plate plate-marked entry-form" id="sign-in" novalidate>/);
    expect(html).not.toMatch(/neon|\sstyle=/);
    expect(css).toMatch(/\.entry-stage \.entry-form \{[^}]*transform: rotateY\(-180deg\);/);
  });

  it('turns over to the form after a few seconds, at once on a click or a key, and on its own if the script never runs', () => {
    expect(script).toContain('const LOGO_MS = 2800;');
    expect(script).toMatch(/setTimeout\(openForm, still \? LOGO_STILL_MS : LOGO_MS\);\s*stage\.addEventListener\('click', openForm\);\s*addEventListener\('keydown', openForm\);/);
    expect(script).toMatch(/stage\.classList\.add\('is-open'\);[\s\S]*?setTimeout\(\(\) => username\.focus\(\), TURN_MS\);/);
    expect(css).toMatch(/\.entry-stage\.is-open \.entry-form \{\s*transform: none;/);
    expect(css).toMatch(/\.entry-stage\.is-open \.entry-face \{\s*transform: rotateY\(180deg\);\s*pointer-events: none;/);
    expect(css).toMatch(/\.entry-stage \.entry-form \{[^}]*animation: entry-form-late 1ms 8s forwards;/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.entry-face,\s*\.entry-stage \.entry-form \{\s*transition: none;/);
  });
});

describe('the opening screen', () => {
  it('stays up four seconds after the last line is written', () => {
    const script = read('web/app/splash.ts');
    expect(script).toContain('const HOLD_MS = 4000;');
    expect(script).toContain('const LONGEST_MS = 10000;');
    expect(read('web/app/styles/splash.css')).toContain('animation: splash-expire 1ms 12s forwards;');
  });
});

describe('the Home name panel', () => {
  it('keeps the panel to one compact band with the logo, the name and a quiet line on who the store is', () => {
    const home = read('web/app/styles/home.css');
    expect(home).toMatch(/\.letterhead \{\s*display: grid;\s*grid-template-columns: auto minmax\(0, 1fr\) auto;/);
    expect(read('web/app/pages/Home.tsx')).toMatch(/<p class="letterhead-creed">\s*Independent, St\. Louis made/);
    expect(home).toMatch(/\.letterhead \.nameplate-crest \{\s*width: 170px;/);
  });
});

describe('the two pictures', () => {
  const css = read('web/app/styles/art.css');

  it('ghost the seedling behind the cultivation strains, under the list and out of the way of clicks', () => {
    expect(read('web/app/parts/CultivationStrains.tsx')).toMatch(/<aside class="plate strain-panel" aria-labelledby="strain-panel-title">\s*<span class="strain-panel-ghost" aria-hidden="true" \/>\s*<details/);
    expect(css).toMatch(/\.strain-panel-ghost \{[^}]*mask: url\('\.\.\/\.\.\/shared\/art\/seedling\.webp'\)[^}]*opacity: 0\.14;\s*pointer-events: none;/);
    expect(css).toMatch(/\.strain-panel > details \{\s*position: relative;/);
    expect(statSync(join(ROOT, 'web/shared/art/seedling.webp')).size).toBeGreaterThan(20000);
  });

  it('show the glass piece clearly, once, on the house brands chapter', () => {
    expect(read('web/app/parts/CompanyProfile.tsx')).toContain(`{chapter.slug === 'brands' && <span class="chapter-art-glass" aria-hidden="true" />}`);
    expect(css).toMatch(/\.chapter-art-glass \{[^}]*background: url\('\.\.\/\.\.\/shared\/art\/glass-banger\.webp'\) center \/ contain no-repeat;/);
    expect(css).not.toMatch(/\.chapter-art-glass \{[^}]*opacity/);
    expect(statSync(join(ROOT, 'web/shared/art/glass-banger.webp')).size).toBeGreaterThan(50000);
  });
});

describe('the leaf background', () => {
  const sheets = (folder: string): string[] =>
    readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? sheets(join(folder, entry.name)) : entry.name.endsWith('.css') ? [join(folder, entry.name)] : [],
    );

  it('is in three places and no more', () => {
    const uses = sheets('web').flatMap((path) => read(path).match(/leaf-field\.webp/g) ?? []);
    expect(uses).toHaveLength(3);
    const size = statSync(join(ROOT, 'web/shared/art/leaf-field.webp')).size;
    expect(size).toBeGreaterThan(40000);
    expect(size).toBeLessThan(200000);
  });

  it('sits behind the sign-in page, faint and out of the way of clicks', () => {
    expect(read('web/sign-in/index.html')).toMatch(/<body>\s*<div class="entry-leaves" aria-hidden="true"><\/div>/);
    expect(read('web/sign-in/sign-in.css')).toMatch(/\.entry-leaves \{\s*position: fixed;\s*inset: 0;\s*z-index: -1;[^}]*leaf-field\.webp[^}]*opacity: 0\.1;\s*pointer-events: none;/);
  });

  it('sits behind the logo and the crossword on the opening screen', () => {
    expect(read('web/app/styles/splash.css')).toMatch(/html\[data-splash='play'\] \.splash::before \{\s*position: absolute;\s*inset: 0;\s*z-index: -1;[^}]*leaf-field\.webp[^}]*opacity: 0\.12;/);
  });

  it('sits inside the Home name panel, behind the logo, the line and the clock', () => {
    expect(read('web/app/pages/Home.tsx')).toMatch(/<section class="plate plate-marked letterhead"[^>]*>\s*<span class="letterhead-leaves" aria-hidden="true" \/>/);
    const css = read('web/app/styles/art.css');
    expect(css).toMatch(/\.letterhead \{\s*isolation: isolate;/);
    expect(css).toMatch(/\.letterhead-leaves \{\s*position: absolute;\s*inset: 0;\s*z-index: -1;[^}]*leaf-field\.webp[^}]*opacity: 0\.09;\s*pointer-events: none;/);
  });
});
