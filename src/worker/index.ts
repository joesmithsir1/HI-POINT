import { handleRequest } from './app';
import type { Env } from './env';
import { named, runScheduled } from './scheduled';

const now = (): number => Math.floor(Date.now() / 1000);

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env, now);
  },
  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    const feed = env.MENU_ADDRESS?.startsWith('https://') && env.MENU_KEY ? { address: env.MENU_ADDRESS, key: env.MENU_KEY } : null;
    await runScheduled(env.DB, Math.floor(controller.scheduledTime / 1000), named((url, init) => fetch(url, init)), feed);
  },
} satisfies ExportedHandler<Env>;
