import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, type CrosswordGameDetail, type CrosswordGames } from '../../../src/shared/api';
import { CROSSING, LINE_LENGTH, OPEN_RULES, PLAYER_LENGTH, RHYME_LABEL, RHYME_SCHEMES, rulesSummary, type CrosswordLine, type CrosswordProblem, type CrosswordRules, type RhymeScheme } from '../../../src/shared/crossword';
import { api } from '../api';
import { BLANK_LINES, LETTER_CHOICES, WALL_PATH, WORD_CHOICES, choiceText, crossingNote, edited, filled, problemsFor, ruleProblem, shifted } from '../crossword-game';
import { centralDate } from '../../shared/central-time';
import { ConfirmButton } from './ConfirmButton';
import { CrosswordBoard } from './CrosswordBoard';
import { CrosswordWriter } from './CrosswordWriter';

type Tab = 'write' | 'play' | 'boards' | 'rules' | 'new';

function Play({ detail, start, onSaved }: { detail: CrosswordGameDetail; start: CrosswordLine[]; onSaved: (detail: CrosswordGameDetail) => void }) {
  const [lines, setLines] = useState<CrosswordLine[]>(start);
  const [player, setPlayer] = useState('');
  const [problems, setProblems] = useState<CrosswordProblem[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const rules = detail.game.rules;
  const ready = filled(lines) === CROSSING.length;

  useEffect(() => {
    if (filled(lines) === 0 && player.trim() === '') return setProblems([]);
    const timer = setTimeout(() => {
      void api<{ problems: CrosswordProblem[] }>('POST', '/api/crossword/check', { lines, player, rules }).then((result) => {
        if (result.ok && result.data !== null) setProblems(result.data.problems.filter((problem) => problem.line === null || lines[problem.line]!.text.trim() !== '' || ready));
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [lines, player, detail.game.id]);

  async function save(): Promise<void> {
    setBusy(true);
    const result = await api<CrosswordGameDetail & { problems?: CrosswordProblem[] }>('POST', `/api/crossword/games/${detail.game.id}/boards`, { lines, player });
    setBusy(false);
    if (result.status === 422 && result.data?.problems !== undefined) {
      setProblems(result.data.problems);
      return setStatus('Fix what is listed under the lines, then save again.');
    }
    if (!result.ok || result.data === null) return setStatus(result.status === 409 ? 'This game is closed. Reopen it under Rules to add boards.' : 'The board was not saved. Try again.');
    onSaved(result.data);
    setLines(BLANK_LINES);
    setPlayer('');
    setStatus('Saved. It is now on the wall and under Boards.');
  }

  return (
    <div class="crossword-play">
      <div class="crossword-preview">
        <CrosswordBoard lines={lines} label="The board as it is typed" />
        <p class="basis">
          {filled(lines)} of {CROSSING.length} lines written. HIPOINTE always stays; each line crosses it on its own letter.
        </p>
      </div>
      <div class="crossword-lines">
        {lines.map((line, index) => {
          const note = crossingNote(line, index);
          const messages = problemsFor(problems, index);
          return (
            <div class="crossword-line" key={index}>
              <label class="crossword-line-letter" for={`crossword-line-${index}`}>
                {CROSSING[index]}
              </label>
              <div class="crossword-line-field">
                <input
                  id={`crossword-line-${index}`}
                  type="text"
                  autocomplete="off"
                  spellcheck={false}
                  maxLength={LINE_LENGTH}
                  placeholder={`A line with the letter ${CROSSING[index]}`}
                  value={line.text}
                  aria-invalid={messages.length > 0}
                  onInput={(typed) => {
                    const value = typed.currentTarget.value;
                    setLines((current) => edited(current, index, value));
                  }}
                />
                {note !== '' && (
                  <span class="crossword-shift">
                    <button type="button" class="button button-small" data-hint={`Crosses HIPOINTE on the ${CROSSING[index]} before this one`} aria-label={`Line ${index + 1}: cross on the ${CROSSING[index]} before`} onClick={() => setLines((current) => shifted(current, index, -1))}>
                      Earlier {CROSSING[index]}
                    </button>
                    <span>{note}</span>
                    <button type="button" class="button button-small" data-hint={`Crosses HIPOINTE on the ${CROSSING[index]} after this one`} aria-label={`Line ${index + 1}: cross on the ${CROSSING[index]} after`} onClick={() => setLines((current) => shifted(current, index, 1))}>
                      Later {CROSSING[index]}
                    </button>
                  </span>
                )}
                {messages.map((message) => (
                  <span class="crossword-problem" key={message}>
                    {message}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
        <div class="field">
          <label for="crossword-player">Name to show with the board (optional)</label>
          <input id="crossword-player" type="text" maxLength={PLAYER_LENGTH} value={player} onInput={(typed) => setPlayer(typed.currentTarget.value)} />
        </div>
        {problemsFor(problems, null).map((message) => (
          <p class="crossword-problem" key={message}>
            {message}
          </p>
        ))}
        <p class="form-status" role="status">
          {status}
        </p>
        <div class="sheet-actions">
          <button data-hint="Checks every line against the rules and saves the board to this game" class="button button-solid" type="button" disabled={busy || !ready || problems.length > 0 || detail.game.closedAt !== null} onClick={() => void save()}>
            Save the board
          </button>
          <button data-hint="Empties all eight lines" class="button" type="button" onClick={() => setLines(BLANK_LINES)}>
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}

function Boards({ detail, onRemoved }: { detail: CrosswordGameDetail; onRemoved: () => void }) {
  if (detail.boards.length === 0) return <p class="empty">No boards yet. Play one to start the wall.</p>;
  return (
    <div class="crossword-gallery">
      {detail.boards.map((board) => (
        <figure class="crossword-gallery-item" key={board.id}>
          <CrosswordBoard lines={board.lines} size="small" label={board.lines.map((line) => line.text).join(' / ')} />
          <figcaption>
            <span>{board.player === '' ? 'No name given' : board.player}</span>
            <span class="basis">{centralDate(board.addedAt)}</span>
            <ConfirmButton
              label="Remove"
              confirmLabel="Confirm removal"
              describes={`the board saved ${centralDate(board.addedAt)}`}
              onConfirm={() => void api('DELETE', `/api/crossword/boards/${board.id}`).then((result) => result.ok && onRemoved())}
            />
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

function RulesForm({ detail, onSaved }: { detail: CrosswordGameDetail | null; onSaved: (detail: CrosswordGameDetail) => void }) {
  const [title, setTitle] = useState(detail?.game.title ?? '');
  const [theme, setTheme] = useState(detail?.game.theme ?? '');
  const [rules, setRules] = useState<CrosswordRules>(detail?.game.rules ?? OPEN_RULES);
  const [status, setStatus] = useState('');
  const change = <K extends keyof CrosswordRules>(key: K, value: CrosswordRules[K]): void => setRules((current) => ({ ...current, [key]: value }));
  const number = (value: string): number | null => (value === '' ? null : Number(value));

  async function save(closed: boolean): Promise<void> {
    const problem = ruleProblem(rules, title);
    if (problem !== '') return setStatus(problem);
    const result =
      detail === null
        ? await api<CrosswordGameDetail>('POST', '/api/crossword/games', { title, theme, rules })
        : await api<CrosswordGameDetail>('PATCH', `/api/crossword/games/${detail.game.id}`, { title, theme, rules, closed });
    if (!result.ok || result.data === null) return setStatus(result.status === 409 ? `There are already ${LIMITS.crosswordGames} games.` : 'This was not saved. Try again.');
    setStatus('Saved.');
    onSaved(result.data);
  }

  const select = (key: 'maxLetters' | 'minWords' | 'maxWords', label: string, choices: Array<number | null>) => (
    <div class="field">
      <label for={`crossword-${key}`}>{label}</label>
      <select id={`crossword-${key}`} value={rules[key] === null ? '' : String(rules[key])} onChange={(chosen) => change(key, number(chosen.currentTarget.value))}>
        {choices.map((choice) => (
          <option key={String(choice)} value={choice === null ? '' : String(choice)}>
            {choiceText(choice)}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <form
      class="crossword-rules"
      onSubmit={(submitted) => {
        submitted.preventDefault();
        void save(detail?.game.closedAt != null);
      }}
    >
      <div class="field">
        <label for="crossword-title">Name of the game</label>
        <input id="crossword-title" type="text" maxLength={LIMITS.title} value={title} onInput={(typed) => setTitle(typed.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="crossword-theme">Theme, shown above the board (optional)</label>
        <input id="crossword-theme" type="text" maxLength={LIMITS.crosswordTheme} value={theme} onInput={(typed) => setTheme(typed.currentTarget.value)} />
      </div>
      <div class="field-row">
        {select('maxLetters', 'Most letters on a line', LETTER_CHOICES)}
        {select('minWords', 'Fewest words on a line', WORD_CHOICES)}
        {select('maxWords', 'Most words on a line', WORD_CHOICES)}
      </div>
      <label class="item-check">
        <input type="checkbox" checked={rules.noRepeatWords} onChange={(changed) => change('noRepeatWords', changed.currentTarget.checked)} />
        No word used twice on the board
      </label>
      <label class="item-check">
        <input type="checkbox" checked={rules.noRepeatLetters} onChange={(changed) => change('noRepeatLetters', changed.currentTarget.checked)} />
        No word uses the same letter twice
      </label>
      <div class="field">
        <label for="crossword-rhyme">Poem or song hook</label>
        <select id="crossword-rhyme" value={rules.rhyme} onChange={(chosen) => change('rhyme', chosen.currentTarget.value as RhymeScheme)}>
          {RHYME_SCHEMES.map((scheme) => (
            <option key={scheme} value={scheme}>
              {RHYME_LABEL[scheme]}
            </option>
          ))}
        </select>
      </div>
      <p class="basis">Every game blocks profanity and sexual words, in names too. Rhymes are checked against a pronunciation dictionary of about 117,000 words.</p>
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="sheet-actions">
        <button data-hint={detail === null ? 'Starts a new game with these rules' : 'Saves the name, theme and rules. Boards already saved stay'} class="button button-solid" type="submit">
          {detail === null ? 'Start this game' : 'Save the rules'}
        </button>
        {detail !== null && (
          <button data-hint={detail.game.closedAt === null ? 'Stops new boards. The boards and the wall stay' : 'Lets new boards be added again'} class="button" type="button" onClick={() => void save(detail.game.closedAt === null)}>
            {detail.game.closedAt === null ? 'Close this game' : 'Reopen this game'}
          </button>
        )}
      </div>
    </form>
  );
}

export function CrosswordGame({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [games, setGames] = useState<CrosswordGames | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [detail, setDetail] = useState<CrosswordGameDetail | null>(null);
  const [tab, setTab] = useState<Tab>('write');
  const [draft, setDraft] = useState<CrosswordLine[]>(BLANK_LINES);

  const loadGames = (pick?: number): void => {
    void api<CrosswordGames>('GET', '/api/crossword').then((result) => {
      if (result.data === null) return;
      setGames(result.data);
      setChosen((current) => pick ?? current ?? result.data!.games[0]?.id ?? null);
    });
  };
  const loadGame = (id: number): void => {
    void api<CrosswordGameDetail>('GET', `/api/crossword/games/${id}`).then((result) => setDetail(result.data));
  };

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (open && !element.open) {
      element.showModal();
      loadGames();
    }
    if (!open && element.open) element.close();
  }, [open]);

  useEffect(() => {
    if (chosen !== null && open) loadGame(chosen);
  }, [chosen, open]);

  const saved = (next: CrosswordGameDetail): void => {
    setDetail(next);
    loadGames(next.game.id);
  };
  const summary = detail === null ? [] : rulesSummary(detail.game.rules);
  const tabs: Array<[Tab, string]> = [
    ['write', 'Write one for me'],
    ['play', 'Write my own'],
    ['boards', `Boards (${detail?.boards.length ?? 0})`],
    ['rules', 'Rules'],
    ['new', 'New game'],
  ];

  return (
    <dialog class="sheet crossword-sheet" ref={dialog} aria-labelledby="crossword-title-heading" onClose={onClose}>
      {open && (
        <div class="sheet-body">
          <div class="crossword-head">
            <h2 id="crossword-title-heading">The crossword</h2>
            <button data-hint="Closes the crossword" class="button button-small" type="button" onClick={onClose}>
              Close
            </button>
          </div>
          {games !== null && games.games.length > 0 && (
            <div class="field crossword-pick">
              <label for="crossword-game">Game</label>
              <select id="crossword-game" value={chosen === null ? '' : String(chosen)} onChange={(picked) => setChosen(Number(picked.currentTarget.value))}>
                {games.games.map((game) => (
                  <option key={game.id} value={String(game.id)}>
                    {game.title}
                    {game.closedAt === null ? '' : ' (closed)'}
                  </option>
                ))}
              </select>
            </div>
          )}
          {detail !== null && (
            <div class="crossword-brief">
              {detail.game.theme !== '' && <p class="crossword-theme">{detail.game.theme}</p>}
              <ul class="crossword-rule-list">
                {(summary.length === 0 ? ['No rules beyond HIPOINTE and clean language'] : summary).map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
              <a class="button button-small" href={WALL_PATH(detail.game.id)} target="_blank" rel="noopener" data-hint="Opens this game's boards full screen, one after another, for a screen in the store">
                Open the wall
              </a>
            </div>
          )}
          <div class="views crossword-tabs" role="group" aria-label="Part of the crossword">
            {tabs.map(([id, label]) => (
              <button key={id} type="button" class="view-link" aria-pressed={tab === id} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>
          {tab === 'new' ? (
            <RulesForm
              key="new"
              detail={null}
              onSaved={(next) => {
                saved(next);
                setTab('play');
              }}
            />
          ) : detail === null ? (
            <p class="empty">Loading the game.</p>
          ) : tab === 'write' ? (
            <CrosswordWriter
              key={`write-${detail.game.id}`}
              detail={detail}
              onSaved={setDetail}
              onEdit={(lines) => {
                setDraft(lines);
                setTab('play');
              }}
            />
          ) : tab === 'play' ? (
            <Play key={detail.game.id} detail={detail} start={draft} onSaved={saved} />
          ) : tab === 'boards' ? (
            <Boards detail={detail} onRemoved={() => loadGame(detail.game.id)} />
          ) : (
            <RulesForm key={`rules-${detail.game.id}`} detail={detail} onSaved={saved} />
          )}
        </div>
      )}
    </dialog>
  );
}
