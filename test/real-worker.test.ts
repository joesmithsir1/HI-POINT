import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unstable_startWorker } from 'wrangler';
import { ROOT, runTool } from '../scripts/tools';

type Worker = Awaited<ReturnType<typeof unstable_startWorker>>;

const DIST = join(ROOT, 'dist');
let state: string;
let worker: Worker;
let password: string;

function builtFiles(directory = DIST): string[] {
  const files: string[] = [];
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) files.push(...builtFiles(path));
    else files.push(`/${relative(DIST, path).split('\\').join('/')}`);
  }
  return files;
}

async function get(path: string, cookie?: string): Promise<Response> {
  return worker.fetch(`http://site.test${path}`, { redirect: 'manual', headers: cookie ? { Cookie: cookie } : {} }) as unknown as Promise<Response>;
}

beforeAll(async () => {
  if (!existsSync(join(DIST, 'index.html')) || !existsSync(join(DIST, 'sign-in', 'index.html'))) {
    throw new Error('The built site is missing. Run: npm run build');
  }
  mkdirSync(join(ROOT, '.tmp'), { recursive: true });
  state = mkdtempSync(join(ROOT, '.tmp', 'worker-'));
  const migrations = join(ROOT, 'migrations');
  const schema = join(state, 'all-migrations.sql');
  writeFileSync(schema, readdirSync(migrations).sort().map((file) => readFileSync(join(migrations, file), 'utf8')).join('\n'));
  const migrated = runTool('wrangler', ['d1', 'execute', 'DB', '--local', '--persist-to', state, '--file', schema]);
  if (!migrated.ok) throw new Error(migrated.output);
  const account = spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/account.ts', 'add', 'gm', 'General Manager', '--persist-to', state], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  const match = /^Password: (\S+)$/m.exec(account.stdout);
  if (match === null) throw new Error(`${account.stdout}${account.stderr}`);
  password = match[1]!;
  worker = await unstable_startWorker({
    config: join(ROOT, 'wrangler.jsonc'),
    dev: { persist: state, watch: false, inspector: false, logLevel: 'error', server: { port: 0 } },
  });
  await worker.ready;
}, 300000);

afterAll(async () => {
  await worker?.dispose();
  if (state) rmSync(state, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe('the Worker as Wrangler runs it, with the built files', () => {
  it('answers the version address twice', async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await get('/api/version');
      expect(response.status).toBe(200);
      expect(typeof ((await response.json()) as { version: string }).version).toBe('string');
    }
  });

  it('gives a signed-out visitor the sign-in files and nothing else', async () => {
    const files = builtFiles();
    const open = files.filter((file) => file.startsWith('/sign-in/'));
    const closed = files.filter((file) => !file.startsWith('/sign-in/'));
    expect(open.length).toBeGreaterThan(3);
    expect(closed.length).toBeGreaterThan(3);
    for (const file of closed) {
      const response = await get(file);
      expect([file, response.status, response.headers.get('Location')]).toEqual([file, 302, '/sign-in']);
      expect((await response.arrayBuffer()).byteLength).toBe(0);
    }
    for (const file of open) {
      const response = await get(file);
      expect([file, response.status]).toEqual([file, 200]);
      expect(Buffer.from(await response.arrayBuffer()).equals(readFileSync(join(DIST, file)))).toBe(true);
    }
    const page = await get('/sign-in');
    expect(page.status).toBe(200);
    expect(await page.text()).toBe(readFileSync(join(DIST, 'sign-in', 'index.html'), 'utf8'));
  });

  it('signs in with the password the account command printed, then serves every built file', async () => {
    const refused = (await worker.fetch('http://site.test/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'gm', password: `${password}x` }),
    })) as unknown as Response;
    expect(refused.status).toBe(401);

    const signedIn = (await worker.fetch('http://site.test/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'gm', password }),
    })) as unknown as Response;
    expect(signedIn.status).toBe(200);
    const cookie = signedIn.headers.get('Set-Cookie')!.split(';')[0]!;

    for (const file of builtFiles()) {
      const response = await get(file, cookie);
      expect([file, response.status]).toEqual([file, 200]);
      expect(Buffer.from(await response.arrayBuffer()).equals(readFileSync(join(DIST, file)))).toBe(true);
    }
    const songs = builtFiles().filter((file) => file.endsWith('.mp3'));
    expect(songs).toHaveLength(1);
    const song = await get(songs[0]!, cookie);
    expect(song.headers.get('Content-Type')).toBe('audio/mpeg');
    expect(song.headers.get('Content-Security-Policy')).toContain("media-src 'self'");
    await song.arrayBuffer();
    const part = (await worker.fetch(`http://site.test${songs[0]!}`, { headers: { Cookie: cookie, Range: 'bytes=0-99' } })) as unknown as Response;
    expect([part.status, part.headers.get('Content-Range'), (await part.arrayBuffer()).byteLength]).toEqual([206, `bytes 0-99/${statSync(join(DIST, songs[0]!)).size}`, 100]);

    const home = await get('/competitors/overview', cookie);
    expect(await home.text()).toBe(readFileSync(join(DIST, 'index.html'), 'utf8'));
    expect(home.headers.get('X-Robots-Tag')).toBe('noindex, nofollow, noarchive');
  });
});
