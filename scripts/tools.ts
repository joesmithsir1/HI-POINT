import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

export const ROOT = join(import.meta.dirname, '..');

const TOOLS = {
  tsc: 'node_modules/typescript/bin/tsc',
  vite: 'node_modules/vite/bin/vite.js',
  vitest: 'node_modules/vitest/vitest.mjs',
  wrangler: 'node_modules/wrangler/bin/wrangler.js',
} as const;

export interface ToolResult {
  ok: boolean;
  stdout: string;
  output: string;
}

const QUIET = { CI: 'true', NO_COLOR: '1', FORCE_COLOR: '0', WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' };

export function runTool(tool: keyof typeof TOOLS, args: string[], env: Record<string, string> = {}): ToolResult {
  const result = spawnSync(process.execPath, [TOOLS[tool], ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, ...QUIET, ...env },
  });
  return { ok: result.status === 0, stdout: result.stdout ?? '', output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

export function runToolAttached(tool: keyof typeof TOOLS, args: string[]): number {
  const result = spawnSync(process.execPath, [TOOLS[tool], ...args], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' },
  });
  return result.status ?? 1;
}
