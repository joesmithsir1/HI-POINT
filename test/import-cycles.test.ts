import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { findCycles, readImportGraph } from './support/import-graph';

mkdirSync(join(ROOT, '.tmp'), { recursive: true });
const scratch = mkdtempSync(join(ROOT, '.tmp', 'cycle-'));

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

function write(name: string, source: string): void {
  writeFileSync(join(scratch, name), source);
}

describe('import cycles', () => {
  it('finds none in the Worker, shared and page code', async () => {
    const graph = await readImportGraph([join(ROOT, 'src'), join(ROOT, 'web')]);
    expect(graph.size).toBeGreaterThan(10);
    const cycles = findCycles(graph).map((cycle) => cycle.map((file) => relative(ROOT, file)).join(' -> '));
    expect(cycles).toEqual([]);
  });

  it('reports a value cycle and ignores a type-only one', async () => {
    write('a.ts', "import { b } from './b';\nexport const a = () => b;\n");
    write('b.ts', "import { c } from './c';\nexport const b = c;\n");
    write('c.ts', "export { a } from './a';\nexport const c = 1;\n");
    write('d.ts', "import type { E } from './e';\nexport const d: E = 1;\n");
    write('e.ts', "import type { d } from './d';\nexport type E = number;\nexport type D = typeof d;\n");
    const cycles = findCycles(await readImportGraph([scratch])).map((cycle) => cycle.map((file) => relative(scratch, file)).join(' -> '));
    expect(cycles).toEqual(['a.ts -> b.ts -> c.ts -> a.ts']);
  });
});
