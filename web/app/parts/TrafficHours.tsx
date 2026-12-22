import { useState } from 'preact/hooks';
import type { TrafficCounter } from '../../../src/shared/api';
import { longDate } from '../dates';
import { count } from '../format';
import { DAY_CHOICES, DIRECTIONS, WEEKDAY_NAMES, chartPoints, dailyByWeekday, hourName, hourly, peaks, rushHours, type DayChoice } from '../traffic-hours';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

const WIDTH = 480;
const HEIGHT = 190;
const RUSH_SHARE = 0.9;
const TICKS = [0, 3, 6, 9, 12, 15, 18, 21];

function tickName(hour: number): string {
  return hour === 0 ? '12 AM' : hour === 12 ? 'Noon' : `${hour % 12} ${hour < 12 ? 'AM' : 'PM'}`;
}

export function TrafficHours({ counter, path }: { counter: TrafficCounter; path: string }) {
  const [choice, setChoice] = useState<DayChoice>('weekdays');
  const [hover, setHover] = useState<number | null>(null);
  const series = DIRECTIONS.map((direction) => ({ direction, data: hourly(counter.rows, direction, choice) }));
  const east = series[0]!.data;
  const west = series[1]!.data;
  if (east === null || west === null) return null;
  const top = Math.ceil(Math.max(...east.hours, ...west.hours) / 1000) * 1000;
  const both = east.hours.map((value, hour) => value + west.hours[hour]!);
  const rush = rushHours(both, RUSH_SHARE);
  const peakEast = peaks(east.hours);
  const peakWest = peaks(west.hours);
  const dayWord = choice === 'weekdays' ? 'weekdays' : `${WEEKDAY_NAMES[choice - 1]}s`;
  const weekday = hourly(counter.rows, 'Eastbound', 'weekdays')!;
  const weekdayPeaks = peaks(weekday.hours);
  const days = dailyByWeekday(counter.rows);
  const busiestDay = Math.max(...days.map((day) => day.vehicles));
  const basis = `${counter.source}. Stations ${counter.stations}, ${counter.road} ${counter.place}, ${counter.milesFromStore} miles west of the store in a straight line. ${counter.days} days from ${longDate(counter.firstDay)} to ${longDate(counter.lastDay)}${counter.monthsMissing === '' ? '' : `; ${counter.monthsMissing} is not in the files`}. Holidays are included.`;
  const shown = hover ?? peakEast.morning;

  return (
    <section class="plate plate-marked traffic-plate traffic-hours" aria-labelledby="traffic-hours-title">
      <header class="section-plate-head">
        <div>
          <h2 id="traffic-hours-title">When {counter.road} is busiest, by hour</h2>
          <p class="basis">
            Vehicles in each hour on an average {choice === 'weekdays' ? 'weekday' : WEEKDAY_NAMES[choice - 1]}, from the federal counter nearest the store. It is on {counter.road} {counter.place}, not at the Skinker interchange; it shows when this stretch of {counter.road} carries the most traffic.
          </p>
        </div>
        <PinButton
          item={{
            itemKey: 'traffic:busiest-hours',
            title: `${counter.road} busiest weekday hours, eastbound: ${hourName(weekdayPeaks.morning)} and ${hourName(weekdayPeaks.afternoon)}`,
            detail: `${count(weekday.hours[weekdayPeaks.morning]!)} and ${count(weekday.hours[weekdayPeaks.afternoon]!)} vehicles on an average weekday. ${counter.road} ${counter.place}, ${counter.milesFromStore} miles west of the store. 2025.`,
            path,
          }}
        />
      </header>
      <dl class="fact-tiles traffic-tiles traffic-peaks">
        {[
          ['Eastbound, busiest morning hour', peakEast.morning, east.hours],
          ['Eastbound, busiest afternoon hour', peakEast.afternoon, east.hours],
          ['Westbound, busiest morning hour', peakWest.morning, west.hours],
          ['Westbound, busiest afternoon hour', peakWest.afternoon, west.hours],
        ].map(([name, hour, hours]) => (
          <div key={name as string}>
            <dt>{name as string}</dt>
            <dd>{hourName(hour as number)}</dd>
            <dd class="traffic-peak-count">{count((hours as number[])[hour as number]!)} vehicles</dd>
          </div>
        ))}
      </dl>
      <div class="views traffic-days" role="group" aria-label="Days to show">
        {DAY_CHOICES.map(([value, name]) => (
          <button key={String(value)} type="button" class="view-link" aria-pressed={choice === value} onClick={() => setChoice(value)}>
            {name}
          </button>
        ))}
      </div>
      <p class="traffic-readout" aria-live="polite">
        <strong>{hourName(shown)}</strong>
        <span class="traffic-key traffic-key-east">Eastbound {count(east.hours[shown]!)}</span>
        <span class="traffic-key traffic-key-west">Westbound {count(west.hours[shown]!)}</span>
      </p>
      <div class="traffic-chart">
        <svg viewBox={`-44 -12 ${WIDTH + 82} ${HEIGHT + 40}`} role="img" aria-label={`Vehicles by hour on ${dayWord}, eastbound and westbound. Busiest eastbound hours: ${hourName(peakEast.morning)} and ${hourName(peakEast.afternoon)}.`} onMouseLeave={() => setHover(null)}>
          {rush.map((hour) => (
            <rect key={`rush-${hour}`} class="traffic-rush" x={(hour / 24) * WIDTH} y={0} width={WIDTH / 24} height={HEIGHT} />
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((share) => (
            <g key={share}>
              <line class="traffic-grid" x1={0} x2={WIDTH} y1={HEIGHT - share * HEIGHT} y2={HEIGHT - share * HEIGHT} />
              <text class="traffic-axis" x={-8} y={HEIGHT - share * HEIGHT + 4} text-anchor="end">
                {count(Math.round(top * share))}
              </text>
            </g>
          ))}
          {TICKS.map((hour) => (
            <text key={hour} class="traffic-axis" x={(hour / 24) * WIDTH} y={HEIGHT + 20}>
              {tickName(hour)}
            </text>
          ))}
          {hover !== null && <line class="traffic-cross" x1={((hover + 0.5) / 24) * WIDTH} x2={((hover + 0.5) / 24) * WIDTH} y1={0} y2={HEIGHT} />}
          <polyline class="traffic-line traffic-line-east" points={chartPoints(east.hours, top, WIDTH, HEIGHT)} />
          <polyline class="traffic-line traffic-line-west" points={chartPoints(west.hours, top, WIDTH, HEIGHT)} />
          {[peakEast.morning, peakEast.afternoon].map((hour) => (
            <circle key={`peak-${hour}`} class="traffic-peak" cx={((hour + 0.5) / 24) * WIDTH} cy={HEIGHT - (east.hours[hour]! / top) * HEIGHT} r={5} />
          ))}
          <text class="traffic-end traffic-end-east" x={WIDTH + 4} y={HEIGHT - (east.hours[23]! / top) * HEIGHT - 4}>
            East
          </text>
          <text class="traffic-end traffic-end-west" x={WIDTH + 4} y={HEIGHT - (west.hours[23]! / top) * HEIGHT + 12}>
            West
          </text>
          {east.hours.map((_, hour) => (
            <rect key={`hit-${hour}`} class="traffic-hit" x={(hour / 24) * WIDTH} y={0} width={WIDTH / 24} height={HEIGHT} onMouseEnter={() => setHover(hour)} onClick={() => setHover(hour)} />
          ))}
        </svg>
      </div>
      <p class="basis">
        Shaded hours carry at least {Math.round(RUSH_SHARE * 100)}% of the busiest hour, both directions together. Pink dots mark the busiest eastbound hour in the morning and in the afternoon. Each figure is the
        average over {count(east.days)} {dayWord}.
      </p>
      <h3 class="traffic-week-title">Vehicles a day by day of the week, both directions</h3>
      <div class="traffic-week">
        {days.map((day) => (
          <div class="traffic-week-day" key={day.weekday}>
            <span class="traffic-week-bar" aria-hidden="true">
              <span style={{ height: `${Math.round((day.vehicles / busiestDay) * 100)}%` }} />
            </span>
            <span class="traffic-week-value">{count(day.vehicles)}</span>
            <span class="traffic-week-name">{day.name.slice(0, 3)}</span>
          </div>
        ))}
      </div>
      <Exportable title={`${counter.road} vehicles by hour, ${dayWord}, 2025`} note={basis}>
        <details class="company-more traffic-hour-table">
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            The figures by hour, {dayWord}
          </summary>
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">Hour</th>
                <th scope="col">Eastbound vehicles</th>
                <th scope="col">Westbound vehicles</th>
                <th scope="col">Both directions</th>
              </tr>
            </thead>
            <tbody>
              {east.hours.map((value, hour) => (
                <tr key={hour} class={rush.includes(hour) ? 'is-home' : undefined}>
                  <th scope="row">{hourName(hour)}</th>
                  <td>{count(value)}</td>
                  <td>{count(west.hours[hour]!)}</td>
                  <td>{count(both[hour]!)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </Exportable>
      <p class="basis">{basis}</p>
    </section>
  );
}
