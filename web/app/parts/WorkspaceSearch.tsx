import { useEffect, useState } from 'preact/hooks';
import type { SearchHit, SearchKind, SearchResult } from '../../../src/shared/api';
import { api } from '../api';
import { showWorkspaceSection } from '../desk-context';
import { navigate } from '../router';
import { allText, canSearch, cleanQuery, countText, groupHits, marked, openWay, totalText, whereText } from '../search';
import { MAIN_WINDOW } from '../workspace-window';

const WAIT_MS = 250;

function Marked({ text, query }: { text: string; query: string }) {
  return (
    <>
      {marked(text, query).map((piece, index) => (piece.match ? <mark key={index}>{piece.text}</mark> : piece.text))}
    </>
  );
}

function showSection(id: string): void {
  showWorkspaceSection(id);
  setTimeout(() => {
    const section = document.getElementById(id.slice(1));
    section?.classList.add('is-found');
    setTimeout(() => section?.classList.remove('is-found'), 1600);
  }, 80);
}

function Hit({ hit, query }: { hit: SearchHit; query: string }) {
  const way = openWay(hit);
  const where = whereText(hit);
  const body = (
    <>
      <span class="search-hit-title">
        <Marked text={hit.title} query={query} />
      </span>
      {hit.detail !== '' && (
        <span class="search-hit-detail">
          <Marked text={hit.detail} query={query} />
        </span>
      )}
      {(where !== '' || hit.done) && (
        <span class="search-hit-where">
          {where}
          {hit.done && `${where === '' ? '' : ', '}done`}
        </span>
      )}
    </>
  );
  return (
    <li class={`search-hit${hit.done ? ' is-done' : ''}`}>
      {way === 'web' && (
        <a class="search-hit-link" href={hit.open} target="_blank" rel="noopener noreferrer">
          {body}
        </a>
      )}
      {way === 'site' && (
        <a class="search-hit-link" href={hit.open} target={MAIN_WINDOW}>
          {body}
        </a>
      )}
      {way === 'page' && (
        <a
          class="search-hit-link"
          href={hit.open}
          onClick={(event) => {
            event.preventDefault();
            navigate(hit.open);
          }}
        >
          {body}
        </a>
      )}
      {way === 'section' && (
        <button class="search-hit-link" type="button" onClick={() => showSection(hit.open)}>
          {body}
        </button>
      )}
    </li>
  );
}

export function WorkspaceSearch() {
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [only, setOnly] = useState<SearchKind | null>(null);
  const query = cleanQuery(typed);

  useEffect(() => {
    if (!canSearch(query)) {
      setResult(null);
      setFailed(false);
      return;
    }
    let current = true;
    const timer = setTimeout(() => {
      void api<SearchResult>('GET', `/api/search?q=${encodeURIComponent(query)}`).then((answer) => {
        if (!current) return;
        setFailed(!answer.ok || answer.data === null);
        setResult(answer.data);
        setOnly(null);
      });
    }, WAIT_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  const groups = result === null ? [] : groupHits(result.hits, result.capped);
  const shown = groups.filter((group) => only === null || group.kind === only);

  return (
    <section id="workspace-search" class="plate workspace-plate workspace-search" aria-labelledby="search-title">
      <h2 id="search-title">Search the workspace</h2>
      <form class="add-row" role="search" onSubmit={(event) => event.preventDefault()}>
        <label class="visually-hidden" for="workspace-search-text">
          Words to find
        </label>
        <input id="workspace-search-text" type="search" maxLength={80} placeholder="Projects, tasks, links, lists, contacts, ideas, pictures, notes" value={typed} onInput={(event) => setTyped(event.currentTarget.value)} />
        {typed !== '' && (
          <button data-hint="Clears the search" class="button" type="button" onClick={() => setTyped('')}>
            Clear
          </button>
        )}
      </form>
      {query.length === 1 && <p class="basis">Type at least 2 letters.</p>}
      {failed && <p class="notice">The search did not run. Try again.</p>}
      {result !== null && result.query === query && (
        <>
          <p class="basis search-total" role="status">
            {totalText(groups)}
          </p>
          {groups.length > 1 && (
            <div class="views search-kinds" role="group" aria-label="Show matches from">
              <button type="button" class="view-link" aria-pressed={only === null} onClick={() => setOnly(null)}>
                All <span class="search-count">{allText(groups)}</span>
              </button>
              {groups.map((group) => (
                <button key={group.kind} type="button" class="view-link" aria-pressed={only === group.kind} onClick={() => setOnly(group.kind)}>
                  {group.title} <span class="search-count">{countText(group)}</span>
                </button>
              ))}
            </div>
          )}
          {shown.map((group) => (
            <section key={group.kind} class="search-group" aria-label={group.title}>
              <h3>
                {group.title} <span class="search-count">{countText(group)}</span>
              </h3>
              <ul class="search-hits">
                {group.hits.map((hit) => (
                  <Hit key={hit.key} hit={hit} query={query} />
                ))}
              </ul>
              {group.capped && <p class="basis">Only the first {group.hits.length} are shown. Add a word to narrow the search.</p>}
            </section>
          ))}
        </>
      )}
    </section>
  );
}
