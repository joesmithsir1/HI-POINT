import { useState } from 'preact/hooks';
import { LIMITS, type RegulationArea, type RegulationRow, type Regulations, type RegulationTopic } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { progress } from '../cycle';
import { longDate } from '../dates';
import { Exportable } from '../parts/Exportable';
import { PinButton } from '../parts/PinButton';
import { markRegulationDone, useRegulations } from '../regulations-store';
import {
  areaCountText,
  areaPath,
  doneCount,
  entriesText,
  entryCount,
  foundCount,
  located,
  pieces,
  pinDetail,
  searchRegulations,
  topicPath,
  topicTitle,
  wordsOf,
} from '../regulations/search';
import { Link } from '../router';
import { REGULATIONS_PATH } from '../sections';

const SOURCE_COLUMNS = ['Source', 'How it is cited here'];

function Cell({ text, words }: { text: string; words: string[] }) {
  return (
    <>
      {text.split('\n').map((paragraph, index) => (
        <p key={index}>{pieces(paragraph, words).map((piece, at) => (piece.hit ? <mark key={at}>{piece.text}</mark> : piece.text))}</p>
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

interface RuleTableProps {
  area: RegulationArea;
  topic: RegulationTopic;
  rows: RegulationRow[];
  words: string[];
}

function RuleTable({ area, topic, rows, words }: RuleTableProps) {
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
            <span class="visually-hidden">Pin</span>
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

function Results({ regulations, typed, onOpen }: { regulations: Regulations; typed: string; onOpen: () => void }) {
  const found = searchRegulations(regulations, typed);
  const words = wordsOf(typed);
  const total = foundCount(found);
  return (
    <section class="rule-results" aria-labelledby="rule-results-title">
      <h2 id="rule-results-title">
        {entriesText(total)} {total === 1 ? 'matches' : 'match'} “{typed.trim()}”
      </h2>
      <p class="visually-hidden" role="status">
        {entriesText(total)} found
      </p>
      {found.length === 0 && <p class="empty">Nothing in the regulations matches. Try a different word.</p>}
      {found.map(({ area, topic, rows }) => (
        <section class="plate rule-found" key={`${area.slug}/${topic.slug}`}>
          <header class="section-plate-head">
            <h3>
              <Link href={topicPath(area, topic)} onNavigate={onOpen}>
                {topicTitle(area, topic)}
              </Link>
            </h3>
            <span class="chapter-count">
              {rows.length} of {entriesText(topic.rows.length)}
            </span>
          </header>
          <RuleTable area={area} topic={topic} rows={rows} words={words} />
        </section>
      ))}
    </section>
  );
}

function Landing({ regulations }: { regulations: Regulations }) {
  return (
    <>
      <section class="plate plate-marked rule-lead">
        <h2 class="visually-hidden">Overview</h2>
        <p class="rule-overview">{regulations.overview}</p>
        <p class="basis">Rules current as of {longDate(regulations.asOf)}.</p>
      </section>
      <section class="rule-areas" aria-labelledby="rule-areas-title">
        <h2 id="rule-areas-title">Areas of the business</h2>
        <p class="basis">Each area opens to its subcategories. Each subcategory opens to its rules and their sources.</p>
        <ul class="chapter-grid">
          {regulations.areas.map((area) => (
            <li key={area.slug}>
              <Link class="plate chapter-card rule-card" href={areaPath(area)}>
                <span class="chapter-count">{areaCountText(area)}</span>
                <span class="chapter-title">{area.title}</span>
                <span class="chapter-point">{area.point}</span>
                <span class="chapter-open">
                  <span class="chapter-open-mark" aria-hidden="true" />
                  Open
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section class="plate rule-terms" aria-labelledby="rule-terms-title">
        <h2 id="rule-terms-title">How rules are cited</h2>
        <p class="basis">{regulations.citing}</p>
        <details class="company-more">
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            Show the {regulations.terms.length} terms
          </summary>
          <Exportable title="Missouri regulations: how rules are cited" note={`Rules current as of ${longDate(regulations.asOf)}.`}>
            <table class="rule-table">
              <thead>
                <tr>
                  <th scope="col">Term</th>
                  <th scope="col">Meaning</th>
                  <th scope="col" class="rule-source">
                    How it is cited here
                  </th>
                </tr>
              </thead>
              <tbody>
                {regulations.terms.map((term) => (
                  <tr key={term.term}>
                    <th scope="row">{term.term}</th>
                    <td data-label="Meaning">{term.meaning}</td>
                    <td data-label="How it is cited here" class="rule-source">
                      {term.citedAs}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Exportable>
        </details>
      </section>
    </>
  );
}

function TopicBody({ regulations, area, topic }: { regulations: Regulations; area: RegulationArea; topic: RegulationTopic }) {
  const several = area.topics.length > 1;
  const tally = progress(doneCount(topic), topic.rows.length);
  return (
    <section class="rule-topic" aria-labelledby={several ? 'rule-topic-title' : 'rule-area-title'}>
      {several && <h3 id="rule-topic-title">{topic.title}</h3>}
      {topic.point !== '' && <p class="rule-point">{topic.point}</p>}
      {topic.basis !== '' && <p class="basis">{topic.basis}</p>}
      {topic.notes.map((note) => (
        <p class="rule-note" key={note}>
          {note}
        </p>
      ))}
      {topic.checkable && (
        <div class="progress-row">
          <progress max={100} value={tally.percent} aria-label={tally.label} />
          <span>{tally.label}</span>
        </div>
      )}
      <Exportable title={`Missouri regulations: ${topicTitle(area, topic)}`} note={`Rules current as of ${longDate(regulations.asOf)}.`}>
        <RuleTable area={area} topic={topic} rows={topic.rows} words={[]} />
      </Exportable>
    </section>
  );
}

function AreaPanel({ regulations, area, topic }: { regulations: Regulations; area: RegulationArea; topic: RegulationTopic | null }) {
  const several = area.topics.length > 1;
  const inTopic = several && topic !== null;
  return (
    <section class="plate chapter-panel rule-panel" aria-labelledby="rule-area-title">
      <nav class="chapter-trail" aria-label="Regulation levels">
        <Link class="button button-small" href={inTopic ? areaPath(area) : REGULATIONS_PATH}>
          {inTopic ? `Back to ${area.title}` : 'Back to all areas'}
        </Link>
        <div class="chapter-steps">
          {regulations.areas.map((candidate) => (
            <Link key={candidate.slug} class="chapter-step" href={areaPath(candidate)} current={candidate.slug === area.slug} label={candidate.title}>
              {''}
            </Link>
          ))}
        </div>
      </nav>
      <header class="chapter-head">
        <p class="chapter-count">{areaCountText(area)}</p>
        <h2 id="rule-area-title">{area.title}</h2>
        {!inTopic && <p class="company-statement">{area.point}</p>}
        {!inTopic && area.basis !== '' && <p class="basis">{area.basis}</p>}
      </header>
      {several && topic === null && (
        <ul class="rule-topics" aria-label={`Subcategories of ${area.title}`}>
          {area.topics.map((candidate) => (
            <li key={candidate.slug}>
              <Link class="rule-topic-link" href={topicPath(area, candidate)}>
                <span class="chapter-open-mark" aria-hidden="true" />
                <span class="rule-topic-name">{candidate.title}</span>
                <span class="chapter-count">{entriesText(candidate.rows.length)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {inTopic && (
        <nav class="views" aria-label={`Subcategories of ${area.title}`}>
          {area.topics.map((candidate) => (
            <Link key={candidate.slug} class="view-link" href={topicPath(area, candidate)} current={candidate.slug === topic.slug}>
              {candidate.title}
            </Link>
          ))}
        </nav>
      )}
      {topic !== null && <TopicBody regulations={regulations} area={area} topic={topic} />}
    </section>
  );
}

export function RegulationsPage({ trail }: { trail: string[] }) {
  const regulations = useRegulations();
  const [typed, setTyped] = useState('');

  if (regulations === null) return <p class="empty">Loading the regulations.</p>;
  if (regulations.areas.length === 0) return <p class="empty">No regulations have been loaded yet.</p>;

  const place = located(regulations, trail);
  const searching = wordsOf(typed).length > 0;
  const total = regulations.areas.reduce((sum, area) => sum + entryCount(area), 0);

  return (
    <div class="regulations">
      <form class="search-row rule-search" role="search" onSubmit={(event) => event.preventDefault()}>
        <label class="visually-hidden" for="rule-search">
          Search all {total} entries by keyword or topic
        </label>
        <input
          id="rule-search"
          type="search"
          maxLength={LIMITS.searchText}
          placeholder={`Search all ${total} entries by keyword or topic`}
          value={typed}
          onInput={(event) => setTyped(event.currentTarget.value)}
        />
        {typed !== '' && (
          <button class="button" type="button" onClick={() => setTyped('')}>
            Clear
          </button>
        )}
      </form>
      {searching ? (
        <Results regulations={regulations} typed={typed} onOpen={() => setTyped('')} />
      ) : place.missing ? (
        <p class="empty">
          This address is not part of the regulations. <Link href={REGULATIONS_PATH}>See all areas</Link>
        </p>
      ) : place.area === null ? (
        <Landing regulations={regulations} />
      ) : (
        <AreaPanel regulations={regulations} area={place.area} topic={place.topic} />
      )}
    </div>
  );
}
