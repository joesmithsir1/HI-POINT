import { useEffect, useRef, useState } from 'preact/hooks';
import type { ReviewMonth } from '../../../src/shared/api';
import { monthNumber, nearestIndex, niceTicks } from '../chart-scale';
import { monthYear } from '../dates';
import { count } from '../format';

const HEIGHT = 220;
const PAD = { top: 16, right: 58, bottom: 30, left: 50 };

export function ReviewChart({ months, label }: { months: ReviewMonth[]; label: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const element = frame.current;
    if (element === null) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    setWidth(element.clientWidth);
    return () => observer.disconnect();
  }, []);

  const first = monthNumber(months[0]!.month);
  const last = monthNumber(months.at(-1)!.month);
  const ticks = niceTicks(Math.max(...months.map((month) => month.reviewsToDate)));
  const top = ticks.at(-1)!;
  const plotWidth = Math.max(40, width - PAD.left - PAD.right);
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (month: string): number => PAD.left + (last === first ? plotWidth / 2 : ((monthNumber(month) - first) / (last - first)) * plotWidth);
  const y = (value: number): number => PAD.top + plotHeight - (value / top) * plotHeight;
  const xs = months.map((month) => x(month.month));
  const line = months.map((month, index) => `${index === 0 ? 'M' : 'L'}${xs[index]!.toFixed(1)} ${y(month.reviewsToDate).toFixed(1)}`).join(' ');
  const area = `${line} L${xs.at(-1)!.toFixed(1)} ${y(0)} L${xs[0]!.toFixed(1)} ${y(0)} Z`;
  const years: number[] = [];
  for (let month = first; month <= last; month += 1) if (month % 12 === 0) years.push(month);
  const end = months.at(-1)!;
  const shown = active === null ? null : months[active]!;

  function track(event: PointerEvent): void {
    const bounds = frame.current?.getBoundingClientRect();
    if (bounds === undefined) return;
    setActive(nearestIndex(xs, event.clientX - bounds.left));
  }

  function step(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const from = active ?? months.length - 1;
    setActive(Math.min(months.length - 1, Math.max(0, from + (event.key === 'ArrowRight' ? 1 : -1))));
  }

  return (
    <div
      class="chart"
      ref={frame}
      tabIndex={0}
      role="img"
      aria-label={`${label} Left and right arrow keys read each month.`}
      onPointerMove={track}
      onPointerDown={track}
      onPointerLeave={() => setActive(null)}
      onKeyDown={step}
      onBlur={() => setActive(null)}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} aria-hidden="true" focusable="false">
          {ticks.map((tick) => (
            <g key={tick}>
              <line class="chart-grid" x1={PAD.left} x2={PAD.left + plotWidth} y1={y(tick)} y2={y(tick)} />
              <text class="chart-tick" x={PAD.left - 10} y={y(tick)} text-anchor="end" dominant-baseline="middle">
                {count(tick)}
              </text>
            </g>
          ))}
          {years.map((month) => {
            const position = PAD.left + ((month - first) / Math.max(1, last - first)) * plotWidth;
            return (
              <g key={month}>
                <line class="chart-grid" x1={position} x2={position} y1={PAD.top} y2={PAD.top + plotHeight + 5} />
                <text class="chart-tick" x={position} y={HEIGHT - 8} text-anchor="middle">
                  {month / 12}
                </text>
              </g>
            );
          })}
          <path class="chart-area" d={area} />
          <path class="chart-line" d={line} />
          <circle class="chart-end" cx={xs.at(-1)} cy={y(end.reviewsToDate)} r="4" />
          <text class="chart-end-label" x={xs.at(-1)! + 10} y={y(end.reviewsToDate)} dominant-baseline="middle">
            {count(end.reviewsToDate)}
          </text>
          {shown !== null && active !== null && (
            <g>
              <line class="chart-crosshair" x1={xs[active]} x2={xs[active]} y1={PAD.top} y2={PAD.top + plotHeight} />
              <circle class="chart-point" cx={xs[active]} cy={y(shown.reviewsToDate)} r="5" />
            </g>
          )}
        </svg>
      )}
      {shown !== null && active !== null && (
        <div class={`chart-tip${xs[active]! > width / 2 ? ' is-left' : ''}`} style={{ left: `${xs[active]}px` }} role="status">
          <p class="chart-tip-value">{count(shown.reviewsToDate)} reviews to date</p>
          <p>Average rating to date {shown.ratingToDate.toFixed(2)}</p>
          <p class="chart-tip-label">{monthYear(shown.month)}</p>
        </div>
      )}
    </div>
  );
}
