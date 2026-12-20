const WORDING = {
  contest: 'Technically the highest Pointe in St. Louis. It\u2019s not a contest. Enjoy the view.',
  'show-me': 'Show me? Fine. Point made. Come see it. Not a photo, the real thing.',
} as const;

export type CrosswordName = keyof typeof WORDING;

export function Crossword({ name }: { name: CrosswordName }) {
  return (
    <span class={`crossword crossword-${name}`} role="img" aria-label={WORDING[name]}>
      <span class="crossword-ink" />
      <span class="crossword-letters" />
    </span>
  );
}
