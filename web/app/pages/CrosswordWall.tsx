import { useEffect, useState } from 'preact/hooks';
import type { CrosswordGameDetail } from '../../../src/shared/api';
import { rulesSummary } from '../../../src/shared/crossword';
import { api } from '../api';
import { WALL_SECONDS, wallBoard } from '../crossword-game';
import { centralDate } from '../../shared/central-time';
import { CrosswordBoard } from '../parts/CrosswordBoard';
import { Link } from '../router';

export function CrosswordWall({ id }: { id: number }) {
  const [detail, setDetail] = useState<CrosswordGameDetail | null | undefined>(undefined);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const load = (): void => void api<CrosswordGameDetail>('GET', `/api/crossword/games/${id}`).then((result) => setDetail(result.data));
    load();
    const refresh = setInterval(load, 60000);
    const turn = setInterval(() => setTick((current) => current + 1), WALL_SECONDS * 1000);
    return () => {
      clearInterval(refresh);
      clearInterval(turn);
    };
  }, [id]);

  if (detail === undefined) return <main class="crossword-wall"><p class="empty">Loading the wall.</p></main>;
  if (detail === null)
    return (
      <main class="crossword-wall">
        <p class="empty">
          This game was not found. <Link href="/hi-pointe">Go to the Hi-Pointe page</Link>
        </p>
      </main>
    );
  const board = wallBoard(detail.boards, tick);
  const rules = rulesSummary(detail.game.rules);
  return (
    <main class="crossword-wall">
      <header class="crossword-wall-head">
        <h1>{detail.game.theme === '' ? detail.game.title : detail.game.theme}</h1>
        {rules.length > 0 && <p>{rules.join('. ')}.</p>}
      </header>
      {board === null ? (
        <p class="empty">No boards yet.</p>
      ) : (
        <figure class="crossword-wall-board" key={board.id}>
          <CrosswordBoard lines={board.lines} size="large" label={board.lines.map((line) => line.text).join(' / ')} />
          <figcaption>
            {board.player === '' ? '' : `${board.player}. `}
            {centralDate(board.addedAt)}. Board {detail.boards.indexOf(board) + 1} of {detail.boards.length}.
          </figcaption>
        </figure>
      )}
    </main>
  );
}
