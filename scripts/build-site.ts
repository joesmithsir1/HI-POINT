import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, rmdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { ROOT, runTool, type ToolResult } from './tools';

const DIST = join(ROOT, 'dist');
const STAGING = join(ROOT, '.tmp', 'build');

function filesIn(directory: string, base = directory): string[] {
  if (!existsSync(directory)) return [];
  const files: string[] = [];
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) files.push(...filesIn(path, base));
    else files.push(relative(base, path));
  }
  return files;
}

function removeEmptyDirectories(directory: string): void {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (!statSync(path).isDirectory()) continue;
    removeEmptyDirectories(path);
    if (readdirSync(path).length === 0) rmdirSync(path);
  }
}

function publish(): void {
  const built = filesIn(STAGING);
  for (const file of built) {
    const from = join(STAGING, file);
    const to = join(DIST, file);
    if (existsSync(to) && readFileSync(from).equals(readFileSync(to))) continue;
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
  }
  const keep = new Set(built);
  for (const file of filesIn(DIST)) {
    if (!keep.has(file)) rmSync(join(DIST, file));
  }
  if (existsSync(DIST)) removeEmptyDirectories(DIST);
}

export function buildSite(): ToolResult {
  rmSync(STAGING, { recursive: true, force: true });
  const builds: Array<[string, string]> = [
    ['vite.app.config.ts', STAGING],
    ['vite.sign-in.config.ts', join(STAGING, 'sign-in')],
  ];
  let output = '';
  for (const [config, outDir] of builds) {
    const result = runTool('vite', ['build', '--config', config, '--outDir', outDir], { NODE_ENV: 'production' });
    output += result.output;
    if (!result.ok) return result;
  }
  publish();
  return { ok: true, stdout: output, output };
}
