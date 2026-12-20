import { trackTitle, type Track } from './playlist';

const WELCOME_FILE = './tracks/what-a-job.mp3';

const files = Object.entries(import.meta.glob<string>('./tracks/*.mp3', { eager: true, query: '?url', import: 'default' })).sort(([a], [b]) =>
  a.localeCompare(b),
);

export const TRACKS: Track[] = files.map(([path, url]) => ({ title: trackTitle(path), url }));
export const WELCOME_TRACK = Math.max(
  0,
  files.findIndex(([path]) => path === WELCOME_FILE),
);
