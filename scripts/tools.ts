import { spawnSync, type SpawnOptions } from 'node:child_process';
import { join } from 'node:path';

export const ROOT = join(import.meta.dirname, '..');

const TOOLS = {
  tsc: 'node_modules/typescript/bin/tsc',
  vite: 'node_modules/vite/bin/vite.js',
  vitest: 'node_modules/vitest/vitest.mjs',
  wrangler: 'node_modules/wrangler/bin/wrangler.js',
  wranglerItself: 'node_modules/wrangler/wrangler-dist/cli.js',
} as const;

export interface ToolResult {
  ok: boolean;
  stdout: string;
  output: string;
}

const NETWORK = { NODE_USE_SYSTEM_CA: '1' };
const QUIET = { CI: 'true', NO_COLOR: '1', FORCE_COLOR: '0', WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' };

export function runTool(tool: keyof typeof TOOLS, args: string[], env: Record<string, string> = {}, input?: string): ToolResult {
  const result = spawnSync(process.execPath, [TOOLS[tool], ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    input,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, ...NETWORK, ...QUIET, ...env },
  });
  return { ok: result.status === 0, stdout: result.stdout ?? '', output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

export function runToolAttached(tool: keyof typeof TOOLS, args: string[]): number {
  const result = spawnSync(process.execPath, [TOOLS[tool], ...args], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, ...NETWORK, WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' },
  });
  return result.status ?? 1;
}

export function toolCommand(tool: keyof typeof TOOLS, args: string[]): { command: string; args: string[]; options: SpawnOptions } {
  return { command: process.execPath, args: [TOOLS[tool], ...args], options: { cwd: ROOT, env: { ...process.env, ...NETWORK, ...QUIET } } };
}
