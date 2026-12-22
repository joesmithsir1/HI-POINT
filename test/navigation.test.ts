import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const shell = read('web/app/Shell.tsx');
const css = read('web/app/styles/shell.css');

describe('the left panel', () => {
  it('holds Home, Hi-Pointe and Competitors, then AI chat only while AI mode is on, then a Workspace button that opens the workspace in its own window', () => {
    expect(shell).toContain('const chatOn = aiOn(useAiSettings());');
    expect(shell).toMatch(
      /\{MAIN_SECTIONS\.map\([\s\S]*?\)\)\}\s*\{chatOn && \(\s*<Link class="tab" href=\{AI_SECTION\.path\} current=\{current\?\.id === AI_SECTION\.id\} hint=\{narrow \? AI_SECTION\.label : undefined\}>\s*<NavIcon id=\{AI_SECTION\.id\} \/>\s*<span class="tab-label">\{AI_SECTION\.label\}<\/span>\s*<\/Link>\s*\)\}\s*<button class="tab" type="button" data-hint="Opens your workspace in its own window" onClick=\{\(\) => openWorkspaceWindow\(\)\}>\s*<NavIcon id="workspace" \/>\s*<span class="tab-label">Workspace<\/span>/,
    );
  });

  it('has Settings as its last button, held at the bottom, opening and closing the settings panel', () => {
    expect(shell).toMatch(
      /<button class="tab tab-settings" type="button" data-hint="Appearance, AI mode, your account and your password" aria-expanded=\{panel\} aria-controls="side-panel" onClick=\{\(\) => setPanel\(!panel\)\}>\s*<NavIcon id="settings" \/>\s*<span class="tab-label">Settings<\/span>\s*<\/button>\s*<\/div>\s*<\/nav>\s*<div class="stage">/,
    );
    expect(css).toMatch(/\.tab-settings \{\s*margin-top: auto;/);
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
    expect(css).toMatch(/\.reference\[data-fold='narrow'\] \.reference-group-title \{\s*position: absolute;\s*width: 1px;\s*height: 1px;\s*overflow: hidden;\s*clip-path: inset\(50%\);/);
  });
});

describe('the bar at the bottom of a phone', () => {
  it('has Home, Hi-Pointe, Competitors, AI chat while AI mode is on, Workspace and Reference', () => {
    expect(shell).toMatch(
      /<nav class="phone-bar" aria-label="Sections" data-tabs=\{chatOn \? 6 : 5\}>\s*\{MAIN_SECTIONS\.map\([\s\S]*?\)\)\}\s*\{chatOn && \(\s*<Link class="phone-tab" href=\{AI_SECTION\.path\} current=\{current\?\.id === AI_SECTION\.id\}>\s*<NavIcon id=\{AI_SECTION\.id\} \/>\s*\{AI_SECTION\.label\}\s*<\/Link>\s*\)\}\s*<button class="phone-tab" type="button" onClick=\{\(\) => openWorkspaceWindow\(\)\}>\s*<NavIcon id="workspace" \/>\s*Workspace\s*<\/button>\s*<button class=\{`phone-tab\$\{inReference \? ' is-current' : ''\}`\} type="button" onClick=\{\(\) => more\.current\?\.showModal\(\)\}>\s*<NavIcon id="reference" \/>\s*Reference/,
    );
  });

  it('fits its five buttons, or six with AI chat, in one row', () => {
    expect(css).toMatch(/\.phone-bar \{[^}]*grid-template-columns: repeat\(5, minmax\(0, 1fr\)\);/);
    expect(css).toMatch(/\.phone-bar\[data-tabs='6'\] \{\s*grid-template-columns: repeat\(6, minmax\(0, 1fr\)\);/);
  });

  it('opens a list of the reference pages by group, with Settings at the end', () => {
    expect(shell).toMatch(/<h2 id="more-title">Reference<\/h2>\s*\{REFERENCE_GROUPS\.map\(\(group\) => \(\s*<div class="more-group" key=\{group\.title\}>\s*<h3>\{group\.title\}<\/h3>/);
    expect(shell).toMatch(/more\.current\?\.close\(\);\s*setPanel\(true\);\s*\}\}\s*>\s*Settings\s*<\/button>/);
  });
});
