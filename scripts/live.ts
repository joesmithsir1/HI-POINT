import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import tls from 'node:tls';
import { hashPassword } from '../src/shared/password';
import { buildSite } from './build-site';
import { CPU_LIMIT_MS, earlierVersion, menuAddress, PUBLISHED, readLine, readingsFrom, readSettings, refusal, SITE_NAME, timesByPath, withAccount, withDatabase, type DailyRead, type Deployment } from './live-settings';
import { ROOT, runTool, runToolAttached, toolCommand } from './tools';

const CONFIG = join(ROOT, 'wrangler.jsonc');
const OUTPUT = join(ROOT, '.tmp', 'live-output.ndjson');
const API = process.env.CLOUDFLARE_API_BASE_URL ?? 'https://api.cloudflare.com/client/v4';
const ADDRESS_NAMES = ['hipointe-stl', 'hi-pointe-stl', 'hipointe-saint-louis'];
const CHECK_TRIES = 30;
const CHECK_WAIT_MS = 4000;
const SPEED_ACCOUNT = 'speed-check';
const SPEED_ROUNDS = 3;

const USAGE = `Commands:
  npm run live -- connect    Signs this folder in to the Hi-Pointe Cloudflare account. Creates nothing
  npm run live -- publish    Puts the site on Cloudflare: database, checks, then the live address
  npm run live -- measure    Times each page's data on the live site against the free plan's 10 milliseconds
  npm run live -- menus <address>    Turns on the daily menus from that address. Makes a new key and puts it on the clipboard
  npm run live -- menus off          Turns the daily menus off
  npm run live -- reads      Lists each daily read, when it last worked, and what stopped it if it did not
  npm run live -- back       Returns the live site to the version before the current one`;

tls.setDefaultCACertificates([...new Set([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])]);

const settings = () => readSettings(readFileSync(CONFIG, 'utf8'));
const change = (edit: (config: string) => string): void => writeFileSync(CONFIG, edit(readFileSync(CONFIG, 'utf8')));
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function fail(message: string): never {
  throw new Error(message);
}

function cloudflare(args: string[], input?: string, env: Record<string, string> = {}): string {
  const result = runTool('wrangler', args, env, input);
  if (!result.ok) fail(refusal(result.output));
  return result.stdout;
}

