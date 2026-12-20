export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  VERSION?: WorkerVersionMetadata;
  FETCH?: (url: string, init: RequestInit) => Promise<Response>;
}

export type Clock = () => number;
