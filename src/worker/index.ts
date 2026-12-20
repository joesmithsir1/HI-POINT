import { handleRequest } from './app';
import type { Env } from './env';
import { refreshNextSource } from './news';

const now = (): number => Math.floor(Date.now() / 1000);

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env, now);
  },
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    await refreshNextSource(env.DB, now(), (url, init) => fetch(url, init));
  },
} satisfies ExportedHandler<Env>;
