import type { VersionInfo } from '../shared/api';
import { apiRoute } from './api';
import type { Clock, Env } from './env';
import { customerCountsRoute } from './customer-counts';
import { isSameOrigin, json, redirect, withSecurityHeaders } from './http';
import { findSession } from './sessions';
import { sessionRoute } from './sign-in';
import { isFilePath, isSignInPath, serveFile } from './static-files';

const COUNTER_PAGE = '/count';
const COUNTER_API = ['/api/password', '/api/password/confirm'];
const ROBOTS = 'User-agent: *\nDisallow: /\n';

function isRead(request: Request): boolean {
  return request.method === 'GET' || request.method === 'HEAD';
}

async function route(request: Request, env: Env, clock: Clock): Promise<Response> {
  const path = new URL(request.url).pathname;

  if (path === '/robots.txt') {
    return new Response(ROBOTS, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' } });
  }
  if (path === '/api/version') {
    const info: VersionInfo = { version: env.VERSION?.id || 'local' };
    return json(info);
  }
  if (path === '/api/session') return sessionRoute(request, env, clock);

  if (isSignInPath(path)) {
    if (!isRead(request)) return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD' });
    if (path !== '/sign-in') return serveFile(request, env, path, 'no-cache');
    const session = await findSession(env.DB, request, clock());
    return session === null ? serveFile(request, env, '/sign-in/index.html', 'no-cache') : redirect('/');
  }

  const session = await findSession(env.DB, request, clock());
  if (session === null) {
    return path.startsWith('/api/') || !isRead(request) ? json({ error: 'signed_out' }, 401) : redirect('/sign-in');
  }
  if (path === '/api/customer-counts' || path === '/api/customer-counts/today') {
    if (!isRead(request) && !isSameOrigin(request)) return json({ error: 'forbidden' }, 403);
    return customerCountsRoute(request, env.DB, clock(), path, session.countsOnly);
  }
  if (session.countsOnly && !COUNTER_API.includes(path) && path !== COUNTER_PAGE && (path.startsWith('/api/') || !isFilePath(path))) {
    return path.startsWith('/api/') || !isRead(request) ? json({ error: 'forbidden' }, 403) : redirect(COUNTER_PAGE);
  }
  if (path.startsWith('/api/')) return apiRoute(request, env, session, clock(), path);
  if (!isRead(request)) return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD' });
  return serveFile(request, env, isFilePath(path) ? path : '/index.html', 'private, no-cache');
}

export async function handleRequest(request: Request, env: Env, clock: Clock): Promise<Response> {
  try {
    return withSecurityHeaders(await route(request, env, clock));
  } catch (error) {
    console.error(error);
    return withSecurityHeaders(json({ error: 'server_error' }, 500));
  }
}
