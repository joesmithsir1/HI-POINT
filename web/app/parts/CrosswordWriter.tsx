import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, type CrosswordGameDetail } from '../../../src/shared/api';
import type { CrosswordLine, CrosswordRules } from '../../../src/shared/crossword';
import { aiOn, problemText, providerLabel, useAiSettings, writeCrosswords } from '../ai-store';
import { api } from '../api';
import { ENDLESS_WALL } from '../crossword-game';
import { WRITER_KINDS, canWrite, remember, writeBoard, type WriterKind, type Written } from '../crossword-writer';
import { CrosswordBoard } from './CrosswordBoard';

const written = (lines: CrosswordLine[]): Written => ({ key: lines.map((line) => line.text).join(' / '), lines });

function byAi(theme: string): string {
  return theme === '' ? 'Written by AI' : `Written by AI: ${theme}`;
}

export function CrosswordWriter({ detail, onEdit, onSaved }: { detail: CrosswordGameDetail; onEdit: (lines: CrosswordLine[]) => void; onSaved: (detail: CrosswordGameDetail) => void }) {
  const rules: CrosswordRules = detail.game.rules;
  const rhyming = rules.rhyme === 'pairs';
  const seen = useRef<string[]>([]);
  const [kind, setKind] = useState<WriterKind>('any');
  const [board, setBoard] = useState<Written | null>(null);
  const [waiting, setWaiting] = useState<Written[]>([]);
  const [source, setSource] = useState('');
  const [theme, setTheme] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [savedKeys, setSavedKeys] = useState<string[]>([]);
  const ai = useAiSettings();
  const free = canWrite(rules);

  function show(next: Written | null): void {
    if (next !== null) seen.current = remember(seen.current, next.key);
    setBoard(next);
    setStatus('');
  }

  function write(from: WriterKind): void {
    setWaiting([]);
    setSource('');
    show(writeBoard(from, rules, seen.current));
  }

  useEffect(() => {
    if (free) write(kind);
  }, [detail.game.id]);

  async function ask(): Promise<void> {
    setBusy(true);
    setStatus('Writing. This can take up to a minute.');
    const subject = theme.trim();
    const result = await writeCrosswords(subject, rules);
    setBusy(false);
    if (!result.ok) return setStatus(problemText(result.problem, providerLabel(ai?.provider ?? null)));
    if (result.value.boards.length === 0) return setStatus('None of the boards it wrote crossed HIPOINTE cleanly. Try again or change the theme.');
    const [first, ...rest] = result.value.boards.map(written);
    setSource(byAi(subject));
    setWaiting(rest);
    show(first!);
  }

  async function save(): Promise<void> {
    if (board === null) return;
    setBusy(true);
    const result = await api<CrosswordGameDetail>('POST', `/api/crossword/games/${detail.game.id}/boards`, { lines: board.lines, player: '' });
    setBusy(false);
    if (!result.ok || result.data === null) return setStatus(result.status === 409 ? 'This game is closed or full. Reopen it under Rules to add boards.' : 'The board was not saved. Try again.');
    setSavedKeys((current) => [...current, board.key]);
    setStatus('Saved. It is now on the wall and under Boards.');
    onSaved(result.data);
  }

  const saved = board !== null && savedKeys.includes(board.key);

  return (
    <div class="crossword-writer">
      {free && !rhyming && (
        <div class="crossword-kinds" role="group" aria-label="What to write about">
          {WRITER_KINDS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              class="crossword-kind"
              aria-pressed={kind === entry.id && source === ''}
              onClick={() => {
                setKind(entry.id);
                write(entry.id);
              }}
            >
              {entry.label}
            </button>
          ))}
        </div>
      )}
      <div class="sheet-actions">
        {waiting.length > 0 ? (
          <button
            data-hint="Shows the next board the AI wrote"
            class="button button-solid"
            type="button"
            disabled={busy}
            onClick={() => {
              show(waiting[0]!);
              setWaiting(waiting.slice(1));
            }}
          >
            Next one ({waiting.length} left)
          </button>
        ) : (
          free && (
            <button data-hint="Writes a new board. It does not repeat any of the last 400" class="button button-solid" type="button" disabled={busy} onClick={() => write(kind)}>
              Write another
            </button>
          )
        )}
        {board !== null && (
          <>
            <button data-hint="Puts this board in the game, where it shows on the wall" class="button" type="button" disabled={busy || saved || detail.game.closedAt !== null} onClick={() => void save()}>
              {saved ? 'Saved' : 'Save the board'}
            </button>
            <button data-hint="Opens this board under Play so any line can be changed" class="button" type="button" disabled={busy} onClick={() => onEdit(board.lines)}>
              Change the words
            </button>
          </>
        )}
        <a class="button" href={ENDLESS_WALL} target="_blank" rel="noopener" data-hint="Opens a full screen that writes a new board every 15 seconds and never stops">
          Open the endless wall
        </a>
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      {board === null ? (
        <p class="empty">{free ? 'No board fits the rules of this game. Loosen a rule under Rules.' : 'This rhyme pattern needs AI mode. The free writer covers no rhyme and lines that rhyme in pairs.'}</p>
      ) : (
        <figure class="crossword-written" key={board.key}>
          <CrosswordBoard lines={board.lines} typed label={board.lines.map((line) => line.text).join(' / ')} />
          {source !== '' && <figcaption class="basis">{source}</figcaption>}
        </figure>
      )}
      {aiOn(ai) && (
        <form
          class="crossword-ask"
          onSubmit={(submitted) => {
            submitted.preventDefault();
            void ask();
          }}
        >
          <div class="field">
            <label for="crossword-ask-theme">Have AI write new ones about anything</label>
            <input id="crossword-ask-theme" type="text" maxLength={LIMITS.crosswordTheme} placeholder="Snow days, bad first dates, the Cardinals bullpen" value={theme} onInput={(typed) => setTheme(typed.currentTarget.value)} />
          </div>
          <button data-hint="Sends the theme to your AI provider, which charges your key for it. Every board is checked before it is shown" class="button" type="submit" disabled={busy}>
            {busy ? 'Writing' : 'Write with AI'}
          </button>
        </form>
      )}
    </div>
  );
}
