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
  const home = read('web/app/styles/home.css');
  const page = read('web/app/pages/Home.tsx');

  it('puts the line on who the store is above the panel, centered', () => {
    expect(page).toMatch(/<div class="home-head">\s*<p class="letterhead-creed">\s*Independent, St\. Louis made\s*<span>Hi-Pointe neighborhood, at the southwest corner of Forest Park<\/span>\s*<\/p>\s*<section class="plate plate-marked letterhead"/);
    expect(home).toMatch(/\.letterhead-creed \{[^}]*text-align: center;/);
  });

  it('centers a larger logo with the name on the left and the date and time on the right', () => {
    expect(home).toMatch(/\.letterhead \{\s*display: grid;\s*grid-template-columns: minmax\(0, 1fr\) auto minmax\(0, 1fr\);/);
    expect(page).toMatch(/<p class="name-frame">[\s\S]*<div\s+class="crest letterhead-crest"[\s\S]*<div class="letterhead-clock">/);
    expect(home).toMatch(/\.letterhead-crest \{\s*width: clamp\(200px, 26vw, 300px\);/);
    expect(home).toMatch(/\.name-frame \{[^}]*justify-self: start;/);
    expect(home).toMatch(/\.letterhead-clock \{\s*justify-self: end;\s*text-align: right;/);
  });

  it('sets the name inside the deco frame from their sign', () => {
    expect(page).toMatch(/<p class="name-frame">\s*<span class="name-frame-art" aria-hidden="true" \/>\s*<span class="name-frame-name">\{name\}<\/span>/);
    expect(home).toMatch(/\.name-frame-art \{[^}]*mask: url\('\.\.\/\.\.\/shared\/art\/deco-frame\.webp'\) center \/ contain no-repeat;/);
    expect(home).toMatch(/\.name-frame-name \{\s*position: absolute;\s*inset: 37% 11% 12%;/);
    expect(statSync(join(ROOT, 'web/shared/art/deco-frame.webp')).size).toBeGreaterThan(4000);
  });

  it('still opens the music player from the logo', () => {
    expect(page).toMatch(/class="crest letterhead-crest"\s*onClick=\{\(\) => \{\s*if \(logoClicks\.current\(Date\.now\(\)\)\) openPlayer\(\);/);
    expect(read('web/app/styles/music.css')).toMatch(/\.nameplate-crest,\s*\.letterhead-crest \{/);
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

describe('the top of every page', () => {
  const shell = read('web/app/Shell.tsx');
  const css = read('web/app/styles/shell.css');
  const panel = read('web/app/parts/SidePanel.tsx');

  it('has Settings and Reference as two buttons, each opening its own panel', () => {
    expect(shell).toMatch(/\['settings', 'Settings', '[^']+'\],\s*\['reference', 'Reference', '[^']+'\],/);
    expect(shell).toContain('aria-expanded={panel === view} aria-controls="side-panel" onClick={() => setPanel(panel === view ? null : view)}');
    expect(shell).not.toContain('Settings and reference');
    expect(panel).not.toContain('Settings and reference');
    expect(panel).toContain("{view === 'reference' ? 'Reference' : 'Settings'}");
    expect(panel).toMatch(/\{view === 'settings' && \(\s*<>\s*<section class="panel-section">\s*<h4>Appearance<\/h4>/);
  });

  it('keeps business and community organizations in Reference, not in the tabs', () => {
    expect(read('web/app/sections.ts')).not.toContain('organizations');
    expect(panel).toMatch(/\{view === 'reference' && \(\s*<>\s*<section class="panel-section">\s*<h4>Business and community organizations<\/h4>/);
    for (const kind of ['Nonprofits, charities and community organizations', 'Cannabis-friendly businesses', 'Local publications', 'Cannabis organizations', 'Government offices and authorities']) {
      expect(panel).toContain(`'${kind}'`);
    }
    expect(panel).toContain('<h4>St. Louis events</h4>');
    expect(panel).toContain('<h4>St. Louis cannabis companies</h4>');
  });

  it('borders each tab and marks the open one with a bright line', () => {
    expect(css).toMatch(/\.tab \{[^}]*border-left: 1px solid var\(--rule\);/);
    expect(css).toMatch(/\.tab:last-child \{\s*border-right: 1px solid var\(--rule\);/);
    expect(css).toMatch(/\.tab\[aria-current='page'\]::after \{[^}]*top: 0;[^}]*height: 2px;\s*background: var\(--cerulean\);/);
  });

  it('carries one fine line of the three accent colors across the very top', () => {
    expect(css).toMatch(/\.masthead \{[^}]*linear-gradient\(90deg, var\(--cerulean\), var\(--violet\) 50%, var\(--magenta\)\) top \/ 100% 2px no-repeat,/);
  });

  it('gives the facts in the margin a narrower column and a shorter card', () => {
    expect(css).toMatch(/grid-template-columns: minmax\(0, 1fr\) 272px;/);
    const margin = read('web/app/styles/margin.css');
    expect(margin).toMatch(/\.margin-fact \{\s*min-height: 8\.75rem;/);
    expect(margin).toMatch(/\.margin-value \{[^}]*font-size: 2rem;/);
    expect(margin).toMatch(/\.margin-category \{\s*color: var\(--cerulean\);/);
  });
});

describe('the arrows logo', () => {
  const css = read('web/app/styles/art.css');

  it('is the icon in the browser tab, drawn as one white shape on black', () => {
    const icon = read('web/shared/favicon.svg');
    expect(icon).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 690 690"><rect width="690" height="690" rx="76" fill="#000"\/><path transform="translate\([0-9.]+ [0-9.]+\)" fill="#fff" fill-rule="evenodd" d="M[^"]{8000,}"\/><\/svg>$/);
    expect(icon).not.toMatch(/<image|<script|href=|url\(/);
    expect(read('scripts/shared-static-files-plugin.ts')).toContain("{ tag: 'link', attrs: { rel: 'icon', type: 'image/svg+xml', href: `${base}favicon.svg` }, injectTo: 'head' }");
  });

  it('is cut as a mask that takes the text color in dark and light mode', () => {
    expect(css).toMatch(/\.arrows-mark,\s*\.tailpiece-arrows \{[^}]*aspect-ratio: 537 \/ 595;\s*mask: url\('\.\.\/\.\.\/shared\/art\/hp-arrows\.webp'\) center \/ contain no-repeat;/);
    expect(css).toMatch(/\.arrows-mark \{[^}]*background: var\(--text\);/);
    expect(css).toMatch(/\.tailpiece-arrows \{[^}]*background: var\(--text-secondary\);/);
    const size = statSync(join(ROOT, 'web/shared/art/hp-arrows.webp')).size;
    expect(size).toBeGreaterThan(8000);
    expect(size).toBeLessThan(60000);
  });

  it('heads the project and library pages and closes all three workspace pages', () => {
    expect(read('web/app/pages/ProjectPage.tsx')).toMatch(/<\/Link>\s*<span class="arrows-mark" aria-hidden="true" \/>\s*<p class="project-kind">/);
    expect(read('web/app/pages/LibraryPage.tsx')).toMatch(/<\/Link>\s*<span class="arrows-mark" aria-hidden="true" \/>\s*<h1 class="workspace-title">Library<\/h1>/);
    for (const page of ['Workspace', 'LibraryPage', 'ProjectPage']) {
      expect(read(`web/app/pages/${page}.tsx`)).toMatch(/<div class="tailpiece workspace-tailpiece" aria-hidden="true">\s*<span class="tailpiece-arrows" \/>\s*<\/div>\s*<\/main>/);
    }
    expect(css).toMatch(/\.workspace-tailpiece \{\s*grid-column: 1 \/ -1;/);
  });

  it('is not added to the top of the tabs, the sign-in page or the opening screen', () => {
    for (const path of ['web/app/Shell.tsx', 'web/sign-in/index.html', 'web/app/index.html', 'web/app/pages/Home.tsx']) expect(read(path)).not.toMatch(/arrows/);
  });
});