function jsonIn<T>(output: string): T {
  const start = output.search(/^[[{]/m);
  return JSON.parse(output.slice(start)) as T;
}

interface Person {
  loggedIn: boolean;
  email?: string;
  accounts?: Array<{ id: string; name: string }>;
}

function whoami(): Person {
  const result = runTool('wrangler', ['whoami', '--json']);
  try {
    return jsonIn<Person>(result.stdout);
  } catch {
    return fail(result.output.trim());
  }
}

interface ApiAnswer<T> {
  success: boolean;
  result: T;
  errors: Array<{ code: number; message: string }>;
}

async function callApi<T>(path: string, method = 'GET', body?: unknown): Promise<ApiAnswer<T>> {
  const { token } = jsonIn<{ token: string }>(cloudflare(['auth', 'token', '--json']));
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return (await response.json()) as ApiAnswer<T>;
}

async function connect(option: string | undefined): Promise<void> {
  const known = settings().accountId;
  if (known !== null && option === undefined) {
    const found = whoami().accounts?.find((account) => account.id === known);
    if (found !== undefined) {
      console.log(`Already connected to the Cloudflare account ${found.name}.`);
      return;
    }
  }
  if (process.env.CLOUDFLARE_API_TOKEN === undefined) {
    if (runToolAttached('wrangler', ['auth', 'create', SITE_NAME]) !== 0) fail('The Cloudflare sign-in did not finish. Run the command again.');
    cloudflare(['auth', 'activate', SITE_NAME, ROOT]);
  } else console.log('Using the CLOUDFLARE_API_TOKEN set on this computer.');
  const person = whoami();
  const accounts = person.accounts ?? [];
  if (!person.loggedIn || accounts.length === 0) fail('Cloudflare did not list an account for this sign-in.');
  if (accounts.length > 1) fail(`This sign-in reaches ${accounts.length} accounts: ${accounts.map((account) => account.name).join(', ')}. Run the command again and choose only the Hi-Pointe account.`);
  const account = accounts[0]!;
  const scripts = await callApi<Array<{ id: string }>>(`/accounts/${account.id}/workers/scripts`);
  if (!scripts.success) fail(scripts.errors.map((error) => error.message).join(' '));
  const others = scripts.result.map((script) => script.id).filter((id) => id !== SITE_NAME);
  if (others.length > 0 && option !== 'anyway') {
    fail(`The account ${account.name} already runs other sites: ${others.join(', ')}. Hi-Pointe was meant for a new account, so nothing was connected. Sign out of Cloudflare in the browser, sign in to the new account, and run the command again.`);
  }
  change((config) => withAccount(config, account.id));
  console.log(`\nConnected to the Cloudflare account ${account.name}${person.email ? ` (${person.email})` : ''}. Nothing has been put on it yet.`);
}

function ensureDatabase(): void {
  if (settings().databaseId !== null) return;
  const find = (): string | undefined => jsonIn<Array<{ uuid: string; name: string }>>(cloudflare(['d1', 'list', '--json'])).find((database) => database.name === SITE_NAME)?.uuid;
  let id = find();
  if (id === undefined) {
    cloudflare(['d1', 'create', SITE_NAME, '--location', 'enam', '--update-config=false']);
    id = find();
  }
  if (id === undefined) fail('Cloudflare did not list the new database.');
  change((config) => withDatabase(config, id));
}

function migrateLive(): number {
  const result = runTool('wrangler', ['d1', 'migrations', 'apply', 'DB', '--remote']);
  if (!result.ok) fail(`The live database was not fully updated, and the live site was not changed.\n${refusal(result.output)}`);
  const applied = new Set([...result.stdout.matchAll(/│ (\d{4}_\S+\.sql)\s+│ ✅/g)].map((match) => match[1]));
  return applied.size;
}

async function ensureAddress(accountId: string): Promise<string> {
  const current = await callApi<{ subdomain: string } | null>(`/accounts/${accountId}/workers/subdomain`);
  if (current.success && current.result?.subdomain) return current.result.subdomain;
  const refusals: string[] = [];
  for (const name of ADDRESS_NAMES) {
    const made = await callApi<{ subdomain: string } | null>(`/accounts/${accountId}/workers/subdomain`, 'PUT', { subdomain: name });
    if (made.success && made.result?.subdomain) return made.result.subdomain;
    refusals.push(...made.errors.map((error) => `${name}: ${error.message}`));
  }
  return fail(`Cloudflare did not give the account an address.\n${refusals.join('\n')}`);
}

function commitName(): string {
  const git = (args: string[]): string => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' }).stdout?.trim() ?? '';
  return `${PUBLISHED}${git(['rev-parse', '--short', 'HEAD']) || 'no commit'}${git(['status', '--porcelain', '--', 'src', 'web', 'migrations']) === '' ? '' : ' with changes not committed'}`;
}

interface OutputEntry {
  type: string;
  version_id?: string;
  preview_url?: string;
}

function upload(args: string[]): OutputEntry {
  mkdirSync(join(ROOT, '.tmp'), { recursive: true });
  rmSync(OUTPUT, { force: true });
  cloudflare(args, undefined, { WRANGLER_OUTPUT_FILE_PATH: OUTPUT });
  const entries = readFileSync(OUTPUT, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as OutputEntry);
  const entry = entries.find((each) => each.type === 'version-upload');
  if (entry?.version_id === undefined) fail('Cloudflare did not return a version.');
  return entry;
}

const newLock = (): string => randomBytes(32).toString('base64');

function firstDeploy(message: string): void {
  const directory = mkdtempSync(join(tmpdir(), 'hi-pointe-'));
  const file = join(directory, 'secrets.json');
  try {
    writeFileSync(file, JSON.stringify({ AI_KEY_SECRET: newLock() }), { mode: 0o600 });
    cloudflare(['deploy', '--message', message, '--secrets-file', file]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function problemAt(base: string): Promise<string | null> {
  const get = (path: string): Promise<Response> => fetch(`${base}${path}`, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
  try {
    for (let turn = 0; turn < 2; turn += 1) {
      const response = await get('/api/version');
      if (response.status !== 200) return `the version address answered ${response.status}`;
    }
    const page = await get('/sign-in');
    if (page.status !== 200 || !(await page.text()).includes('id="sign-in"')) return `the sign-in page answered ${page.status}`;
    const home = await get('/');
    if (home.status !== 302) return `Home answered ${home.status} without a sign-in`;
    const data = await get('/api/workspace');
    if (data.status !== 401) return `the data answered ${data.status} without a sign-in`;
    return null;
  } catch (error) {
    return error instanceof Error ? `${error.message}${error.cause instanceof Error ? `: ${error.cause.message}` : ''}` : 'no answer';
  }
}

async function check(base: string): Promise<string | null> {
  let problem: string | null = null;
  for (let turn = 0; turn < CHECK_TRIES; turn += 1) {
    problem = await problemAt(base);
    if (problem === null) return null;
    await wait(CHECK_WAIT_MS);
  }
  return problem;
}

const secretNames = (): string[] => jsonIn<Array<{ name: string }>>(cloudflare(['secret', 'list', '--format', 'json'])).map((secret) => secret.name);

function step(name: string, detail: string): void {
  console.log(`${name.padEnd(9)} ${detail}`);
}

async function publish(): Promise<void> {
  const { accountId } = settings();
  if (accountId === null) fail('This folder is not connected to a Cloudflare account yet. Run: npm run live -- connect');
  const reach = whoami();
  if (!reach.accounts?.some((account) => account.id === accountId)) fail('This sign-in does not reach the Hi-Pointe account. Run: npm run live -- connect');
  const built = buildSite();
  if (!built.ok) fail(built.output.trim());
  step('Build', 'done');
  ensureDatabase();
  const applied = migrateLive();
  step('Database', applied === 0 ? 'already up to date' : `${applied} ${applied === 1 ? 'update' : 'updates'} applied`);
  const subdomain = await ensureAddress(accountId);
  const address = `https://${SITE_NAME}.${subdomain}.workers.dev`;
  const scripts = await callApi<Array<{ id: string }>>(`/accounts/${accountId}/workers/scripts`);
  if (!scripts.success) fail(scripts.errors.map((error) => error.message).join(' '));
  const message = commitName();
  if (scripts.result.some((script) => script.id === SITE_NAME)) {
    let uploaded = upload(['versions', 'upload', '--message', message]);
    if (uploaded.preview_url === undefined) {
      cloudflare(['triggers', 'deploy']);
      uploaded = upload(['versions', 'upload', '--message', message]);
    }
    if (uploaded.preview_url === undefined) fail('Cloudflare did not give the new version an address to check. The live site was not changed.');
    const problem = await check(uploaded.preview_url);
    if (problem !== null) fail(`The new version did not pass its check: ${problem}. The live site was not changed.`);
    step('Check', 'the new version passed before going live');
    cloudflare(['versions', 'deploy', `${uploaded.version_id}@100%`, '--message', message, '--yes']);
    cloudflare(['triggers', 'deploy']);
  } else firstDeploy(message);
  if (!secretNames().includes('AI_KEY_SECRET')) {
    cloudflare(['secret', 'put', 'AI_KEY_SECRET'], newLock());
    step('AI key', 'the lock for saved AI keys was made');
  }
  const problem = await check(address);
  if (problem !== null) fail(`The site is on Cloudflare but did not pass its check: ${problem}. A new address can take a few minutes. Run the command again.`);
  step('Live', address);
  console.log('PUBLISHED');
}

async function back(): Promise<void> {
  const version = earlierVersion(jsonIn<Deployment[]>(cloudflare(['deployments', 'list', '--json'])));
  if (version === null) fail('There is no earlier version to return to.');
  cloudflare(['versions', 'deploy', `${version}@100%`, '--message', `${PUBLISHED}returned to ${version.slice(0, 8)}`, '--yes']);
  console.log(`The live site is back on version ${version.slice(0, 8)}.`);
}

const READS = [
  '/', '/api/session', '/api/workspace', '/api/deals', '/api/todays-promotions', '/api/menu-changes', '/api/edible-value', '/api/status', '/api/news', '/api/company', '/api/head-to-head', '/api/menu-fit', '/api/reviews', '/api/customer-reviews', '/api/demographics', '/api/customer-groups', '/api/teams',
  '/api/deadlines', '/api/search?q=hi', '/api/traffic', '/api/market', '/api/st-louis-market', '/api/companies', '/api/regulations', '/api/regulations/rules/1', '/api/regulations/rules/2', '/api/regulations/rules/3', '/api/cultivation-strains', '/api/lists', '/api/house-promotions',
  '/api/events', '/api/city-events', '/api/updates', '/api/best-targets', '/api/organizations', '/api/contacts', '/api/scenarios', '/api/crossword', '/api/crossword/games/1', '/api/ready-projects', '/api/plans', '/api/pictures', '/api/idea-cards', '/api/projects', '/api/desk', '/api/stores',
  '/api/stores/1/menu', '/api/stores/1/price-points', '/api/ai', '/api/ai/chats', '/api/price-history?store=1', '/api/price-history/sales', '/api/state-changes',
];

const EXTRA_PASSES = 4;

const query = (sql: string): string => cloudflare(['d1', 'execute', 'DB', '--remote', '--json', '--command', sql]);

async function measure(): Promise<void> {
  const { accountId, databaseId } = settings();
  if (accountId === null || databaseId === null) fail('The site is not on Cloudflare yet. Run: npm run live -- publish');
  const base = `https://${SITE_NAME}.${await ensureAddress(accountId)}.workers.dev`;
  const password = randomBytes(18).toString('base64url');
  const record = await hashPassword(password);
  const remove = `DELETE FROM sessions WHERE account_id = (SELECT id FROM accounts WHERE username = '${SPEED_ACCOUNT}'); DELETE FROM accounts WHERE username = '${SPEED_ACCOUNT}';`;
  const { command, args, options } = toolCommand('wranglerItself', ['tail', SITE_NAME, '--format', 'json']);
  const tail = spawn(command, args, options);
  let output = '';
  tail.stdout!.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
  let trouble = '';
  tail.stderr!.on('data', (chunk: Buffer) => (trouble += chunk.toString('utf8')));
  let sent = 0;
  try {
    query(`${remove} INSERT INTO accounts (username, display_name, password_hash, password_salt, password_iterations, created_at) VALUES ('${SPEED_ACCOUNT}', 'Speed check', '${record.hash}', '${record.salt}', ${record.iterations}, ${Math.floor(Date.now() / 1000)});`);
    await wait(6000);
    const send = async (path: string, init: RequestInit = {}): Promise<Response> => {
      const response = await fetch(`${base}${path}`, { redirect: 'manual', ...init });
      await response.arrayBuffer();
      sent += 1;
      return response;
    };
    const write = (body: unknown, cookie = ''): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookie }, body: JSON.stringify(body) });
    let cookie = '';
    let current = password;
    for (let round = 0; round < SPEED_ROUNDS; round += 1) {
      const response = await send('/api/session', write({ username: SPEED_ACCOUNT, password: current }));
      if (response.status !== 200) fail(`The sign-in answered ${response.status}.`);
      cookie = response.headers.get('Set-Cookie')!.split(';')[0]!;
      for (const path of READS) await send(path, { headers: { Cookie: cookie } });
      const next = randomBytes(18).toString('base64url');
      await send('/api/password/confirm', write({ currentPassword: current }, cookie));
      if ((await send('/api/password', write({ newPassword: next }, cookie))).status === 204) current = next;
    }
    for (let pass = 0; pass < EXTRA_PASSES; pass += 1) {
      await wait(5000);
      const tries = new Map(timesByPath(readingsFrom(output)).map((row) => [row.path, row.tries]));
      const missed = READS.filter((path) => (tries.get(`GET ${path.split('?')[0]}`) ?? 0) < SPEED_ROUNDS);
      if (missed.length === 0) break;
      for (const path of missed) {
        await send(path, { headers: { Cookie: cookie } });
        await wait(700);
      }
    }
    await wait(5000);
  } finally {
    tail.kill();
    query(remove);
  }
  const readings = readingsFrom(output);
  const timed = readings.filter((reading) => reading.cpuMs !== null);
  console.log(`${readings.length} of ${sent} requests were reported back.`);
  if (timed.length === 0) fail(`Cloudflare did not report processing times.\n${trouble.trim().slice(0, 1500)}`);
  const rows = timesByPath(timed);
  console.log(`\nProcessing time of each address, in milliseconds. The free plan allows ${CPU_LIMIT_MS}. Cloudflare allows a request to go over now and then, and stops an address that keeps going over.`);
  console.log(' Lowest Highest  Times over');
  for (const { path, lowest, highest, over, tries } of rows.slice(0, 20)) {
    console.log(`${String(lowest).padStart(7)} ${String(highest).padStart(7)}  ${`${over} of ${tries}`.padEnd(10)}  ${path}${over === tries && tries > 1 ? '  EVERY TIME' : ''}`);
  }
  const stopped = readings.filter((reading) => reading.outcome !== 'ok');
  console.log(`\nOver the limit every time: ${rows.filter((row) => row.over === row.tries && row.tries > 1).length} of ${rows.length} addresses. Over at least once: ${rows.filter((row) => row.over > 0).length}. Stopped by Cloudflare: ${stopped.length}${stopped.length === 0 ? '' : ` (${[...new Set(stopped.map((reading) => `${reading.path} ${reading.outcome}`))].join(', ')})`}.`);
}

const CLIPBOARD: Record<string, string> = { win32: 'clip', darwin: 'pbcopy' };

function toClipboard(words: string): void {
  const command = process.env.CLIPBOARD_COMMAND ?? CLIPBOARD[process.platform];
  const result = command === undefined ? null : spawnSync(command, [], { input: words, encoding: 'utf8' });
  if (result === null || result.status !== 0) fail('The key could not be put on the clipboard, so nothing was changed.');
}

async function menus(option: string | undefined): Promise<void> {
  if (settings().databaseId === null) fail('The site is not on Cloudflare yet. Run: npm run live -- publish');
  if (option === 'off') {
    cloudflare(['secret', 'put', 'MENU_ADDRESS'], 'off');
    console.log('The daily menus are off. The site keeps the last menus it read.');
    return;
  }
  const address = menuAddress(option ?? '');
  if (address === null) fail('Give the address the menus come from, starting with https:// and with nothing after the name.');
  const key = randomBytes(32).toString('base64url');
  toClipboard(key);
  cloudflare(['secret', 'put', 'MENU_KEY'], key);
  cloudflare(['secret', 'put', 'MENU_ADDRESS'], address);
  console.log('The daily menus are on. The new key is on the clipboard: paste it into the setting on the other site now, and nowhere else.');
}

async function reads(): Promise<void> {
  const [answer] = jsonIn<Array<{ results: DailyRead[] }>>(query('SELECT job, last_ok_at AS okAt, last_tried_at AS triedAt, last_error AS error FROM scheduled_reads ORDER BY job'));
  const rows = answer?.results ?? [];
  console.log(rows.length === 0 ? 'No daily read has run yet.' : rows.map(readLine).join('\n'));
}

const COMMANDS: Record<string, (option?: string) => Promise<void>> = { connect, publish, measure, menus, reads, back };

const [command = '', option] = process.argv.slice(2);
try {
  if (COMMANDS[command] === undefined) console.log(USAGE);
  else await COMMANDS[command](option);
} catch (error) {
  console.error(`\nSTOPPED. ${error instanceof Error ? error.message : 'The command did not finish.'}`);
  process.exitCode = 1;
}
