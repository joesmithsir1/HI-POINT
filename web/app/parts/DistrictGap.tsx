import { useState } from 'preact/hooks';
import type { Market } from '../../../src/shared/api';
import { dollars, roughly } from '../customer-groups';
import { useCustomerGroups } from '../customer-groups-store';
import { monthYear } from '../dates';
import { districtGap, positionOf, type Goal } from '../district-gap';
import { count } from '../format';
import { largeMoney } from '../market/figures';
import { changeStoreSales, useStoreSales } from '../store-sales-store';
import { ConfirmButton } from './ConfirmButton';
import { Exportable } from './Exportable';
import { Kind } from './GroupParts';
import { PinButton } from './PinButton';

const MONTHS_A_YEAR = 12;
const ORDER = ['', 'lowest', 'second lowest', 'third lowest'];

const moved = (change: number): string => `${change < 0 ? 'fell' : 'grew'} ${Math.abs(Math.round(change * 100))}%`;

function SalesEntry() {
  const sales = useStoreSales();
  const [month, setMonth] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState('');
  async function save(event: Event): Promise<void> {
    event.preventDefault();
    const dollars = Number(amount.replace(/[$,\s]/g, ''));
    if (!/^\d{4}-\d{2}$/.test(month) || !(dollars > 0)) return setStatus('Choose a month and type the sales in dollars.');
    if (!(await changeStoreSales('POST', '', { month, dollars }))) return setStatus('This was not saved. Choose a month that has ended and try again.');
    setAmount('');
    setStatus(`${monthYear(month)} is saved.`);
  }
  return (
    <div class="gap-entry">
      <h3>Hi-Pointe’s real sales</h3>
      <p class="basis">Everyone who can sign in to this site can see these. Sales before tax. Twelve months gives the truest figure.</p>
      <form onSubmit={(event) => void save(event)}>
        <div class="field">
          <label for="gap-month">Month</label>
          <input id="gap-month" type="month" value={month} onInput={(event) => setMonth(event.currentTarget.value)} />
        </div>
        <div class="field">
          <label for="gap-amount">Sales in dollars</label>
          <input id="gap-amount" type="text" inputMode="decimal" autocomplete="off" value={amount} onInput={(event) => setAmount(event.currentTarget.value)} />
        </div>
        <button type="submit" class="button" data-hint="Saves this month and updates every figure that uses Hi-Pointe’s sales">
          Save
        </button>
      </form>
      <p class="form-status" role="status">
        {status}
      </p>
      {sales !== null && sales.length > 0 && (
        <ul class="gap-months">
          {sales.map((row) => (
            <li key={row.month}>
              <span>{monthYear(row.month)}</span>
              <strong>${count(row.dollars)}</strong>
              <ConfirmButton label="Remove" confirmLabel="Confirm" describes={monthYear(row.month)} onConfirm={() => void changeStoreSales('DELETE', `/${row.month}`)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function GoalRow({ goal, visit }: { goal: Goal; visit: number }) {
  return (
    <li>
      <h3>{goal.name}</h3>
      {goal.added <= 0 ? (
        <p class="gap-added">Already there</p>
      ) : (
        <>
          <p class="gap-added">
            {roughly(goal.added)} <span>more a year</span>
          </p>
          <p>
            {Math.round(goal.growth * 100)}% growth. {roughly(goal.added / MONTHS_A_YEAR)} a month, or about {count(Math.max(1, Math.round(goal.visits)))} more visits a day at ${Math.round(visit)} each.
          </p>
        </>
      )}
    </li>
  );
}

export function DistrictGap({ market, path }: { market: Market; path: string }) {
  const sales = useStoreSales();
  const { groups } = useCustomerGroups();
  if (sales === null || groups === null) return null;
  const visit = (groups.figures.womenVisitDollars! + groups.figures.menVisitDollars!) / 2;
  const position = positionOf(sales);
  const gap = districtGap(market, position, visit);
  if (gap === null) return null;
  const entered = position.months > 0;
  const rows = [
    { name: 'Hi-Pointe', yearly: position.yearly, look: entered ? 'is-us' : 'is-us is-guess' },
    { name: `${gap.district} average`, yearly: gap.average, look: '' },
    { name: 'Missouri average', yearly: gap.stateAverage, look: '' },
  ];
  const most = Math.max(...rows.map((row) => row.yearly));
  const rank = ORDER[gap.place] === undefined ? '' : `, the ${ORDER[gap.place]} of Missouri’s ${gap.districts} districts`;
  const title = `The average dispensary in ${gap.district} sells ${largeMoney(gap.average)} a year${rank}`;
  const shortText =
    gap.short > 0
      ? `Missouri’s districts are drawn to hold the same number of people, so an even share of the state’s sales is ${largeMoney(gap.even)}. ${gap.district} sold ${largeMoney(gap.sales)} in ${gap.year}, ${largeMoney(gap.short)} less.`
      : `${gap.district} sold ${largeMoney(gap.sales)} in ${gap.year}, which is ${largeMoney(-gap.short)} more than an even share of the state’s sales.`;
  return (
    <div class="gap">
      <header class="section-plate-head">
        <div>
          <h2>{title}</h2>
          <p class="gap-text">
            {shortText} Its sales {moved(gap.change)} in {gap.year}, {gap.change < 0 !== gap.stateChange < 0 ? 'while' : 'and'} Missouri’s {moved(gap.stateChange)}.
          </p>
        </div>
        <PinButton item={{ itemKey: `market:gap:${gap.year}`, title, detail: shortText, path }} />
      </header>
      <Exportable
        title={`Sales a year: Hi-Pointe, ${gap.district} and Missouri`}
        note={`District and state averages are for ${gap.year}.`}
        rows={async () => ({
          headers: ['', 'Sales a year', 'Sales a month', 'More than Hi-Pointe, a year', 'Growth to reach it'],
          rows: rows.map((row) => [row.name, largeMoney(row.yearly), dollars(row.yearly / MONTHS_A_YEAR), ...(row.name === 'Hi-Pointe' ? ['', ''] : [roughly(Math.max(0, row.yearly - position.yearly)), `${Math.max(0, Math.round((row.yearly / position.yearly - 1) * 100))}%`])]),
        })}
      >
        <ul class="gap-bars">
          {rows.map((row) => (
            <li key={row.name} class={row.look}>
              <span class="gap-name">{row.name}</span>
              <span class="gap-track">
                <span style={{ width: `${(row.yearly / most) * 100}%` }} />
              </span>
              <strong>{largeMoney(row.yearly)}</strong>
              <span class="gap-month">{dollars(Math.round(row.yearly / MONTHS_A_YEAR / 1000) * 1000)} a month</span>
            </li>
          ))}
        </ul>
      </Exportable>
      <p class="basis">
        <Kind measured={entered} />{' '}
        {entered
          ? `Hi-Pointe’s figure is a year at the pace of the last ${position.months === 1 ? 'month' : `${position.months} months`} entered here, through ${monthYear(position.latest!)}.`
          : `Hi-Pointe’s figure is set at ${dollars(position.yearly / MONTHS_A_YEAR)} a month until its real sales are entered below. Then every figure here changes to match.`}
      </p>
      <ul class="gap-goals">
        {gap.goals.map((goal) => (
          <GoalRow key={goal.id} goal={goal} visit={visit} />
        ))}
      </ul>
      <a class="view-link" href="/best-targets">
        What could add sales, in Best targets
      </a>
      <SalesEntry />
    </div>
  );
}
