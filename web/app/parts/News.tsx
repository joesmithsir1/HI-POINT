import { useEffect, useState } from 'preact/hooks';
import type { NewsItem, NewsReport } from '../../../src/shared/api';
import { centralDate, centralTime } from '../../shared/central-time';
import { api } from '../api';
import { PinButton } from './PinButton';

const SHOWN_AT_FIRST = 6;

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

export function News() {
  const [report, setReport] = useState<NewsReport | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh(from: NewsReport | null): Promise<void> {
    setBusy(true);
    let current = from;
    for (let run = 0; run < (from?.sources.length ?? 1); run += 1) {
      const result = await api<NewsReport>('POST', '/api/news/refresh');
      if (!result.ok || result.data === null) break;
      current = result.data;
      setReport(current);
      if (!current.stale) break;
    }
    setBusy(false);
  }

  useEffect(() => {
    void api<NewsReport>('GET', '/api/news').then((result) => {
      setReport(result.data);
      if (result.data?.stale) void refresh(result.data);
    });
  }, []);

  return (
    <section class="plate news" aria-labelledby="news-title">
      <header class="news-head">
        <h2 id="news-title">Industry news</h2>
        <button data-hint="Looks for new stories now" class="button button-small" type="button" disabled={busy || report === null} onClick={() => void refresh(report)}>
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
