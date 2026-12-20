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
  const range = request.headers.get('Range');
  const response = found.status === 200 && request.method === 'GET' && range !== null ? await partOfFile(found, range) : new Response(found.body, found);
  if (found.status === 200) response.headers.set('Accept-Ranges', 'bytes');
  response.headers.set('Cache-Control', found.ok || found.status === 304 ? cacheControl : 'no-store');
  return response;
}

const BYTE_RANGE = /^bytes=([0-9]{0,15})-([0-9]{0,15})$/;

async function partOfFile(found: Response, range: string): Promise<Response> {
  const bytes = await found.arrayBuffer();
  const size = bytes.byteLength;
  const headers = new Headers(found.headers);
  headers.delete('Content-Encoding');
  const match = BYTE_RANGE.exec(range.trim());
  const [from, to] = match === null ? ['', ''] : [match[1]!, match[2]!];
  const start = from === '' ? size - Number(to) : Number(from);
  const end = from === '' || to === '' ? size - 1 : Math.min(Number(to), size - 1);
  if (match === null || (from === '' && to === '') || start < 0 || start > end) {
    headers.set('Content-Range', `bytes */${size}`);
    headers.delete('Content-Length');
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(bytes.slice(start, end + 1), { status: 206, headers });
}
