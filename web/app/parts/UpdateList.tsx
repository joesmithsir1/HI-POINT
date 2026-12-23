import { useState } from 'preact/hooks';
import type { Updates } from '../../../src/shared/api';
import { api } from '../api';
import { handText, lateText, partText } from '../update-list';

export function UpdateList() {
  const [updates, setUpdates] = useState<Updates | null>(null);
  const [failed, setFailed] = useState(false);

  async function load(): Promise<void> {
    const result = await api<Updates>('GET', '/api/updates');
    setUpdates(result.data);
    setFailed(!result.ok || result.data === null);
  }

  return (
    <section class="panel-section">
      <h4>Last updated</h4>
      <details class="company-more update-list" onToggle={(event) => event.currentTarget.open && void load()}>
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          When each part of the site last updated
        </summary>
        {failed && <p class="notice">The dates did not load. Close this list and open it again.</p>}
        {updates !== null && (
          <>
            <p class="update-finding">{lateText(updates)}</p>
            {updates.groups.map((group) => (
              <section key={group.title}>
                <h5>{group.title}</h5>
                <p class="update-schedule">Updates itself. {group.schedule}.</p>
                <dl class="update-parts">
                  {group.parts.map((part) => (
                    <div key={part.name} class={part.late ? 'is-late' : part.triedAt === null ? 'is-waiting' : ''}>
                      <dt>{part.name}</dt>
                      <dd>{partText(part)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
            <section>
              <h5>Updated by hand</h5>
              <p class="update-schedule">These change only when new figures are loaded into the site.</p>
              <dl class="update-parts is-hand">
                {updates.byHand.map((row) => (
                  <div key={row.name}>
                    <dt>{row.name}</dt>
                    <dd>{handText(row.basis, row.on)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </>
        )}
      </details>
    </section>
  );
}
