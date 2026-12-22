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
