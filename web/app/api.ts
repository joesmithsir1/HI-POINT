export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
}

export async function api<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { ok: false, status: 0, data: null };
  }
  if (response.status === 401 && path !== '/api/password') {
    location.replace('/sign-in');
    return { ok: false, status: 401, data: null };
  }
  const unread = response.status === 204 || (method === 'GET' && !response.ok);
  const data = unread ? null : ((await response.json().catch(() => null)) as T | null);
  return { ok: response.ok, status: response.status, data };
}
