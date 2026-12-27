import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

describe('the Hi-Pointe name as a header', () => {
  it('is their own wordmark on the Hi-Pointe page, with the name still read out', () => {
    expect(read('web/app/main.tsx')).toMatch(/route\.section\.id === 'hi-pointe' \? \(\s*<>\s*<h1 class="page-wordmark">\s*<Wordmark \/>\s*<\/h1>/);
    expect(read('web/app/parts/Wordmark.tsx')).toContain('<span class="wordmark" role="img" aria-label="Hi-Pointe Cannabis" />');
    expect(read('web/app/styles/art.css')).toMatch(/\.wordmark \{[^}]*mask: url\('\.\.\/\.\.\/shared\/art\/hi-pointe-wordmark\.webp'\) center \/ contain no-repeat;/);
    expect(statSync(join(ROOT, 'web/shared/art/hi-pointe-wordmark.webp')).size).toBeGreaterThan(8000);
  });

  it('is set in capital lettering where it sits inside a longer header', () => {
    expect(read('web/app/parts/SideBySide.tsx')).toContain('<HiPointeName /> Cannabis and {store.name}');
    expect(read('web/app/styles/art.css')).toMatch(/\.hi-pointe-name \{[^}]*font-weight: 800;[^}]*text-transform: uppercase;/);
  });
});

