import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';

const boot = readFileSync(join(ROOT, 'web/shared/theme-boot.js'), 'utf8');

function attributesAfterBoot(session: { getItem(key: string): string | null } | 'blocked'): Record<string, string> {
  const attributes: Record<string, string> = {};
  runInNewContext(boot, {
    document: { documentElement: { setAttribute: (name: string, value: string) => (attributes[name] = value) } },
    localStorage: { getItem: () => null },
    get sessionStorage() {
      if (session === 'blocked') throw new Error('blocked');
      return session;
    },
    matchMedia: () => ({ matches: false }),
  });
  return attributes;
}

describe('the opening screen', () => {
  it('plays once after each sign-in: when the sign-in page asked for it, and not again once it has played', () => {
    const asked: string[] = [];
    expect(attributesAfterBoot({ getItem: (key) => (asked.push(key), 'play') })).toEqual({ 'data-theme': 'dark', 'data-splash': 'play' });
    expect(asked).toEqual(['hp-splash']);
    expect(attributesAfterBoot({ getItem: () => '1' })).toEqual({ 'data-theme': 'dark' });
    expect(attributesAfterBoot({ getItem: () => null })).toEqual({ 'data-theme': 'dark' });
    expect(readFileSync(join(ROOT, 'web/sign-in/main.ts'), 'utf8')).toMatch(
      /if \(response\.ok\) \{\s*try \{\s*sessionStorage\.setItem\('hp-splash', 'play'\);\s*\} catch \{\}\s*location\.replace\('\/'\);/,
    );
    expect(readFileSync(join(ROOT, 'web/app/splash.ts'), 'utf8')).toMatch(/sessionStorage\.setItem\(SEEN, '1'\);/);
  });

  it('does not play when the browser will not let the site remember that it played', () => {
    expect(attributesAfterBoot('blocked')).toEqual({ 'data-theme': 'dark' });
  });

  it('is in the page before the site itself, hidden unless it is set to play, with a typed row for each line', () => {
    const page = readFileSync(join(ROOT, 'dist/index.html'), 'utf8');
    expect(page.indexOf('id="splash"')).toBeGreaterThan(0);
    expect(page.indexOf('id="splash"')).toBeLessThan(page.indexOf('id="app"'));
    expect(page.match(/class="splash-row"/g)!.length).toBe(8);
    expect(page.indexOf('theme-boot.js')).toBeLessThan(page.indexOf('rel="stylesheet"'));
    const styles = readFileSync(join(ROOT, 'web/app/styles/splash.css'), 'utf8');
    expect(styles.startsWith('.splash {\n  display: none;\n}')).toBe(true);
    expect([...styles.matchAll(/^\.splash-row:nth-child\((\d)\) \{/gm)].map((match) => match[1])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(readFileSync(join(ROOT, 'web/app/splash.ts'), 'utf8')).toContain("const SEEN = 'hp-splash';");
  });
});
