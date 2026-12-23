import type { Fetcher } from './ai-providers';
import { dueJob, runJob } from './daily-reads';
import type { MenuFeed } from './menu-reads';
import { refreshNextSource } from './news';

export const RUN_SECONDS = 10 * 60;
const NEWS_EVERY_RUNS = 3;

export const READER_NAME = 'HiPointe/1.0';

export const named =
  (fetcher: Fetcher): Fetcher =>
  (url, init) => {
    const headers = new Headers(init.headers);
    headers.set('User-Agent', READER_NAME);
    return fetcher(url, { ...init, headers });
  };

export async function runScheduled(db: D1Database, at: number, fetcher: Fetcher, feed: MenuFeed | null = null): Promise<string> {
  if (Math.floor(at / RUN_SECONDS) % NEWS_EVERY_RUNS === 0) {
    await refreshNextSource(db, at, fetcher);
    return 'news';
  }
  const job = await dueJob(db, at, feed);
  if (job === null) return 'nothing';
  await runJob(db, job, at, fetcher);
  return job.name;
}