describe('the neon sign in the top bar', () => {
  const shell = read('web/app/Shell.tsx');
  const css = read('web/app/styles/shell.css');

  it('is on every page, Home included, links to Home, and reads as the store name', () => {
    expect(shell).not.toMatch(/current\?\.id !== 'home'/);
    expect(shell).toMatch(/<header class="masthead">\s*<Wall \/>\s*<Link class="neon" href="\/" aria-label="Hi-Pointe Cannabis, Home">\s*<span class="neon-word" aria-hidden="true">\s*HI-POINTE\s*<\/span>/);
    expect(shell).not.toContain('masthead-crest');
  });

  it('flickers on once and stays still for people who ask for less motion', () => {
    expect(css).toMatch(/\.neon-word \{[^}]*animation:\s*neon-on 2600ms 900ms both,\s*neon-flicker 13s 7s infinite;/);
    expect(css).toMatch(/\.neon::before,\s*\.neon::after \{[^}]*border: 2px solid #ff4fb4;[^}]*0 0 4px #ff1493,/);
    expect(css).toMatch(/\.neon-word \{[^}]*0 0 6px #ff4fb4,\s*0 0 14px #ff1493,\s*0 0 30px #b3006a;/);
    expect(css).not.toMatch(/#ff3b28|#ff2e1c|#c8160a|#ff6a58/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.neon::before,\s*\.neon::after,\s*\.neon-word \{\s*animation: none;/);
    expect(read('web/shared/base.css')).toMatch(/@keyframes neon-on \{[\s\S]*?100% \{\s*opacity: 1;/);
  });

  it('flickers a little, once in a while: three short dips in a cycle of 13 seconds or more, each tube on its own clock', () => {
    const css = read('web/app/styles/shell.css');
    expect(css).toMatch(/\.neon::before,\s*\.neon::after \{[^}]*animation:\s*neon-on 2200ms 200ms both,\s*neon-flicker 19s 11s infinite;/);
    expect(css).toMatch(/\.neon::after \{[^}]*animation-delay: 520ms, 17s;\s*animation-duration: 2200ms, 29s;/);
    const frames = /@keyframes neon-flicker \{([\s\S]*?)\n\}/.exec(read('web/shared/base.css'))![1]!;
    const dips = [...frames.matchAll(/opacity: ([\d.]+);/g)].map((match) => Number(match[1])).filter((value) => value < 1);
    expect(dips).toEqual([0.35, 0.62, 0.5]);
    expect(frames).toMatch(/0%,\s*41%,\s*42\.2%,\s*43\.6%,\s*77%,\s*78%,\s*100% \{\s*opacity: 1;/);
    const lit = [41.6, 43, 77.5].every((stop) => frames.includes(`${stop}% {`));
    expect(lit).toBe(true);
  });
});

describe('the sign-in page', () => {
  const html = read('web/sign-in/index.html');
  const css = read('web/sign-in/sign-in.css');
  const script = read('web/sign-in/main.ts');

  it('shows the logo alone first, with the form behind it', () => {
    expect(html).toMatch(/<div class="entry-stage" id="entry-stage">\s*<div class="entry-face">\s*<div class="entry-crest">\s*<img [^>]*alt="Hi-Pointe Cannabis"[^>]*\/>\s*<\/div>\s*<\/div>\s*<form class="entry-form" id="sign-in" novalidate>/);
    expect(html).not.toMatch(/\sstyle=/);
    expect(css).toMatch(/\.entry-stage \.entry-form \{[^}]*transform: rotateY\(-180deg\);/);
  });

  it('is an oval on both sides, with the framed logo above the username and password in place of a heading', () => {
    expect(css).toMatch(/\.entry-crest \{[^}]*border-radius: 50%;\s*overflow: hidden;/);
    expect(css).toMatch(/\.entry-form \{[^}]*border-radius: 50%;/);
    expect(html).toMatch(/novalidate>\s*<h1 class="entry-name" role="img" aria-label="Hi-Pointe Cannabis">(?:\s*<span class="entry-tubes entry-tubes-(?:frame|word|cannabis)"><\/span>){3}\s*<\/h1>\s*<div class="field">\s*<label for="username">Username<\/label>/);
    expect(css).toMatch(/\.entry-tubes::before \{[^}]*hi-pointe-wordmark\.webp/);
    expect(html).not.toMatch(/sign in<|Across|crossword/i);
    expect(css).not.toMatch(/crossword/);
    expect(script).not.toContain("'Sign in'");
  });

  it('is neon: dark until it turns over, then the ring, the logo and the light on the bricks come on together', () => {
    expect(css).toMatch(/\.entry-form::before,\s*\.entry-form::after \{[^}]*border-radius: 50%;[^}]*opacity: 0\.1;/);
    expect(css).toMatch(/\.entry-stage\.is-open \.entry-form::before,\s*\.entry-stage\.is-open \.entry-tubes-frame \{\s*opacity: 1;\s*animation:\s*neon-on 2200ms 500ms both,/);
    expect(css).toMatch(/:root\[data-lit\] \.entry-glow \{\s*opacity: 0\.9;\s*animation: entry-glow-on 2200ms 500ms both;/);
    expect(script).toMatch(/stage\.classList\.add\('is-open'\);\s*document\.documentElement\.setAttribute\('data-lit', ''\);/);
    const wallTiles = /\.entry-wall \{[^}]*brick-dark\.webp'\) (center 0 \/ 552px 264px repeat)/.exec(css)![1]!;
    expect(css).toMatch(new RegExp(`\\.entry-glow \\{[^}]*brick-dark\\.webp'\\) ${wallTiles};`));
    for (const name of ['neon-on', 'neon-flicker']) expect(read('web/shared/base.css')).toContain(`@keyframes ${name} {`);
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
  const splash = read('web/app/styles/splash.css');
  const WORDS: Record<number, string[]> = { 1: ['technically'], 2: ['the', 'highest'], 3: ['pointe'], 4: ['in', 'st', 'louis', '...'], 5: ['its'], 6: ['not'], 7: ['a', 'contest', '...'], 8: ['but', 'we', 'win'] };

  function lettersOf(row: number): Array<{ at: number; edge: number }> {
    const [, length, start] = new RegExp(`splash-row-${row} (\\d+)ms step-end (\\d+)ms both`).exec(splash)!;
    const frames = splash.slice(splash.indexOf(`@keyframes splash-row-${row} {`)).split(/\n\}\n/)[0]!;
    return [...frames.matchAll(/([\d.]+)% \{\s*clip-path: inset\(0 ([\d.]+)% 0/g)].slice(0, -1).map((frame) => ({ at: Number(start) + (Number(length) * Number(frame[1])) / 100, edge: Math.round((100 - Number(frame[2])) / (100 / 15)) }));
  }
  const lines = Object.keys(WORDS).map((row) => lettersOf(Number(row)));

  it('stays up four seconds after the last line is written, with time to finish first', () => {
    const script = read('web/app/splash.ts');
    expect(script).toContain('const HOLD_MS = 4000;');
    expect(script).toContain("splash.querySelector('.splash-row:nth-child(8)')");
    const longest = Number(/LONGEST_MS = (\d+);/.exec(script)![1]);
    const finished = lines[7]!.at(-1)!.at + 4000;
    expect(longest).toBeGreaterThan(finished + 500);
    expect(Number(/animation: splash-expire 1ms (\d+)s forwards;/.exec(splash)![1]) * 1000).toBeGreaterThan(longest);
  });

  it('writes HIPOINT down the middle first, one letter at a time, then every letter of the lines in reading order', () => {
    const [, length, start] = /\.splash-point \{[^}]*animation: splash-point (\d+)ms steps\(7, start\) (\d+)ms both/.exec(splash)!;
    expect(lines[0]![0]!.at).toBeGreaterThan(Number(start) + Number(length));
    expect(splash).toMatch(/@keyframes splash-point \{[\s\S]*?to \{\s*clip-path: inset\(0 46\.6667% 12\.5% 46\.6667%\);/);
    expect(lines.map((line) => line.length)).toEqual(Object.values(WORDS).map((words) => words.join('').length));
    const times = lines.flat().map((letter) => letter.at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('is paced like speech: a breath between words, and one second after each set of dots', () => {
    lines.forEach((line, index) => {
      let letter = 0;
      for (const [position, word] of WORDS[index + 1]!.entries()) {
        const inside = word.length > 1 ? line[letter + 1]!.at - line[letter]!.at : 0;
        if (position > 0 && word !== '...') expect(line[letter]!.at - line[letter - 1]!.at).toBeGreaterThan(inside);
        letter += word.length;
      }
    });
    expect(Math.abs(lines[4]![0]!.at - lines[3]!.at(-1)!.at - 1000)).toBeLessThan(2);
    expect(Math.abs(lines[7]![0]!.at - lines[6]!.at(-1)!.at - 1000)).toBeLessThan(2);
  });

  it('writes the E of HIPOINTE with its own line, and shows the logo without a box around it', () => {
    expect(lines[7]!.map((letter) => letter.edge)).toEqual([3, 4, 5, 7, 8, 10, 11, 12]);
    expect(read('web/app/index.html')).toMatch(/(?:<span class="splash-row"><\/span>\s*){8}<span class="splash-point"><\/span>/);
    expect(splash).not.toContain('splash-letter');
    expect(splash).toMatch(/\.splash-logo \{[^}]*mix-blend-mode: lighten;/);
  });

  it('sizes the logo and the crossword to the screen, with no fixed limit that leaves them small on a wide one', () => {
    expect(splash).toMatch(/\.splash-logo \{\s*width: min\(82vw, 56vh\);/);
    expect(splash).toMatch(/\.splash-crossword \{\s*position: relative;\s*width: min\(100%, 92vh\);/);
  });
});

describe('the hi panel of the Hi-Pointe page', () => {
  it('fills its width: hi beside the sentence, with the facts under it when narrow and beside hi when wide', () => {
    const css = read('web/app/styles/art.css');
    expect(read('web/app/styles/company.css')).toMatch(/\.company \{\s*container: company \/ inline-size;/);
    expect(css).toMatch(/\.company-lead \{\s*display: grid;/);
    expect(css).toMatch(/\.company-lead > \.exportable \{\s*grid-column: 1 \/ -1;/);
    expect(css).toMatch(/@container company \(min-width: 820px\) \{[\s\S]*?\.company-art \{\s*grid-row: 1 \/ span 2;[\s\S]*?\.company-lead > \.exportable \{\s*grid-column: 2;/);
    expect(css).not.toMatch(/min-height: 190px/);
  });
});

describe('the Home name panel', () => {
  const home = read('web/app/styles/home.css');
  const page = read('web/app/pages/Home.tsx');
  const bar = read('web/app/Shell.tsx');
  const barStyles = read('web/app/styles/shell.css');

  it('puts the line on who the store is above the panel, centered, with a line on each side of it', () => {
    expect(page).toMatch(
      /<div class="home-head">\s*<p class="letterhead-creed">\s*<span class="letterhead-creed-line">Independent, St\. Louis made<\/span>\s*<span class="letterhead-creed-place">Hi-Pointe neighborhood, at the southwest corner of Forest Park<\/span>\s*<\/p>\s*<section class="plate plate-marked letterhead"/,
    );
    expect(home).toMatch(/\.letterhead-creed \{[^}]*text-align: center;/);
    expect(home).toMatch(/\.letterhead-creed-line \{\s*display: flex;\s*align-items: center;\s*justify-content: center;[^}]*white-space: nowrap;/);
    expect(home).toMatch(/\.letterhead-creed-line::before,\s*\.letterhead-creed-line::after \{\s*flex: 0 1 96px;\s*min-width: 12px;\s*height: 2px;\s*background: var\(--text\);/);
  });

  it('is the same on the left as on the right: the arrows logo, the larger arch logo, the arrows logo', () => {
    expect(home).toMatch(/\.letterhead \{\s*display: grid;\s*grid-template-columns: minmax\(0, 1fr\) auto minmax\(0, 1fr\);/);
    expect(page).toMatch(
      /<span class="arrows-mark letterhead-arrows" aria-hidden="true" \/>\s*<div\s+class="crest letterhead-crest"[\s\S]*?<\/div>\s*<span class="arrows-mark letterhead-arrows" aria-hidden="true" \/>\s*<Greeting [^>]*\/>\s*<button class=\"button letterhead-promos\"[\s\S]*?<\/button>\s*<\/section>/,
    );
    expect(home).toMatch(/\.home-head \{[^}]*container-type: inline-size;/);
    expect(home).toMatch(/\.letterhead-crest \{\s*width: clamp\(150px, 50cqw, 350px\);/);
    expect(home).toMatch(/\.letterhead \.letterhead-arrows \{\s*justify-self: center;\s*width: clamp\(36px, 13cqw, 124px\);/);
    for (const gone of ['name-frame', 'letterhead-clock', 'letterhead-date', 'letterhead-time']) {
      expect(page, gone).not.toContain(gone);
      expect(home, gone).not.toContain(gone);
    }
  });

  it('sets the name inside the deco frame from their sign, at the right of the top bar, with no words before it', () => {
    expect(bar).toMatch(
      /<div class="masthead-account">\s*\{ai && \([\s\S]*?\)\}\s*<MenuButton class="button masthead-menu" label="Hi-Pointe menu" \/>\s*\{session !== null && \(\s*<p class="name-frame">\s*<span class="visually-hidden">Signed in as <\/span>\s*<span class="name-frame-art" aria-hidden="true" \/>\s*<span class="name-frame-name">\{session\.displayName\}<\/span>\s*<\/p>\s*\)\}\s*<\/div>\s*<\/header>/,
    );
    expect(bar).not.toContain('signed-in');
    expect(barStyles).not.toContain('signed-in');
    expect(barStyles).toMatch(/\.name-frame-art \{[^}]*mask: url\('\.\.\/\.\.\/shared\/art\/deco-frame\.webp'\) center \/ contain no-repeat;/);
    expect(barStyles).toMatch(/\.name-frame-name \{\s*position: absolute;\s*inset: 37% 11% 12%;/);
    expect(statSync(join(ROOT, 'web/shared/art/deco-frame.webp')).size).toBeGreaterThan(4000);
  });

  it('keeps the top bar its height with the frame in it, so the brick wall still lines up', () => {
    expect(barStyles).toMatch(/\.name-frame \{\s*position: relative;\s*flex: none;\s*width: 190px;\s*aspect-ratio: 900 \/ 299;\s*margin: -4px 0;/);
    expect(read('web/app/styles/wall.css')).toMatch(/--bar-height: 81px;/);
  });

  it('shows the date and time in Central time to the right of the neon sign on every page', () => {
    expect(bar).toMatch(/<\/Link>\s*<MastheadClock \/>\s*<div class="masthead-account">/);
    const clock = read('web/app/parts/MastheadClock.tsx');
    expect(clock).toMatch(/<span class="masthead-weekday">\{centralWeekday\(now\)\}, <\/span>\s*\{day\}\s*<span class=\"masthead-year\">, \{year\}<\/span>/);
    expect(clock).toContain("const [day, year] = centralDate(now).split(', ');");
    expect(clock).toMatch(/\{centralTime\(now\)\} <span class="masthead-zone">Central time<\/span>/);
    expect(barStyles).toMatch(/\.masthead-clock \{\s*flex: none;\s*min-width: 0;\s*margin-left: 54px;/);
    expect(barStyles).toMatch(/\.masthead-clock \{\s*display: flex;\s*flex: 1 0 100%;\s*order: 3;/);
  });

  it('still opens the music player from the logo', () => {
    expect(page).toMatch(/const knock = \(\): void => \{\s*if \(logoClicks\.current\(Date\.now\(\)\)\) openPlayer\(\);[\s\S]*class="crest letterhead-crest" onClick=\{knock\}>/);
    expect(read('web/app/styles/music.css')).toMatch(/\.letterhead-crest \{/);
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

  it('is in two places and no more', () => {
    const uses = sheets('web').flatMap((path) => read(path).match(/leaf-field\.webp/g) ?? []);
    expect(uses).toHaveLength(2);
    const size = statSync(join(ROOT, 'web/shared/art/leaf-field.webp')).size;
    expect(size).toBeGreaterThan(40000);
    expect(size).toBeLessThan(200000);
  });

  it('is not on the sign-in page, which has the brick wall alone', () => {
    expect(read('web/sign-in/index.html')).not.toMatch(/leaves/);
    expect(read('web/sign-in/sign-in.css')).not.toMatch(/leaves|leaf-field/);
  });

  it('sits behind the logo and the crossword on the opening screen', () => {
    expect(read('web/app/styles/splash.css')).toMatch(/html\[data-splash='play'\] \.splash::before \{\s*position: absolute;\s*inset: 0;\s*z-index: -1;[^}]*leaf-field\.webp[^}]*opacity: 0\.12;/);
  });

  it('sits behind every page of the site, under all panels, and no longer inside the Home name panel alone', () => {
    expect(read('web/app/styles/art.css')).toMatch(/body::before \{\s*content: '';\s*position: fixed;\s*inset: 0;\s*z-index: -1;[^}]*leaf-field\.webp'\) center \/ cover no-repeat;\s*opacity: 0\.08;\s*pointer-events: none;/);
    for (const path of ['web/app/pages/Home.tsx', 'web/app/styles/art.css', 'web/app/styles/home.css']) expect(read(path)).not.toContain('letterhead-leaves');
  });
});

describe('the top of every page', () => {
  const shell = read('web/app/Shell.tsx');
  const css = read('web/app/styles/shell.css');
  const panel = read('web/app/parts/SidePanel.tsx');

  it('has no Settings or Reference button in the top bar, and a panel that holds Settings only', () => {
    expect(shell).not.toContain('masthead-buttons');
    expect(shell).not.toContain('PANEL_BUTTONS');
    expect(shell).toMatch(/<SidePanel open=\{panel\} onClose=\{\(\) => setPanel\(false\)\}/);
    expect(panel).not.toContain('Settings and reference');
    expect(panel).not.toContain('reference');
    expect(panel).toMatch(/<div class="panel-body">\s*<section class="panel-section">\s*<h4>Appearance<\/h4>/);
  });

  it('keeps business and community organizations in the reference panel on the right, not in the left tabs', () => {
    const sections = read('web/app/sections.ts');
    const main = sections.slice(sections.indexOf('export const MAIN_SECTIONS'), sections.indexOf('export const REFERENCE_GROUPS'));
    expect(main).not.toContain('organizations');
    expect(sections.slice(sections.indexOf('export const REFERENCE_GROUPS'))).toContain("{ id: 'organizations', path: '/organizations', label: 'Organizations', title: 'Business and community organizations' }");
    for (const kind of ['Nonprofits, charities and community organizations', 'Cannabis-friendly businesses', 'Local publications', 'Cannabis organizations', 'Government offices and authorities']) {
      expect(read('web/app/organizations.ts')).toContain(`'${kind}'`);
    }
  });

  it('puts the tabs in a panel down the left side, each a button with its own icon and its name', () => {
    expect(shell).toMatch(
      /<div class="frame">\s*<nav class="tabs" aria-label="Sections" data-fold=\{narrow \? 'narrow' : 'wide'\}>\s*<Wall \/>\s*<div class="tab-list">\s*<button\s+class="tabs-fold"[\s\S]*?onClick=\{\(\) => setNarrow\(!narrow\)\}\s*>\s*<span class="tabs-fold-mark" aria-hidden="true" \/>\s*<\/button>\s*\{MAIN_SECTIONS\.map\(\(section\) => \(\s*<Link key=\{section\.id\} class="tab" href=\{section\.path\} current=\{section\.id === main\?\.id\} hint=\{narrow \? section\.label : undefined\}>\s*<NavIcon id=\{section\.id\} \/>\s*<span class="tab-label">\{section\.label\}<\/span>/,
    );
    expect(shell).toMatch(/<\/nav>\s*<div class=\{`stage\$\{rail === undefined \? ' is-wide' : ''\}`\}>/);
    expect(css).toMatch(/\.frame \{\s*display: flex;/);
    expect(css).toMatch(/\.tab-list \{\s*position: sticky;\s*top: 0;\s*display: flex;\s*flex-direction: column;/);
    expect(css).toMatch(/\.tab \{[^}]*border: 1px solid var\(--rule\);[^}]*0 3px 0 var\(--slab-edge\),/);
    expect(css).toMatch(/\.tab:active \{\s*translate: 0 3px;/);
    expect(css).toMatch(/\.tab\[aria-current='page'\] \{[^}]*background: var\(--well\);\s*box-shadow: var\(--shadow-well\);/);
    expect(css).toMatch(/\.tab\[aria-current='page'\]::before \{[^}]*width: 3px;\s*background: var\(--cerulean\);/);
    expect(css).toMatch(/@media \(min-width: 1280px\) \{\s*\.tabs \{\s*width: 216px;/);
  });

  it('draws an icon for every tab, for Workspace, Settings and Reference, as lines with one accent part', () => {
    const icons = read('web/app/parts/NavIcon.tsx');
    const ids = [...read('web/app/sections.ts').matchAll(/\{ id: '([a-z-]+)', path: '/g)].map((match) => match[1]!);
    expect(ids).toHaveLength(16);
    for (const id of [...ids, 'workspace', 'settings', 'reference']) {
      const drawn = new RegExp(`\\n  '?${id}'?: \\(\\s*<>([\\s\\S]*?)<\\/>\\s*\\),`).exec(icons);
      expect([id, drawn !== null]).toEqual([id, true]);
      expect([id, (drawn![1]!.match(/<(?:path|circle) /g) ?? []).length >= 2]).toEqual([id, true]);
      expect([id, (drawn![1]!.match(/class="nav-icon-accent"/g) ?? []).length >= 1]).toEqual([id, true]);
    }
    expect(icons).not.toMatch(/<image|<text|href=|fill="/);
    expect(icons).toContain('<svg class="nav-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false">');
    expect(css).toMatch(/\.nav-icon \{[^}]*fill: none;\s*stroke: currentColor;\s*stroke-width: 1\.5;/);
    expect(css).toMatch(/\.tab\[aria-current='page'\] \.nav-icon-accent,[^{]*\{\s*stroke: var\(--cerulean\);/);
    expect(read('web/app/parts/PhonePage.tsx')).toMatch(/class="phone-tab" href=\{section\.path\} current=\{section\.id === \(tab === 'hi-pointe' \? 'home' : tab\)\}>\s*<NavIcon id=\{section\.id\} \/>/);
  });

  it('draws the line under the top bar and the border of the left panel in the three accent colors', () => {
    expect(css).toMatch(/\.masthead \{[^}]*linear-gradient\(90deg, var\(--cerulean\), var\(--violet\) 50%, var\(--magenta\)\) bottom \/ 100% 2px no-repeat,/);
    expect(css).toMatch(/\.tabs::after \{[^}]*top: 0;\s*right: 0;\s*bottom: 0;\s*width: 2px;\s*background: linear-gradient\(180deg, var\(--cerulean\), var\(--violet\) 50%, var\(--magenta\)\);/);
    expect(css).not.toMatch(/top \/ 100% 2px no-repeat/);
  });

  it('keeps the frame beside an open Settings or Reference panel', () => {
    expect(css).toMatch(/\.shell\[data-panel='open'\] \.masthead,\s*\.shell\[data-panel='open'\] \.frame \{\s*margin-right: 420px;/);
  });

  it('gives the page its whole width where there is nothing for the margin, and has no facts panel', () => {
    expect(css).toMatch(/grid-template-columns: minmax\(0, 1fr\) 272px;/);
    expect(css).toMatch(/\.stage\.is-wide \{\s*grid-template-columns: minmax\(0, 1fr\);/);
    expect(existsSync(join(ROOT, 'web/app/parts/Margin.tsx'))).toBe(false);
    expect(shell).not.toMatch(/Margin/);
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

  it('heads the project and library pages and closes both', () => {
    expect(read('web/app/pages/ProjectPage.tsx')).toMatch(/<\/Link>\s*<span class="arrows-mark" aria-hidden="true" \/>\s*<p class="project-kind">/);
    expect(read('web/app/pages/LibraryPage.tsx')).toMatch(/<\/Link>\s*<span class="arrows-mark" aria-hidden="true" \/>\s*<h1 class="workspace-title">Library<\/h1>/);
    for (const page of ['LibraryPage', 'ProjectPage']) {
      expect(read(`web/app/pages/${page}.tsx`)).toMatch(/<div class="tailpiece workspace-tailpiece" aria-hidden="true">\s*<span class="tailpiece-arrows" \/>\s*<\/div>\s*<\/main>/);
    }
    expect(css).toMatch(/\.workspace-tailpiece \{\s*grid-column: 1 \/ -1;/);
  });

  it('stands on each side of the arch logo on Home, and is not added to the top bar, the sign-in page or the opening screen', () => {
    expect(read('web/app/pages/Home.tsx').match(/<span class="arrows-mark letterhead-arrows" aria-hidden="true" \/>/g)).toHaveLength(2);
    for (const path of ['web/app/Shell.tsx', 'web/sign-in/index.html', 'web/app/index.html']) expect(read(path)).not.toMatch(/arrows/);
  });
});

describe('the top of the Hi-Pointe page', () => {
  const css = read('web/app/styles/art.css');
  const shell = read('web/app/styles/shell.css');

  it('is one row across the page: the wordmark, the St. Louis skyline, then the crossword', () => {
    expect(read('web/app/main.tsx')).toMatch(
      /banner=\{\s*route\.kind === 'section' && route\.section\.id === 'hi-pointe' \? \(\s*<>\s*<h1 class="page-wordmark">\s*<Wordmark \/>\s*<\/h1>\s*<span class="skyline" aria-hidden="true" \/>\s*<Crossword \/>\s*<\/>\s*\) : undefined\s*\}/,
    );
    expect(read('web/app/Shell.tsx')).toMatch(/<div class=\{`stage\$\{rail === undefined \? ' is-wide' : ''\}`\}>\s*\{main\?\.id !== 'home' && main\?\.id !== 'hi-pointe' && <span class=\"ghost ghost-top\" data-scene=\{topScene\} aria-hidden=\"true\" \/>\}\s*\{banner !== undefined && <header class="stage-banner">\{banner\}<\/header>\}\s*<main class="content" id="content">/);
    expect(css).toMatch(/@media \(min-width: 700px\) \{\s*\.stage-banner:has\(\.crossword\) \{\s*display: grid;\s*grid-template-columns: minmax\(0, 0\.92fr\) minmax\(0, 1\.2fr\) minmax\(0, 1\.12fr\);/);
    expect(shell).toMatch(/\.stage-banner \{\s*order: -2;\s*display: flex;[^}]*grid-column: 1 \/ -1;/);
    expect(read('web/app/pages/SectionPage.tsx')).toContain("{section.id !== 'hi-pointe' && (");
  });

  it('sits close under the top bar and close above the page', () => {
    expect(shell).toMatch(/\.stage:has\(\.stage-banner\) \{\s*row-gap: 14px;\s*padding-top: 18px;/);
  });

  it('shows the skyline as the picture itself', () => {
    expect(css).toMatch(/\.skyline \{[^}]*aspect-ratio: 1500 \/ 519;\s*background: url\('\.\.\/\.\.\/shared\/art\/stl-skyline\.webp'\) center bottom \/ contain no-repeat;/);
    const size = statSync(join(ROOT, 'web/shared/art/stl-skyline.webp')).size;
    expect(size).toBeGreaterThan(60000);
    expect(size).toBeLessThan(260000);
  });

  it('shows one crossword, as white squares with black letters, wide enough to read', () => {
    expect(read('web/app/parts/Crossword.tsx')).toContain('class="crossword"\n        aria-label="Technically the highest Pointe in St. Louis. It\\u2019s not a contest. But we win. Opens the crossword game"');
    expect(css).toMatch(/\.crossword \{[^}]*aspect-ratio: 1356 \/ 726;\s*background: url\('\.\.\/\.\.\/shared\/art\/crossword-contest\.webp'\) center \/ contain no-repeat;/);
    expect(css).toMatch(/\.stage-banner \.crossword \{\s*flex: 0 1 clamp\(360px, 33%, 540px\);/);
    expect(css).not.toMatch(/crossword-ink|crossword-letters|show-me/);
    expect(statSync(join(ROOT, 'web/shared/art/crossword-contest.webp')).size).toBeGreaterThan(20000);
  });

  it('has no second crossword anywhere: not under the strain list and not at the end of a tab', () => {
    for (const name of ['crossword-show-me-ink', 'crossword-show-me-letters', 'crossword-contest-ink', 'crossword-contest-letters']) {
      expect([name, existsSync(join(ROOT, `web/shared/art/${name}.webp`))]).toEqual([name, false]);
    }
    expect(read('web/app/parts/CultivationStrains.tsx')).not.toMatch(/Crossword|strain-panel-art/);
    expect(read('web/app/Shell.tsx')).not.toMatch(/Crossword|tailpiece-wide/);
  });

  it('borders the hi. box with a thin line of the accent colors and keeps the hand under the letters', () => {
    expect(css).toMatch(/\.company-lead \{\s*border-image: linear-gradient\(120deg, var\(--cerulean\), var\(--violet\) 50%, var\(--magenta\)\) 1;/);
    expect(css).toMatch(/\.company-art \{[^}]*aspect-ratio: 552 \/ 760;[^}]*hi-woodcut\.webp/);
  });
});

describe('the end of every tab page', () => {
  it('is the hi. in the text color with the hand pointing up beside it, centered between two rules', () => {
    const css = read('web/app/styles/art.css');
    expect(read('web/app/Shell.tsx')).toMatch(
      /<div class="stage-foot">\s*<Relief name="crest" \/>\s*<div class="tailpiece" aria-hidden="true">\s*<span class="tailpiece-pair">\s*<span class="tailpiece-mark" \/>\s*<span class="tailpiece-hand" \/>\s*<\/span>\s*<\/div>\s*<\/div>\s*<\/div>\s*<nav class="tabs reference"/,
    );
    expect(css).toMatch(/\.tailpiece-mark \{[^}]*background: var\(--text\);\s*mask: url\('\.\.\/\.\.\/shared\/art\/hi-letters\.webp'\) center \/ contain no-repeat;/);
    expect(css).toMatch(/\.tailpiece-hand \{[^}]*aspect-ratio: 264 \/ 520;\s*background: url\('\.\.\/\.\.\/shared\/art\/hand-up\.webp'\) center \/ contain no-repeat;/);
    expect(css).not.toMatch(/\.tailpiece-hand \{[^}]*mask/);
    expect(css).toMatch(/\.tailpiece-pair \{[^}]*align-items: flex-end;/);
    expect(css).toMatch(/\.tailpiece::before,\s*\.tailpiece::after \{[^}]*flex: 1;/);
    expect(statSync(join(ROOT, 'web/shared/art/hand-up.webp')).size).toBeGreaterThan(6000);
  });

  it('is centered under the whole page, the margin column included, not under the main column alone', () => {
    const shell = read('web/app/Shell.tsx');
    expect(shell).toMatch(/\{children\}\s*<\/main>\s*\{rail !== undefined && \(\s*<div class="rail">/);
    expect(shell.indexOf('<div class="stage-foot">')).toBeGreaterThan(shell.indexOf('<div class="rail">'));
    expect(read('web/app/styles/shell.css')).toMatch(/\.stage-foot \{\s*grid-column: 1 \/ -1;\s*order: 3;/);
  });
});

describe('the words on tabs', () => {
  const tokens = read('web/shared/tokens.css');

  it('are in the site blue on the main tabs, the phone bar, the sub-tabs, the switches and the idea categories', () => {
    expect(read('web/app/styles/shell.css')).toMatch(/\.tab-label \{\s*color: var\(--tab-ink\);/);
    expect(read('web/app/styles/shell.css')).toMatch(/\.phone-tab \{[^}]*color: var\(--tab-ink\);/);
    expect(read('web/app/styles/pages.css')).toMatch(/\.view-link \{[^}]*color: var\(--tab-ink\);/);
    expect(read('web/app/styles/panel.css')).toMatch(/\.segment \{[^}]*color: var\(--tab-ink\);/);
    expect(read('web/app/styles/rolodex.css')).toMatch(/\.rolodex-tab \{[^}]*color: var\(--tab-ink\);/);
  });

  it('sit on grey, not white or black, when the tab is selected', () => {
    const selected = /\{[^}]*background: var\(--tab-selected\);[^}]*color: var\(--tab-selected-ink\);/;
    expect(read('web/app/styles/pages.css')).toMatch(new RegExp(`\\.view-link\\[aria-current='page'\\],\\s*\\.view-link\\[aria-pressed='true'\\] ${selected.source}`));
    expect(read('web/app/styles/panel.css')).toMatch(new RegExp(`\\.segment\\[aria-pressed='true'\\] ${selected.source}`));
    expect(read('web/app/styles/rolodex.css')).toMatch(new RegExp(`\\.rolodex-tab\\[aria-pressed='true'\\] ${selected.source}`));
    for (const file of ['pages', 'panel', 'rolodex', 'sheet', 'home']) {
      expect(read(`web/app/styles/${file}.css`)).not.toMatch(/(view-link|segment|rolodex-tab)\[aria-(current|pressed)=[^{]*\{[^}]*var\(--(on-)?solid\)/);
    }
  });

  it('keep a contrast of at least 4.5 to 1 against the selected grey in dark and light', () => {
    const channel = (value: number): number => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
    const light = (hex: string): number =>
      0.2126 * channel(parseInt(hex.slice(1, 3), 16)) + 0.7152 * channel(parseInt(hex.slice(3, 5), 16)) + 0.0722 * channel(parseInt(hex.slice(5, 7), 16));
    const pairs = [...tokens.matchAll(/--tab-selected: (#[0-9a-f]{6});\s*--tab-selected-ink: (#[0-9a-f]{6});/g)];
    expect(pairs).toHaveLength(2);
    for (const [, ground, ink] of pairs) {
      const [high, low] = [light(ground!), light(ink!)].sort((a, b) => b - a);
      expect((high! + 0.05) / (low! + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('the title of a tab page', () => {
  it('is underlined in the three accent colors and given depth', () => {
    const css = read('web/app/styles/pages.css');
    expect(read('web/app/pages/SectionPage.tsx')).toMatch(/<h1 class="page-title">\s*<span>\{sectionTitle\(section\)\}<\/span>\s*<\/h1>/);
    expect(css).toMatch(/\.page-title span::after \{[^}]*height: 3px;[^}]*background: linear-gradient\(90deg, var\(--cerulean\), var\(--violet\) 55%, var\(--magenta\)\);/);
    expect(css).toMatch(/\.page-title span \{[^}]*background: linear-gradient\(180deg, var\(--title-top\) 30%, var\(--title-bottom\)\);[^}]*background-clip: text;[^}]*color: transparent;[^}]*filter: drop-shadow\(0 1px 0 var\(--title-edge\)\) drop-shadow\(0 3px 0 var\(--title-shade\)\)/);
    expect([...read('web/shared/tokens.css').matchAll(/--title-top: (#[0-9a-f]{6});/g)].map((match) => match[1])).toEqual(['#ffffff', '#0a0a0a']);
  });
});

describe('choosing a competitor view', () => {
  const page = read('web/app/pages/SectionPage.tsx');
  const css = read('web/app/styles/pages.css');

  it('shows all of them together first, then each competitor by name and place, and the views under the choice', () => {
    expect(page).toMatch(/<nav class="competitor-stores" aria-label="Competitors, nearest first">\s*<Link class="store-link is-all" href="\/competitors" current=\{!isStorePage\}>/);
    expect(page).toMatch(/<span class="store-link-name">\{name\}<\/span>\s*<span class="store-link-place">\{place\}<\/span>/);
    expect(page).toMatch(/<\/nav>\s*\{!isStorePage && <Tabs label="Hi-Pointe and all of them" tabs=\{COMPETITOR_VIEWS\.map/);
  });

  it('makes each a raised button that presses down, with the chosen one pressed and marked in color', () => {
    expect(css).toMatch(/\.store-link \{[^}]*inset 0 1px 0 var\(--bevel-light\),\s*inset 0 -1px 0 var\(--bevel-dark\),\s*0 3px 0 var\(--slab-edge\),/);
    expect(css).toMatch(/\.store-link:active \{\s*translate: 0 3px;/);
    expect(css).toMatch(/\.store-link\[aria-current='page'\] \{[^}]*background: var\(--tab-selected\);[^}]*inset 0 -3px 0 var\(--tab-selected-ink\)/);
    expect(css).toMatch(/\.view-link \{[^}]*0 2px 0 var\(--slab-edge\),/);
  });
});

describe('the Missouri market data page', () => {
  const page = read('web/app/pages/MarketPage.tsx');

  it('opens on an index of its sections and shows one section at a time, or all of them', () => {
    expect(page).toMatch(/const \[picked, setOpen\] = useState<MarketSection \| 'all'>\(\(\) => sectionOfHash\(location\.hash\) \?\? 'sales'\);/);
    expect(page).toMatch(/if \(open !== 'all' && open !== id\) return null;/);
    expect(page).toMatch(/<nav class="market-index" aria-label="Sections of Missouri market data">\s*\{sectionIndex\(market\)\.map\(\(entry, position\) => \(\s*<button key=\{entry\.id\} type="button" class="market-index-entry" aria-pressed=\{open === entry\.id\} onClick=\{\(\) => choose\(entry\.id\)\}>/);
    expect(page).toMatch(/class="market-index-entry market-index-all" aria-pressed=\{open === 'all'\} onClick=\{\(\) => choose\('all'\)\}/);
    expect([...page.matchAll(/<Plate\s+id="([a-z]+)"\s+open=\{open\}/g)].map((match) => match[1])).toEqual(['sales', 'districts', 'categories', 'consumers', 'supply', 'groups', 'economy']);
  });
});

describe('depth', () => {
  const tokens = read('web/shared/tokens.css');
  const base = read('web/shared/base.css');

  it('raises every panel: a lit top edge, a visible thickness under it and a cast shadow, with a woven texture on its face', () => {
    expect(base).toMatch(/\.plate \{[^}]*repeating-linear-gradient\(0deg, var\(--hatch\) 0 1px, transparent 1px 3px\),\s*repeating-linear-gradient\(90deg, var\(--hatch\) 0 1px, transparent 1px 4px\),/);
    expect(base).toMatch(/\.plate \{[^}]*0 0 0 6px var\(--rule\),\s*0 -1px 0 6px var\(--frame-light\),\s*0 5px 0 6px var\(--slab-edge\),\s*0 34px 46px -8px var\(--cast\);/);
  });

  it('raises every button and lets it press down into its place', () => {
    expect(base).toMatch(/\.button \{[^}]*inset 0 1px 0 var\(--bevel-light\),\s*inset 0 -1px 0 var\(--bevel-dark\),\s*0 3px 0 var\(--slab-edge\),\s*0 8px 12px -5px var\(--cast\);/);
    expect(base).toMatch(/\.button:active \{\s*box-shadow: var\(--shadow-well\);\s*transform: translateY\(3px\);/);
    expect(read('web/app/styles/panel.css')).toMatch(/\.segment\[aria-pressed='true'\] \{[^}]*inset 0 -3px 0 var\(--tab-selected-ink\),\s*var\(--shadow-well\);/);
  });

  it('lowers every well, with a shaded top lip and a lit bottom lip, in dark and light', () => {
    const wells = [...tokens.matchAll(/--shadow-well: ([^;]+);/g)].map((match) => match[1]!);
    expect(wells).toHaveLength(2);
    for (const well of wells) expect(well).toMatch(/^inset 0 3px \dpx rgba\(0, 0, 0, [\d.]+\), inset 0 1px 0 rgba\(0, 0, 0, [\d.]+\), 0 1px 0 rgba\(255, 255, 255, [\d.]+\)$/);
    expect([...tokens.matchAll(/--slab-edge: (#[0-9a-f]{6});/g)].map((match) => match[1])).toEqual(['#2c2d32', '#8b8d93']);
    expect([...tokens.matchAll(/--shadow-deep: 0 4px 0 var\(--slab-edge\), /g)]).toHaveLength(2);
  });

  it('draws the display type at its sturdiest cut, so the thin strokes of a 4 or a 7 are fully lit at every size', () => {
    expect(base).toMatch(/body \{[^}]*font-variation-settings: 'opsz' 8;/);
    for (const file of readdirSync(join(ROOT, 'web/app/styles')).map((name) => `web/app/styles/${name}`).concat('web/shared/base.css', 'web/sign-in/sign-in.css')) {
      const css = read(file);
      expect(css.replace("font-variation-settings: 'opsz' 8;", ''), file).not.toMatch(/font-variation-settings|font-optical-sizing|\n\s*font:(?! inherit)/);
    }
  });

  it('sets the top bar above the page and the left panel below it', () => {
    const shell = read('web/app/styles/shell.css');
    expect(shell).toMatch(/\.masthead \{[^}]*box-shadow: 0 12px 22px -10px var\(--cast\);/);
    expect(shell).toMatch(/\.tabs \{[^}]*inset -10px 0 16px -10px var\(--cast\),/);
  });
});

