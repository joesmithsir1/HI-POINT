import { useState } from 'preact/hooks';
import { CrosswordGame } from './CrosswordGame';

export function Crossword() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        class="crossword"
        aria-label="Technically the highest Pointe in St. Louis. It\u2019s not a contest. But we win. Opens the crossword game"
        data-hint="Opens the crossword game: write your own lines across HIPOINTE"
        onClick={() => setOpen(true)}
      />
      <CrosswordGame open={open} onClose={() => setOpen(false)} />
    </>
  );
}
