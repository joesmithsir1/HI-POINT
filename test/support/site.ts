import { RULE_PARTS, type RuleText } from '../../src/shared/api';
import { hashPassword, PASSWORD_HASH_ITERATIONS } from '../../src/shared/password';
import { handleRequest } from '../../src/worker/app';
import type { Env } from '../../src/worker/env';
import { SESSION_COOKIE } from '../../src/worker/sessions';
import { countQueries, QUERIES_PER_REQUEST } from './counted-database';

export const ORIGIN = 'https://site.test';

export interface TestSite {
  env: Env;
  now: number;
  servedFiles: string[];
  request: (path: string, init?: RequestInit) => Promise<Response>;
  signIn: (username: string, password: string, address?: string) => Promise<Response>;
  signedIn: (token: string, path: string, init?: RequestInit) => Promise<Response>;
}

export function createSite(db: D1Database): TestSite {
  const servedFiles: string[] = [];
  const assets = {
    fetch: async (input: Request) => {
      const path = new URL(input.url).pathname;
      servedFiles.push(path);
      return new Response(`file ${path}`, { headers: { 'Content-Type': 'text/plain' } });
    },
  } as unknown as Fetcher;
  const site: TestSite = {
    env: { DB: db, ASSETS: assets },
    now: 1_800_000_000,
    servedFiles,
    request: async (path, init) => {
      const counted = countQueries(site.env.DB);
      const response = await handleRequest(new Request(`${ORIGIN}${path}`, init), { ...site.env, DB: counted.db }, () => site.now);
      if (counted.queries() > QUERIES_PER_REQUEST) throw new Error(`${init?.method ?? 'GET'} ${path} used ${counted.queries()} database queries. The limit is ${QUERIES_PER_REQUEST}.`);
      return response;
    },
    signIn: (username, password, address = '203.0.113.5') =>
      site.request('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': address },
        body: JSON.stringify({ username, password }),
      }),
    signedIn: (token, path, init = {}) =>
      site.request(path, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), Cookie: `${SESSION_COOKIE}=${token}` } }),
  };
  return site;
}

export async function addAccount(db: D1Database, username: string, password: string, iterations = PASSWORD_HASH_ITERATIONS): Promise<void> {
  const record = await hashPassword(password, iterations);
  await db
    .prepare('INSERT INTO accounts (username, display_name, password_hash, password_salt, password_iterations, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(username, `Name of ${username}`, record.hash, record.salt, record.iterations, 1_800_000_000)
    .run();
}

export function write(method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

export function sessionToken(response: Response): string {
  const cookie = response.headers.get('Set-Cookie') ?? '';
  const match = new RegExp(`${SESSION_COOKIE}=([^;]+)`).exec(cookie);
  if (match === null) throw new Error('The response set no session cookie');
  return match[1]!;
}

export async function readRules(site: TestSite, token: string): Promise<RuleText> {
  const parts: RuleText[] = [];
  for (let part = 1; part <= RULE_PARTS.length; part += 1) {
    const response = await site.signedIn(token, `/api/regulations/rules/${part}`);
    if (response.status !== 200) throw new Error(`Part ${part} of the rule text answered ${response.status}`);
    parts.push((await response.json()) as RuleText);
  }
  return { rules: parts.flatMap((part) => part.rules) };
}
