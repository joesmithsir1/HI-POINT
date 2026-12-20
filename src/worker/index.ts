import { handleRequest } from './app';
import type { Env } from './env';

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env, () => Math.floor(Date.now() / 1000));
  },
} satisfies ExportedHandler<Env>;
