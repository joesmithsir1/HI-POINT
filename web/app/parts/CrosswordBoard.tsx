import { CROSSING, layout, type CrosswordLine } from '../../../src/shared/crossword';
import { cellDelay } from '../crossword-writer';

const NARROWEST = 10;
const MIDDLE = 4;

export function CrosswordBoard({ lines, size = 'medium', typed = false, label }: { lines: CrosswordLine[]; size?: 'small' | 'medium' | 'large'; typed?: boolean; label: string }) {
  const shape = layout(lines);
  const placedNone = shape.rows.every((row) => row.cells.length === 0 || row.at < 0);
  const column = placedNone ? MIDDLE : shape.column;
  const rows = shape.rows;
  const width = Math.max(shape.width, column + 1, NARROWEST);
  return (
    <div class={`crossword-board crossword-board-${size}${typed ? ' crossword-board-typed' : ''}`} role="img" aria-label={label} style={{ gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))`, maxWidth: size === 'large' ? `calc((100vh - 230px) * ${width} / ${rows.length})` : undefined }}>
      {rows.flatMap((row, index) => {
        const empty = row.cells.length === 0 || row.at < 0;
        const cells = empty ? [CROSSING[index]!] : row.cells;
        const offset = empty ? column : row.offset;
        return cells.map((character, at) => {
          const crossing = empty || offset + at === column;
          const kind = empty ? 'crossword-cell crossword-cell-waiting' : character === ' ' ? 'crossword-cell crossword-cell-block' : `crossword-cell${crossing ? ' crossword-cell-crossing' : ''}`;
          return (
            <span key={`${index}-${at}`} class={kind} style={{ gridRow: index + 1, gridColumn: offset + at + 1, animationDelay: typed ? `${crossing ? index * 26 : cellDelay(lines, index, at)}ms` : undefined }}>
              {at === 0 && <span class="crossword-number">{index + 1}</span>}
              {character === ' ' ? '' : crossing ? character.toUpperCase() : character}
            </span>
          );
        });
      })}
    </div>
  );
}
