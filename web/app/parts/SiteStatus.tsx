import { useState } from 'preact/hooks';
import type { SiteStatus as Status } from '../../../src/shared/api';
import { centralTime } from '../../shared/central-time';
import { api } from '../api';
import { longDate } from '../dates';

interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

function checks(status: Status): Check[] {
  const { database, menus, news, daily } = status;
  return [
    { name: 'Database', ok: database.ok, detail: database.ok ? 'Answering' : 'Not answering' },
    {
      name: 'Store menus and promotions',
      ok: menus.ok,
      detail: `${menus.storesCaptured} of ${menus.stores} stores${menus.capturedOn === null ? '' : `, oldest menu ${longDate(menus.capturedOn)}`}`,
    },
    {
      name: 'Industry news',
      ok: news.ok,
      detail: `${news.sourcesRead} of ${news.sources} sources read${news.lastCheckedAt === null ? '' : `, last checked at ${centralTime(news.lastCheckedAt)} Central`}`,
    },
    {
      name: 'Events and team schedules',
      ok: daily.ok,
      detail: daily.tried === 0 ? 'Waiting for the first daily update' : `${daily.current} of ${daily.tried} parts current. Settings lists each one`,
    },
  ];
}

export function SiteStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  const [failed, setFailed] = useState(false);

  async function check(): Promise<void> {
    const result = await api<Status>('GET', '/api/status');
    setStatus(result.data);
    setFailed(!result.ok || result.data === null);
  }

  const list = status === null ? [] : checks(status);
  const passing = list.filter((item) => item.ok).length;

  return (
    <section class="panel-section home-status">
      <h4>Site status</h4>
      <details class="company-more" onToggle={(event) => event.currentTarget.open && void check()}>
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          Whether each part of the site is working
        </summary>
      {failed && <p class="status-summary is-failing">The status check did not answer.</p>}
      {status !== null && (
        <>
          <p class={`status-summary${passing === list.length ? '' : ' is-failing'}`}>
            {passing === list.length ? `All ${list.length} checks are passing` : `${list.length - passing} of ${list.length} checks need attention`}
          </p>
          <ul class="status-list">
            {list.map((item) => (
              <li key={item.name} class={item.ok ? '' : 'is-failing'}>
                <span class="status-mark" aria-hidden="true" />
                <span class="status-name">{item.name}</span>
                <span class="status-detail">
                  <span class="visually-hidden">{item.ok ? 'Working. ' : 'Needs attention. '}</span>
                  {item.detail}
                </span>
              </li>
            ))}
          </ul>
          <p class="status-checked">Checked at {centralTime(status.checkedAt)} Central</p>
        </>
      )}
      <button data-hint="Runs the checks again now" class="button button-small" type="button" onClick={() => void check()}>
        Check again
      </button>
      </details>
    </section>
  );
}
