import type { ComponentChildren } from 'preact';
import type { GroupAnswer } from '../../../src/shared/api';

export function Kind({ measured }: { measured: boolean }) {
  return <span class={`figure-kind${measured ? ' is-measured' : ''}`}>{measured ? 'Measured' : 'Estimated'}</span>;
}

export function Tile({ label, figure, detail, measured }: { label: string; figure: string; detail: string; measured: boolean }) {
  return (
    <div class="group-tile">
      <p class="group-tile-label">{label}</p>
      <p class="group-tile-figure">{figure}</p>
      <p class="group-tile-detail">{detail}</p>
      <Kind measured={measured} />
    </div>
  );
}

export function Part({ title, note, measured, children }: { title: string; note?: string; measured?: boolean; children: ComponentChildren }) {
  return (
    <section class="group-part">
      <h3>{title}</h3>
      {note !== undefined && (
        <p class="basis">
          {measured !== undefined && <Kind measured={measured} />} {note}
        </p>
      )}
      {children}
    </section>
  );
}

type Answer = Pick<GroupAnswer, 'answer' | 'share' | 'compared'>;

export function AnswerBars({ answers, compared }: { answers: Answer[]; compared?: string }) {
  const most = Math.max(...answers.map((entry) => Math.max(entry.share, entry.compared ?? 0)));
  return (
    <ul class="lean-list">
      {answers.map((entry) => (
        <li key={entry.answer} title={`${entry.answer}: ${Math.round(entry.share)}%${entry.compared === null || compared === undefined ? '' : `, ${Math.round(entry.compared)}% ${compared}`}`}>
          <span class="lean-name">{entry.answer}</span>
          <span class="lean-value">
            {Math.round(entry.share)}%
            {entry.compared !== null && compared !== undefined && (
              <span>
                {Math.round(entry.compared)}% {compared}
              </span>
            )}
          </span>
          <span class="lean-track">
            <span class="lean-fill is-plain" style={{ width: `${(entry.share / most) * 100}%` }} />
            {entry.compared !== null && <span class="lean-mark" style={{ left: `${(entry.compared / most) * 100}%` }} />}
          </span>
        </li>
      ))}
    </ul>
  );
}
