import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { CUSTOMER_SECTIONS, mainOf, REFERENCE_SECTIONS } from '../web/app/sections';
import { parentPath, phonePath, slugOf, trailOf, withTrail } from '../web/app/trail';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const shell = read('web/app/Shell.tsx');
const css = read('web/app/styles/shell.css');
const phone = read('web/app/parts/PhonePage.tsx');

describe('the left panel', () => {
  it('has one button for everything about customers, marked while any of those pages is open', () => {
    expect(shell).not.toMatch(/market-group|CUSTOMER_SECTIONS/);
    expect(shell).toContain('const main = current === null ? undefined : mainOf(current);');
    for (const section of CUSTOMER_SECTIONS) expect(mainOf(section)?.id).toBe('customers');
    expect(mainOf(REFERENCE_SECTIONS[0]!)).toBeUndefined();
  });

  it('holds Home, Hi-Pointe, Menus, Competitors and Customers, then a Workspace button, with no AI tab, and that opens the workspace in its own window', () => {
    expect(shell).toMatch(
      /\{MAIN_SECTIONS\.map\([\s\S]*?\)\)\}\s*<button class="tab" type="button" data-hint="Opens your workspace in its own window" onClick=\{\(\) => openWorkspaceWindow\(\)\}>\s*<NavIcon id="workspace" \/>\s*<span class="tab-label">Workspace<\/span>/,
    );
  });

  it('has Grab and then Settings as its last buttons, held at the bottom, Settings opening and closing the settings panel', () => {
    expect(shell).toMatch(
      /<button class="tab tab-settings" type="button" data-hint="Appearance, AI mode, your account and your password" aria-expanded=\{panel\} aria-controls="side-panel" onClick=\{\(\) => setPanel\(!panel\)\}>\s*<NavIcon id="settings" \/>\s*<span class="tab-label">Settings<\/span>\s*<\/button>\s*<\/div>\s*<\/nav>\s*<div class=\{`stage/,
    );
    expect(shell).toMatch(/<span class=\"tab-label\">Grab<\/span>\s*<\/button>\s*<button class=\"tab tab-settings\"/);
    expect(css).toMatch(/\.tab-grab \{\s*margin-top: auto;/);
    expect(css).toMatch(/\.tabs:not\(\.reference\) \.tab-list \{\s*min-height: calc\(100dvh - var\(--bar-height\)\);/);
    expect(css).toMatch(/button\.tab \{\s*width: 100%;\s*font-family: inherit;\s*cursor: pointer;/);
  });
});

describe('the reference panel on the right', () => {
  it('comes after the page, lists every reference page under its group, and folds on its own', () => {
    expect(shell).toMatch(
      /<\/div>\s*<nav class="tabs reference" aria-label="Reference" data-fold=\{folded \? 'narrow' : 'wide'\}>\s*<div class="tab-list">\s*<button\s+class="tabs-fold"[\s\S]*?onClick=\{\(\) => setFolded\(!folded\)\}/,
    );
    expect(shell).toMatch(
      /\{REFERENCE_GROUPS\.map\(\(group\) => \(\s*<div class="reference-group" key=\{group\.title\} role="group" aria-label=\{group\.title\}>\s*<p class="reference-group-title">\{group\.title\}<\/p>\s*\{group\.sections\.map\(\(section\) => \(\s*<Link key=\{section\.id\} class="tab" href=\{section\.path\} current=\{section\.id === current\?\.id\} hint=\{folded \? section\.label : undefined\}>/,
    );
    expect(shell).not.toMatch(/<nav class="tabs reference"[^>]*>\s*<Wall/);
  });

  it('remembers on this device whether it is folded, apart from the left panel', () => {
    expect(shell).toContain("const REFERENCE_KEY = 'hp-reference';");
    expect(shell).toContain("localStorage.getItem(REFERENCE_KEY) === 'narrow'");
    expect(shell).toContain("localStorage.setItem(REFERENCE_KEY, next ? 'narrow' : 'wide')");
  });

  it('draws its edge line on its left side and keeps the group names for screen readers when folded', () => {
    expect(css).toMatch(/\.reference::after \{\s*right: auto;\s*left: 0;/);
    expect(css).toMatch(/\.reference-group \+ \.reference-group \{\s*padding-top: 12px;\s*border-top: 1px solid var\(--rule\);/);
    expect(css).toMatch(/\.tabs\[data-fold='narrow'\] \.reference-group-title \{\s*position: absolute;\s*width: 1px;\s*height: 1px;\s*overflow: hidden;\s*clip-path: inset\(50%\);/);
  });
});

describe('the AI button', () => {
  it('shows beside the name only while AI mode is on, on a laptop and on a phone, and so does the AI tool on the desk', () => {
    expect(shell).toMatch(/const ai = aiOn\(useAiSettings\(\)\);/);
    expect(shell).toMatch(/\{ai && \(\s*<Link class="button masthead-ai" href=\{AI_SECTION\.path\}/);
    expect(phone).toMatch(/if \(!aiOn\(settings\)\) return null;/);
    expect(read('web/app/pages/DeskPage.tsx')).toContain("const left = ai ? GATHER : GATHER.filter((tool) => tool.id !== 'ai');");
  });
});

describe('the phone version', () => {
  it('has five tabs in its bar: Home, Menus, Competitors, Customers and Workspace, with Hi-Pointe first on Home', () => {
    expect(phone).toMatch(/<nav class="phone-bar" aria-label="Sections">\s*\{BAR_SECTIONS\.map\([\s\S]*?\)\)\}\s*<Link class="phone-tab" href=\{WORKSPACE_PATH\} current=\{tab === 'workspace'\}>\s*<NavIcon id="workspace" \/>\s*Workspace\s*<\/Link>\s*<\/nav>/);
    expect(phone).toContain("const BAR_SECTIONS = MAIN_SECTIONS.filter((section) => section.id !== 'hi-pointe');");
    expect(read('web/app/pages/PhoneHome.tsx')).toMatch(/<section class="front-today" aria-label="Today">\s*<Link class="today-tile is-line" href="\/hi-pointe">/);
    expect(css).toMatch(/\.phone-bar \{[^}]*grid-template-columns: repeat\(5, minmax\(0, 1fr\)\);/);
  });

  it('puts every reference page on Home and every customer page under Customers, and Settings on the name', () => {
    const home = read('web/app/pages/PhoneHome.tsx');
    expect(home).toMatch(/\{REFERENCE_SECTIONS\.filter\(\(section\) => section\.id !== 'st-louis-events'\)\.map\(\(section\) => \(\s*<Link key=\{section\.id\} class="front-app" href=\{section\.path\}>/);
    expect(home).toContain('href="/st-louis-events"');
    expect(read('web/app/pages/CustomersPage.tsx')).toMatch(/\{CUSTOMER_SECTIONS\.map\([\s\S]*?href=\{section\.path\}/);
    expect(phone).toContain("href={withTrail('/', ['settings'])}");
    expect(home).toMatch(/<Screen id="settings" title="Settings">/);
  });

  it('ends every page with the hi., under the 3D sign alone, and never hides it for want of room', () => {
    expect(phone).toMatch(/<div class="phone-end" aria-hidden="true">\s*<span class="ghost ghost-foot" data-scene=\{footScene\} \/>\s*<Relief name="crest" \/>\s*<div class="tailpiece phone-tail">/);
    expect(phone).not.toContain('name="heart"');
    expect(read('web/app/styles/phone.css')).not.toContain('@container');
  });

  it('keeps the opened screens in the address, and reads nothing else from it', () => {
    expect(trailOf('?go=consumers.by-age')).toEqual(['consumers', 'by-age']);
    expect(trailOf('')).toEqual([]);
    expect(trailOf('?go=../x')).toEqual([]);
    expect(trailOf(`?go=${'a.'.repeat(8)}a`)).toEqual([]);
    expect(withTrail('/hi-pointe', [])).toBe('/hi-pointe');
    expect(withTrail('/hi-pointe', ['company', 'history'])).toBe('/hi-pointe?go=company.history');
  });

  it('goes back one screen, then to the page above, then Home', () => {
    expect(parentPath('/hi-pointe', ['company', 'history'])).toBe('/hi-pointe?go=company');
    expect(parentPath('/hi-pointe', ['company'])).toBe('/hi-pointe');
    expect(parentPath('/competitors/reviews', [])).toBe('/competitors');
    expect(parentPath('/missouri-regulations/deadlines/topic', [])).toBe('/missouri-regulations/deadlines');
    expect(parentPath('/workspace/projects/7', [])).toBe('/workspace');
    expect(parentPath('/st-louis-events', [])).toBe('/');
    expect(parentPath('/menus/price-history', [])).toBe('/menus');
    for (const section of CUSTOMER_SECTIONS) expect(parentPath(section.path, [])).toBe('/customers');
    expect(parentPath('/customers', [])).toBe('/');
  });

  it('opens a saved link to a section on that screen', () => {
    expect(phonePath('/hi-pointe#deals')).toBe('/hi-pointe?go=deals');
    expect(phonePath('/missouri-market-data#market-districts')).toBe('/missouri-market-data?go=districts');
    expect(phonePath('/ai-chat#chat-4')).toBe('/ai-chat#chat-4');
    expect(phonePath('/competitors')).toBe('/competitors');
  });

  it('names screens after stores and weights without marks', () => {
    expect(slugOf('CODES (Hampton Avenue)')).toBe('codes-hampton-avenue');
    expect(slugOf('Whole flower, 3.5 g')).toBe('whole-flower-3-5-g');
  });
});
