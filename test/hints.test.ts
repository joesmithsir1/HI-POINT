import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { placeHint } from '../web/app/hint-place';

function sources(folder: string): string[] {
  return readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? sources(join(folder, entry.name)) : entry.name.endsWith('.tsx') ? [join(folder, entry.name)] : [],
  );
}

function buttons(source: string): Array<{ tag: string; text: string }> {
  const found: Array<{ tag: string; text: string }> = [];
  for (const match of source.matchAll(/<button\b/g)) {
    let depth = 0;
    let index = match.index + match[0].length;
    for (; ; index += 1) {
      const char = source[index];
      if (char === '{') depth += 1;
      else if (char === '}') depth -= 1;
      else if (char === '>' && depth === 0) break;
    }
    const end = source.indexOf('</button>', index);
    found.push({ tag: source.slice(match.index, index), text: source.slice(index + 1, end).replace(/<[^>{}]+>/g, '').replace(/\s+/g, ' ').trim() });
  }
  return found;
}

describe('the hover hints', () => {
  it('are on every button that does something', () => {
    const acting = /class=(?:"|\{`)(?:[^"`]* )?(?:button|export-button|pin-button)(?:[ "$`]|$)/;
    const bare: string[] = [];
    let hinted = 0;
    for (const path of sources('web/app')) {
      for (const { tag, text } of buttons(readFileSync(join(ROOT, path), 'utf8'))) {
        if (!acting.test(tag)) continue;
        if (/data-hint=(?:"[^"]{8,}"|\{[^}]+\})/.test(tag)) hinted += 1;
        else bare.push(`${path}: ${text}`);
      }
    }
    expect(bare).toEqual([]);
    expect(hinted).toBeGreaterThan(70);
  });

  it('say what the pin, the workspace and the export buttons do', () => {
    expect(readFileSync(join(ROOT, 'web/app/parts/PinButton.tsx'), 'utf8')).toContain("data-hint={pinned ? 'Opens this pin to add a note or add it to a project' : 'Saves this to your workspace'}");
    expect(readFileSync(join(ROOT, 'web/app/parts/HomeWorkspace.tsx'), 'utf8')).toContain('data-hint="Opens your workspace in its own window"');
    const exportable = readFileSync(join(ROOT, 'web/app/parts/Exportable.tsx'), 'utf8');
    expect(exportable).toContain('data-hint="Copies this table to paste into an email, document or slide"');
    expect(exportable).toContain('data-hint="Saves this table as an Excel file"');
  });

  it('are started once for every page, the workspace window included', () => {
    expect(readFileSync(join(ROOT, 'web/app/main.tsx'), 'utf8')).toMatch(/startSplash\(\);\s*startHints\(\);\s*startTaps\(\);\s*render\(/);
  });

  it('sit above the button, centered on it', () => {
    expect(placeHint({ top: 300, bottom: 340, left: 400, width: 100 }, { width: 160, height: 30 }, 1200)).toEqual({ top: 260, left: 370 });
  });

  it('drop below the button when there is no room above', () => {
    expect(placeHint({ top: 20, bottom: 60, left: 400, width: 100 }, { width: 160, height: 30 }, 1200)).toEqual({ top: 70, left: 370 });
  });

  it('stay inside the window at either edge', () => {
    expect(placeHint({ top: 300, bottom: 340, left: 4, width: 40 }, { width: 200, height: 30 }, 1200).left).toBe(6);
    expect(placeHint({ top: 300, bottom: 340, left: 1150, width: 40 }, { width: 200, height: 30 }, 1200).left).toBe(994);
  });
});
