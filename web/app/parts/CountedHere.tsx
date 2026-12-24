import { useEffect, useState } from 'preact/hooks';
import type { CustomerCounts } from '../../../src/shared/api';
import { api } from '../api';
import { COUNT_PERIODS, inPeriod, outOf, summaryOf, weeksOf, type CountPeriod, type CountShare } from '../customer-counts';
import { count } from '../format';
import { longDate } from '../dates';
import { Choices } from './Choices';
import { Exportable } from './Exportable';
import { Part, Tile } from './GroupParts';
import { PinButton } from './PinButton';

function Bars({ rows }: { rows: CountShare[] }) {
  if (rows.length === 0) return <p class="empty">No answers yet.</p>;
  const most = Math.max(...rows.map((row) => row.share));
  return (
    <ul class="lean-list">
      {rows.map((row) => (
        <li key={row.label}>
          <span class="lean-name">{row.label}</span>
          <span class="lean-value">
            {Math.round(row.share)}% <span>{row.people === 1 ? '1 person' : `${count(row.people)} people`}</span>
          </span>
          <span class="lean-track">
            <span class="lean-fill is-plain" style={{ width: `${(row.share / most) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function CountedHere({ path }: { path: string }) {
  const [report, setReport] = useState<CustomerCounts | null>(null);
  const [failed, setFailed] = useState(false);
  const [period, setPeriod] = useState<CountPeriod>('30');

  useEffect(() => {
    void api<CustomerCounts>('GET', '/api/customer-counts').then((result) => {
      setFailed(!result.ok);
      setReport(result.data);
    });
  }, []);

  const open = (
    <a class="button button-solid" href="/count" data-hint="Opens the form the counter fills in, one person at a time">
      Open the counter form
    </a>
  );
  if (failed) return <p class="notice">The count did not load. Reload this page.</p>;
  if (report === null) return <p class="empty">Loading the count.</p>;
  const rows = inPeriod(report.counts, period, report.today);
  const found = summaryOf(rows);
  const weeks = weeksOf(report.counts, report.today);
  const most = Math.max(1, ...weeks.map((week) => week.people));
  return (
    <section class="plate counted-here">
      <header class="section-plate-head">
        <div>
          <h2>Counted at Hi-Pointe</h2>
          <p class="basis">What customers answered at the counter. No names are kept.</p>
        </div>
        <div class="counted-actions">
          {open}
          {found.people > 0 && (
            <PinButton
              item={{ itemKey: `customer-count:${period}`, title: `New to cannabis: ${outOf(found.newToCannabis, found.people)} at Hi-Pointe`, detail: `${COUNT_PERIODS.find((each) => each.id === period)!.label}, through ${longDate(report.today)}.`, path }}
            />
          )}
        </div>
      </header>
      {report.counts.length === 0 ? (
        <p class="empty">No one has been counted yet. Open the counter form on the register tablet or a phone and tap the answers.</p>
      ) : (
        <>
          <Choices label="Period" id="count-period" choices={COUNT_PERIODS} chosen={period} onChoose={setPeriod} />
          <div class="group-tiles">
            <Tile label="People counted" figure={count(found.people)} detail={`Through ${longDate(report.today)}`} measured />
            <Tile label="New to cannabis" figure={count(found.newToCannabis)} detail={`First time or less than a year. ${outOf(found.newToCannabis, found.people)}`} measured />
            <Tile label="Their first time ever" figure={count(found.firstTime)} detail={outOf(found.firstTime, found.people)} measured />
            <Tile label="First visit to Hi-Pointe" figure={count(found.firstVisits)} detail={outOf(found.firstVisits, found.people)} measured />
          </div>
          <Exportable
            title={`Customer count at Hi-Pointe, ${COUNT_PERIODS.find((each) => each.id === period)!.label.toLowerCase()}`}
            rows={async () => ({
              headers: ['Question', 'Answer', 'People', 'Share of those who answered'],
              rows: [
                ...found.used.map((row) => ['How long have you used cannabis?', row.label, String(row.people), `${Math.round(row.share)}%`]),
                ...found.bought.map((row) => ['What people new to cannabis bought first', row.label, String(row.people), `${Math.round(row.share)}%`]),
                ...found.heard.map((row) => ['How first-time visitors heard about the store', row.label, String(row.people), `${Math.round(row.share)}%`]),
              ],
            })}
          >
            <div class="counted-parts">
              <Part title="How long they have used cannabis" measured note="Everyone counted.">
                <Bars rows={found.used} />
              </Part>
              <Part title="What new consumers bought first" measured note="People in their first year of use.">
                <Bars rows={found.bought} />
              </Part>
              <Part title="How first-time visitors heard about the store" measured note="People on their first visit to Hi-Pointe.">
                <Bars rows={found.heard} />
              </Part>
            </div>
          </Exportable>
          <Part title="Each week" measured note="The bright part of each bar is people new to cannabis.">
            <ul class="counted-weeks">
              {weeks.map((week) => (
                <li key={week.monday}>
                  <span class="counted-week">{week.label}</span>
                  <span class="counted-track" aria-hidden="true">
                    <span class="counted-all" style={{ width: `${(week.people / most) * 100}%` }}>
                      <span class="counted-new" style={{ width: week.people === 0 ? '0' : `${(week.newToCannabis / week.people) * 100}%` }} />
                    </span>
                  </span>
                  <span class="counted-number">
                    {count(week.newToCannabis)} of {count(week.people)} new
                  </span>
                </li>
              ))}
            </ul>
          </Part>
        </>
      )}
    </section>
  );
}
