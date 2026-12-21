import type { Sport } from '../../../src/shared/api';

const SHAPES: Record<Sport, string[]> = {
  baseball: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M6.2 5.2c2.6 3.6 2.6 10 0 13.6', 'M17.8 5.2c-2.6 3.6-2.6 10 0 13.6'],
  hockey: ['M4 9c0-1.9 3.6-3.5 8-3.5s8 1.6 8 3.5s-3.6 3.5-8 3.5s-8-1.6-8-3.5z', 'M4 9v6c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5V9'],
  soccer: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 8.2l3.6 2.6l-1.4 4.2H9.8l-1.4-4.2z', 'M12 8.2V3M15.6 10.8l4.8-1.6M14.2 15l3.1 4.2M9.8 15l-3.1 4.2M8.4 10.8L3.6 9.2'],
};

export function TeamSymbol({ sport, home, size = 'small' }: { sport: Sport; home?: boolean; size?: 'small' | 'large' }) {
  const side = home === undefined ? '' : home ? ' is-home' : ' is-away';
  return (
    <span class={`team-symbol team-symbol-${size}${side}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
        {SHAPES[sport].map((shape) => (
          <path key={shape} d={shape} />
        ))}
      </svg>
    </span>
  );
}
