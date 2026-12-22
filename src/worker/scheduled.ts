import type { Fetcher } from './ai-providers';
import { dueJob, runJob } from './daily-reads';
import { refreshNextSource } from './news';

export async function runScheduled(db: D1Database, at: number, fetcher: Fetcher): Promise<string> {
  const job = await dueJob(db, at);
  if (job === null) {
    await refreshNextSource(db, at, fetcher);
    return 'news';
  }
  await runJob(db, job, at, fetcher);
  return job.name;
}
