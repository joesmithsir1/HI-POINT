import type { SkyState } from '../../../src/shared/weather';

const CLOUD = 'M12 32h22a7 7 0 0 0 1-13.9A10.5 10.5 0 0 0 15 17a7.6 7.6 0 0 0-3 15Z';
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

function Sun({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g class="sky-sun">
      <circle cx={x} cy={y} r={r} />
      {RAYS.map((turn) => (
        <line key={turn} x1={x} y1={y - r - 3} x2={x} y2={y - r - 6.5} transform={`rotate(${turn} ${x} ${y})`} />
      ))}
    </g>
  );
}

export function SkyIcon({ sky }: { sky: SkyState }) {
  const { words, falling, haze } = sky;
  const clear = falling === null && !haze && /sunny|clear|hot/.test(words);
  const partly = falling === null && !haze && /partly|mostly sunny|mostly clear/.test(words);
  return (
    <svg class="sky-icon" viewBox="0 0 48 48" aria-hidden="true">
      {clear && !partly && <Sun x={24} y={24} r={9} />}
      {partly && <Sun x={31} y={15} r={6} />}
      {(!clear || partly) && <path class="sky-cloud" d={CLOUD} transform={partly ? 'translate(0 4)' : undefined} />}
      {(falling === 'rain' || falling === 'storm') && [15, 23, 31].map((x) => <line key={x} class="sky-drop" x1={x} y1={36} x2={x - 3} y2={43} />)}
      {falling === 'storm' && <path class="sky-bolt" d="M26 28l-5 8h5l-3 8" />}
      {(falling === 'snow' || falling === 'ice') && [15, 24, 33].map((x, index) => <circle key={x} class="sky-flake" cx={x} cy={index === 1 ? 42 : 38} r={1.7} />)}
      {haze && [37, 42].map((y) => <line key={y} class="sky-drop" x1={11} y1={y} x2={37} y2={y} />)}
    </svg>
  );
}
