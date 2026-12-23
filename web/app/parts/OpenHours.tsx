import { useState } from 'preact/hooks';
import type { StoreStanding } from '../../../src/shared/api';
import { WEEK } from '../../../src/shared/store-hours';
import { count } from '../format';
import { useHousePromotions } from '../house-promotions-store';
import { carsOn, FIRST_HOUR, hourFindings, LAST_HOUR, offersOn, openRows, timeOf } from '../open-hours';
import { useTraffic } from '../traffic-store';
import { Choices } from './Choices';
import { PinButton } from './PinButton';

const WIDE = (LAST_HOUR - FIRST_HOUR) * 60;
const at = (minute: number): number => (Math.max(0, Math.min(WIDE, minute - FIRST_HOUR * 60)) / WIDE) * 100;
const SHORT = 4 * 60;
const TICKS = [6, 9, 12, 15, 18, 21, 24];

function Span({ from, to, label, kind }: { from: number; to: number; label: string; kind: string }) {
  return (
    <span class={`run-span ${kind}${to - from < SHORT ? ' is-short' : ''}`} style={{ left: `${at(from)}%`, width: `${at(to) - at(from)}%` }} title={label}>
      <span>{`${timeOf(from)} to ${timeOf(to)}`}</span>
    </span>
  );
}

export function OpenHours({ standing, path }: { standing: StoreStanding[]; path: string }) {
  const [day, setDay] = useState('0');
  const { traffic } = useTraffic();
  const { report } = useHousePromotions();
  if (traffic === null || traffic.counter === null || report === null) return null;
  const weekday = Number(day);
  const cars = carsOn(traffic.counter.rows, weekday);
  const most = Math.max(...cars);
  const open = openRows(standing, weekday);
  const offers = offersOn(report.promotions, weekday);
  const findings = hourFindings(cars, open, offers, weekday, count);
  if (most === 0 || open.length === 0) return null;
  return (
    <section class="plate open-hours">
      <header class="section-plate-head">
        <div>
          <h2>When to run it</h2>
          <p class="basis">Vehicles on Highway 40 each hour, both directions, against the hours each store is open and the hours Hi-Pointe’s offers run.</p>
        </div>
        <PinButton item={{ itemKey: `open-hours:${day}`, title: `${WEEK[weekday]}: traffic, store hours and offers`, detail: findings.join(' '), path }} />
      </header>
      <Choices label="Day" id="open-hours-day" choices={WEEK.map((name, index) => ({ id: String(index), label: name }))} chosen={day} onChoose={setDay} />
      <div class="run-grid">
        <span class="run-name">Vehicles an hour</span>
        <div class="run-cars">
          {cars.slice(FIRST_HOUR, LAST_HOUR).map((value, index) => (
            <span key={index} class="run-car" title={`${timeOf((FIRST_HOUR + index) * 60)} to ${timeOf((FIRST_HOUR + index + 1) * 60)}: ${count(value)} vehicles`} style={{ height: `${(value / most) * 100}%` }} />
          ))}
        </div>
        {open.map((row) => (
          <div class="run-row" key={row.store}>
            <span class={`run-name${row.isHiPointe ? ' is-us' : ''}`}>{row.store}</span>
            <div class="run-line">
              <Span from={row.opens} to={row.closes} label={`${row.store}: ${timeOf(row.opens)} to ${timeOf(row.closes)}`} kind={row.isHiPointe ? 'is-us' : 'is-rival'} />
            </div>
          </div>
        ))}
        {offers.map((offer) => (
          <div class="run-row" key={offer.name}>
            <span class="run-name">{offer.name}</span>
            <div class="run-line">
              <Span from={offer.from} to={offer.to} label={`${offer.name}, ${offer.gives}: ${timeOf(offer.from)} to ${timeOf(offer.to)}`} kind="is-run-offer" />
            </div>
          </div>
        ))}
        <span class="run-name" />
        <div class="run-ticks" aria-hidden="true">
          {TICKS.map((hour) => (
            <span key={hour} style={{ left: `${at(hour * 60)}%` }}>
              {hour === LAST_HOUR ? '12 AM' : timeOf(hour * 60).replace(/^./, (letter) => letter.toUpperCase())}
            </span>
          ))}
        </div>
      </div>
      <ul class="plan-why run-findings">
        {findings.map((finding) => (
          <li key={finding}>{finding}</li>
        ))}
      </ul>
      <p class="basis">
        Counted on {traffic.counter.road}, {traffic.counter.milesFromStore} miles west of the store. {traffic.counter.source}.
      </p>
    </section>
  );
}
