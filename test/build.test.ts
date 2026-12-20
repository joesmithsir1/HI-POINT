import { statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSite } from '../scripts/build-site';
import { ROOT } from '../scripts/tools';

const WATCHED = ['dist', 'dist/sign-in', 'dist/sign-in/index.html', 'dist/index.html', 'dist/assets'];

function identities(): Array<[string, number, number]> {
  return WATCHED.map((path) => {
    const stats = statSync(join(ROOT, path));
    return [path, stats.ino, stats.mtimeMs];
  });
}

describe('rebuilding the site', () => {
  it('leaves unchanged files and folders in place, so a running local site keeps serving them', () => {
    const before = identities();
    expect(buildSite().ok).toBe(true);
    const after = identities();
    expect(after.map(([path, inode]) => [path, inode])).toEqual(before.map(([path, inode]) => [path, inode]));
    expect(after.filter(([path]) => path.endsWith('.html'))).toEqual(before.filter(([path]) => path.endsWith('.html')));
  });
});
