export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
}

export interface SaveState {
  state: 'saving' | 'saved' | 'failed';
  at: number;
}

let saves: SaveState | null = null;
let waiting = 0;
let missed = false;
const watchers = new Set<() => void>();

export const saveState = (): SaveState | null => saves;

export function watchSaves(watcher: () => void): () => void {
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
}

export function noteSave(step: 'start' | 'done' | 'failed'): void {
  if (step === 'start') {
    if (waiting === 0) missed = false;
    waiting += 1;
  } else {
    waiting -= 1;
    missed ||= step === 'failed';
  }
  saves = { state: waiting > 0 ? 'saving' : missed ? 'failed' : 'saved', at: Math.floor(Date.now() / 1000) };
  for (const watcher of watchers) watcher();
}

export async function api<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<ApiResult<T>> {
  let response: Response;
  if (method !== 'GET') noteSave('start');
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    if (method !== 'GET') noteSave('failed');
    return { ok: false, status: 0, data: null };
  }
  if (method !== 'GET') noteSave(response.ok ? 'done' : 'failed');
  if (response.status === 401 && !path.startsWith('/api/password')) {
    location.replace('/sign-in');
    return { ok: false, status: 401, data: null };
  }
  const unread = response.status === 204 || (method === 'GET' && !response.ok);
  const data = unread ? null : ((await response.json().catch(() => null)) as T | null);
  return { ok: response.ok, status: response.status, data };
}
