import { useEffect, useState } from 'preact/hooks';
import type { LicenseChange, StateChanges } from '../../../src/shared/api';
import { api } from '../api';
import { longDate } from '../dates';
import { changeText, isOpen, kindLabel, newRules, rulesText } from '../state-changes';
import { Exportable } from './Exportable';

function useStateChanges(): { changes: StateChanges | null; failed: boolean } {
  const [state, setState] = useState<{ changes: StateChanges | null; failed: boolean }>({ changes: null, failed: false });
  useEffect(() => {
    void api<StateChanges>('GET', '/api/state-changes').then((result) => setState({ changes: result.data, failed: !result.ok }));
  }, []);
  return state;
}

export function StateRulesNow() {
  const { changes, failed } = useStateChanges();
  if (failed) return <p class="notice">The state’s rules page did not load. Reload this page.</p>;
  if (changes === null) return <p class="empty">Loading the state’s rules page.</p>;
  const { rules, documents } = changes;
  if (rules === null) return <p class="empty">The state’s rules page has not been read yet. It is read every day at 4 AM Central.</p>;
  const pending: Array<[string, string]> = [
    ['Draft rules', rules.draft],
    ['Proposed rules', rules.proposed],
  ];
  return (
    <section class="plate state-now" aria-labelledby="state-now-title">
      <h2 id="state-now-title">What the state has now</h2>
      <p class={newRules(rules) ? 'notice' : 'state-current'}>{rulesText(rules)}</p>
      <dl class="state-pending">
        {pending.map(([title, text]) => (
          <div key={title} class={isOpen(text) ? 'is-open' : undefined}>
            <dt>{title}</dt>
            <dd>{text === '' ? 'Not stated on the state’s page.' : text}</dd>
          </div>
        ))}
      </dl>
      <h3>Rules and law the state lists</h3>
      <ul class="state-documents">
        {documents.map((document) => (
          <li key={document.link}>
            <a href={document.link} target="_blank" rel="noopener noreferrer">
              {document.title}
            </a>
            {document.isNew && <span class="state-new">New {longDate(document.firstSeenOn)}</span>}
          </li>
        ))}
      </ul>
      <p class="basis">Missouri Department of Health and Senior Services, read {longDate(rules.readOn)}.</p>
    </section>
  );
}

function ChangeRows({ title, rows }: { title: string; rows: LicenseChange[] }) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h6>{title}</h6>
      <ul class="state-changes">
        {rows.map((change) => (
          <li key={`${change.onDate} ${change.license} ${change.kind}`}>
            <span class="state-kind">{kindLabel(change)}</span>
            <strong>{change.name}</strong>
            <span class="state-place">{changeText(change)}</span>
            <span class="state-when">
              {longDate(change.onDate)}, license {change.license}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LicenseChanges() {
  const { changes, failed } = useStateChanges();
  if (failed) return <p class="notice">The license changes did not load. Reload this page.</p>;
  if (changes === null) return <p class="empty">Loading the license changes.</p>;
  const near = changes.licenses.filter((change) => change.inArea);
  const far = changes.licenses.filter((change) => !change.inArea);
  return (
    <section class="license-changes" aria-labelledby="license-changes-title">
      <h5 id="license-changes-title">Dispensary licenses that changed in the last 90 days</h5>
      {changes.licenses.length === 0 ? (
        <p class="empty">No license has been added, moved, renamed or taken off the state map since this check began.</p>
      ) : (
        <Exportable
          title="Missouri dispensary license changes, last 90 days"
          rows={async () => ({
            headers: ['Date', 'Change', 'Dispensary', 'License', 'Detail', 'St. Louis area'],
            rows: changes.licenses.map((change) => [longDate(change.onDate), kindLabel(change), change.name, change.license, changeText(change), change.inArea ? 'Yes' : 'No']),
          })}
        >
          <ChangeRows title="St. Louis area" rows={near} />
          <ChangeRows title="Rest of Missouri" rows={far} />
        </Exportable>
      )}
    </section>
  );
}
