import { useEffect, useState } from 'preact/hooks';
import type { NewsItem, NewsReport } from '../../../src/shared/api';
import { centralDate, centralTime } from '../../shared/central-time';
import { newestStories } from '../ahead';
import { api } from '../api';
import { dayName, dayOf } from '../greeting';
import { PinButton } from './PinButton';

const SHOWN_AT_FIRST = 3;

function NewsList({ title, items }: { title: string; items: NewsItem[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOWN_AT_FIRST);
  return (
    <div class="news-group">
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p class="empty">No articles yet.</p>
      ) : (
        <ul class="news-list">
          {shown.map((item) => (
            <li key={item.id}>
              <a class="news-title" href={item.url} target="_blank" rel="noopener noreferrer">
                {item.title}
                <span class="visually-hidden"> (opens in a new tab)</span>
              </a>
              <div class="news-meta">
                <span>
                  {item.source}, {centralDate(item.publishedAt)}
                </span>
                <PinButton item={{ itemKey: `news:${item.id}`, title: item.title.slice(0, 200), detail: `${item.source}, ${centralDate(item.publishedAt)}`, path: item.url }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {items.length > SHOWN_AT_FIRST && (
        <button data-hint={all ? 'Shows only the latest stories' : 'Shows every story loaded'} class="button button-small" type="button" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? `Show the latest ${SHOWN_AT_FIRST}` : `Show all ${items.length}`}
        </button>
      )}
    </div>
  );
}

function sourcesLine(report: NewsReport): string {
  const read = report.sources.filter((source) => source.ok);
  const attempts = report.sources.map((source) => source.attemptedAt ?? 0);
  const last = Math.max(...attempts);
  const unread = report.sources.filter((source) => !source.ok).map((source) => source.name);
  const parts = [`${read.length} of ${report.sources.length} sources read.`];
  if (unread.length > 0) parts.push(`Not read: ${unread.join(', ')}.`);
  if (last > 0) parts.push(`Last checked at ${centralTime(last)} Central, ${centralDate(last)}.`);
  return parts.join(' ');
}

let report: NewsReport | null = null;
let busy = false;
let asked = false;
const listeners = new Set<() => void>();

function keep(next: NewsReport | null): void {
  report = next;
  for (const listener of listeners) listener();
}

async function refresh(): Promise<void> {
  if (busy) return;
  busy = true;
  const runs = report?.sources.length ?? 1;
  keep(report);
  for (let run = 0; run < runs; run += 1) {
    const result = await api<NewsReport>('POST', '/api/news/refresh');
    if (!result.ok || result.data === null) break;
    keep(result.data);
    if (!result.data.stale) break;
  }
  busy = false;
  keep(report);
}

export function useNews(): { report: NewsReport | null; busy: boolean } {
  const [value, setValue] = useState({ report, busy });
  useEffect(() => {
    const update = (): void => setValue({ report, busy });
    listeners.add(update);
    update();
    if (!asked) {
      asked = true;
      void api<NewsReport>('GET', '/api/news').then((result) => {
        if (result.data === null) asked = false;
        keep(result.data);
        if (result.data?.stale) void refresh();
      });
    }
    return () => {
      listeners.delete(update);
    };
  }, []);
  return value;
}

export function NewsCard({ today, open, onOpen }: { today: string; open: boolean; onOpen: () => void }) {
  const { report } = useNews();
  return (
    <section class="plate home-card" aria-labelledby="news-card-title">
      <h2 id="news-card-title">Industry news</h2>
      <ul class="home-rows">
        {(report === null ? [] : newestStories(report)).map((item) => (
          <li key={item.id}>
            <span class="home-row-when">{dayName(dayOf(item.publishedAt), today)}</span>
            <a class="home-row-title" href={item.url} target="_blank" rel="noopener noreferrer">
              {item.title}
              <span class="visually-hidden"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
      <button class="home-card-more" type="button" data-hint={open ? 'Puts the rest of the news away' : 'Shows every story under these cards'} aria-expanded={open} onClick={onOpen}>
        {open ? 'Close the news' : 'All the news'}
      </button>
    </section>
  );
}

export function News() {
  const { report, busy } = useNews();

  return (
    <section class="plate news" aria-labelledby="news-title">
      <header class="news-head">
        <h2 id="news-title">Industry news</h2>
        <button data-hint="Looks for new stories now" class="button button-small" type="button" disabled={busy || report === null} onClick={() => void refresh()}>
          {busy ? 'Checking' : 'Check for news'}
        </button>
      </header>
      {report !== null && (
        <>
          <div class="news-groups">
            <NewsList title="Federal and national" items={report.national} />
            <NewsList title="Missouri" items={report.missouri} />
          </div>
          <p class={`news-sources${report.sources.every((source) => source.ok) ? '' : ' is-failing'}`} role="status">
            {sourcesLine(report)}
          </p>
        </>
      )}
    </section>
  );
}
