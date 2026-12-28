import { useState } from 'preact/hooks';
import { LIMITS, type RegulationArea, type RegulationRow, type RegulationTopic } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { focusRuleBlock, markRegulationDone } from '../regulations-store';
import { citePieces, pieces, pinDetail, rulePath, topicPath } from '../regulations/search';
import { Link } from '../router';
import { PinButton } from './PinButton';

const SOURCE_COLUMNS = ['Source', 'How it is cited here'];

export function Marked({ text, words }: { text: string; words: string[] }) {
  return <>{pieces(text, words).map((piece, at) => (piece.hit ? <mark key={at}>{piece.text}</mark> : piece.text))}</>;
}

function Cell({ text, words }: { text: string; words: string[] }) {
  return (
    <>
      {text.split('\n').map((paragraph, index) => (
        <p key={index}>
          {citePieces(paragraph).map((piece, at) =>
            piece.rule === null ? (
              <Marked key={at} text={piece.text} words={words} />
            ) : (
              <Link key={at} class="rule-cite-link" href={rulePath(piece.rule)} hint={`Opens ${piece.cite} in the constitution text`} onNavigate={() => focusRuleBlock(piece.cite)}>
                <Marked text={piece.text} words={words} />
              </Link>
            ),
          )}
        </p>
      ))}
    </>
  );
}

function DoneBox({ row }: { row: RegulationRow }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function change(done: boolean): Promise<void> {
    setBusy(true);
    setFailed(!(await markRegulationDone(row.id, done)));
    setBusy(false);
  }

  return (
    <td class="rule-done" data-no-export>
      <label class="rule-done-label">
        <input type="checkbox" checked={row.doneAt !== null} disabled={busy} onChange={(event) => void change(event.currentTarget.checked)} />
        <span class="rule-done-text">
          Done<span class="visually-hidden">: {row.cells[0]}</span>
        </span>
      </label>
      {failed && <span class="rule-failed">Not saved. Try again</span>}
    </td>
  );
}

export interface RuleTableProps {
  area: RegulationArea;
  topic: RegulationTopic;
  rows: RegulationRow[];
  words: string[];
}

export function RuleTable({ area, topic, rows, words }: RuleTableProps) {
  const path = topicPath(area, topic);
  return (
    <table class="rule-table">
      <thead>
        <tr>
          {topic.checkable && (
            <th scope="col" data-no-export>
              Done
            </th>
          )}
          {topic.columns.map((column) => (
            <th key={column} scope="col" class={SOURCE_COLUMNS.includes(column) ? 'rule-source' : undefined}>
              {column}
            </th>
          ))}
          <th scope="col" data-no-export>
            <span class="visually-hidden">Save</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} class={row.doneAt === null ? undefined : 'is-done'}>
            {topic.checkable && <DoneBox row={row} />}
            <th scope="row">
              <Cell text={row.cells[0]!} words={words} />
              {row.doneAt !== null && (
                <p class="company-changed">
                  Marked done by {row.doneBy} on {centralDate(row.doneAt)}.
                </p>
              )}
            </th>
            {row.cells.slice(1).map((cell, index) => {
              const column = topic.columns[index + 1]!;
              return (
                <td key={column} data-label={column} class={SOURCE_COLUMNS.includes(column) ? 'rule-source' : undefined}>
                  <Cell text={cell} words={words} />
                </td>
              );
            })}
            <td class="rule-pin" data-no-export>
              <PinButton item={{ itemKey: `regulation:${row.id}`, title: `${area.title}: ${row.cells[0]!.replace(/\n+/g, ' ')}`.slice(0, LIMITS.title), detail: pinDetail(topic, row), path }} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
