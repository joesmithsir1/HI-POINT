export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  VERSION?: WorkerVersionMetadata;
  FETCH?: (url: string, init: RequestInit) => Promise<Response>;
  AI_KEY_SECRET?: string;
}

export type Clock = () => number;
