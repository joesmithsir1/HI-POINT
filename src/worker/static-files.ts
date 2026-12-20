import type { Env } from './env';

const SIGN_IN_PATH = /^\/sign-in(\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/;

export function isSignInPath(path: string): boolean {
  return SIGN_IN_PATH.test(path);
}

export function isFilePath(path: string): boolean {
  return path.slice(path.lastIndexOf('/') + 1).includes('.');
}

export async function serveFile(request: Request, env: Env, path: string, cacheControl: string): Promise<Response> {
  const url = new URL(request.url);
  url.pathname = path;
  url.search = '';
  const found = await env.ASSETS.fetch(new Request(url, { method: request.method, headers: request.headers }));
  const response = new Response(found.body, found);
  response.headers.set('Cache-Control', found.ok || found.status === 304 ? cacheControl : 'no-store');
  return response;
}
