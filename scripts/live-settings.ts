export const SITE_NAME = 'hi-pointe';
export const LOCAL_DATABASE = '00000000-0000-0000-0000-000000000000';

export interface LiveSettings {
  accountId: string | null;
  databaseId: string | null;
}

export function readSettings(config: string): LiveSettings {
  const database = /"database_id": "([^"]+)"/.exec(config)?.[1] ?? null;
  return { accountId: /"account_id": "([^"]+)"/.exec(config)?.[1] ?? null, databaseId: database === LOCAL_DATABASE ? null : database };
}

export function withAccount(config: string, accountId: string): string {
  if (/"account_id": "[^"]*"/.test(config)) return config.replace(/"account_id": "[^"]*"/, `"account_id": "${accountId}"`);
  return config.replace(/^(\s*)"main":/m, `$1"account_id": "${accountId}",\n$1"main":`);
}

export function withDatabase(config: string, databaseId: string): string {
  return config.replace(/"database_id": "[^"]*"/, `"database_id": "${databaseId}"`);
}

export interface Deployment {
  created_on: string;
  annotations?: Record<string, string>;
  versions: Array<{ version_id: string; percentage: number }>;
}

export const PUBLISHED = 'Site ';

export function earlierVersion(deployments: Deployment[]): string | null {
  const newestFirst = [...deployments].sort((a, b) => b.created_on.localeCompare(a.created_on));
  const current = newestFirst[0]?.versions[0]?.version_id;
  const earlier = newestFirst.find((entry) => entry.annotations?.['workers/message']?.startsWith(PUBLISHED) && entry.versions[0]?.version_id !== current);
  return earlier?.versions[0]?.version_id ?? null;
}

export interface Reading {
  path: string;
  outcome: string;
  cpuMs: number | null;
}

export function readingsFrom(output: string): Reading[] {
  const readings: Reading[] = [];
  for (const block of output.split(/(?<=^\})\r?\n/m)) {
    const start = block.search(/^\{/m);
    if (start === -1) continue;
    try {
      const event = JSON.parse(block.slice(start)) as { outcome?: string; cpuTime?: number; event?: { request?: { url?: string; method?: string } } };
      const url = event.event?.request?.url;
      if (url === undefined) continue;
      readings.push({ path: `${event.event!.request!.method ?? 'GET'} ${new URL(url).pathname}`, outcome: event.outcome ?? '', cpuMs: event.cpuTime ?? null });
    } catch {
      continue;
    }
  }
  return readings;
}

export const CPU_LIMIT_MS = 10;

export interface PathTimes {
  path: string;
  tries: number;
  lowest: number;
  highest: number;
  over: number;
}

export function timesByPath(readings: Reading[]): PathTimes[] {
  const paths = new Map<string, number[]>();
  for (const { path, cpuMs } of readings) if (cpuMs !== null) paths.set(path, [...(paths.get(path) ?? []), cpuMs]);
  return [...paths]
    .map(([path, times]) => ({ path, tries: times.length, lowest: Math.min(...times), highest: Math.max(...times), over: times.filter((ms) => ms > CPU_LIMIT_MS).length }))
    .sort((a, b) => b.lowest - a.lowest || b.highest - a.highest);
}

const UNVERIFIED = '[code: 10034]';

export function refusal(output: string): string {
  if (output.includes(UNVERIFIED)) {
    return 'Cloudflare says the email address of this account is not verified, and it will not turn on a site until it is. Sign in at dash.cloudflare.com, open My Profile, choose Send verification email, and open the link in the email. Then run this command again.';
  }
  const lines = output.replace(/\u001b\[[0-9;]*m/g, '').split(/\r?\n/);
  const start = lines.findIndex((line) => line.includes('[ERROR]'));
  if (start === -1) return output.trim();
  const end = lines.findIndex((line, index) => index > start && /If you think this is a bug|Logs were written/.test(line));
  return lines.slice(start, end === -1 ? undefined : end).join('\n').replace(/^.*\[ERROR\]\s*/, '').trim();
}

export function menuAddress(typed: string): string | null {
  try {
    const url = new URL(typed);
    return url.protocol === 'https:' && url.pathname === '/' && url.search === '' && url.hash === '' && url.username === '' ? url.origin : null;
  } catch {
    return null;
  }
}

export interface DailyRead {
  job: string;
  okAt: number | null;
  triedAt: number | null;
  error: string;
}

const READ_TIME = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export function readLine(read: DailyRead): string {
  const at = (seconds: number | null): string => (seconds === null ? 'never' : READ_TIME.format(new Date(seconds * 1000)));
  return `${read.job.padEnd(28)} last worked: ${at(read.okAt)}${read.error === '' ? '' : `\n${' '.repeat(28)} last try ${at(read.triedAt)} stopped: ${read.error}`}`;
}
