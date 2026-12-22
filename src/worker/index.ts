import { handleRequest } from './app';
import type { Env } from './env';
import { runScheduled } from './scheduled';

const now = (): number => Math.floor(Date.now() / 1000);

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env, now);
  },
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    await runScheduled(env.DB, now(), (url, init) => fetch(url, init));
  },
} satisfies ExportedHandler<Env>;
