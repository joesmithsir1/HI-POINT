import { useState } from 'preact/hooks';
import type { Traffic as TrafficReport, TrafficCount } from '../../../src/shared/api';
import { longDate } from '../dates';
import { count } from '../format';
import { amount, barShare, besideStore, customersNeeded, grouped, roadLabel } from '../traffic';
import { busiestText, offerText } from '../traffic-answer';
import { useHousePromotions } from '../house-promotions-store';
import { useTraffic } from '../traffic-store';
import { slugOf } from '../trail';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';
import { Link } from '../router';
import { Screen, Screens } from './Screens';
import { TrafficHours } from './TrafficHours';

function directionsText(row: TrafficCount): string {
  return row.directions.length < 2 ? row.directions[0]!.name : row.directions.map((direction) => `${direction.name} ${count(direction.vehiclesPerDay)}`).join(', ');
}

function Calculator({ report }: { report: TrafficReport }) {
  const [cost, setCost] = useState('');
  const [sale, setSale] = useState('');
  const [kept, setKept] = useState('');
  const [days, setDays] = useState('');
  const [roadId, setRoadId] = useState('');
  const road = report.counts.find((candidate) => String(candidate.id) === roadId);
  const needed = customersNeeded(amount(cost), amount(sale), amount(kept), amount(days), road?.vehiclesPerDay ?? null);
  return (
    <section class="plate traffic-plate" aria-labelledby="traffic-need-title">
      <h2 id="traffic-need-title">How many customers a promotion has to bring in</h2>
      <p class="basis">Enter your own figures. Nothing here is saved, and nothing is filled in for you.</p>
      <div class="traffic-need">
        <form class="traffic-form" onSubmit={(event) => event.preventDefault()}>
          <div class="field">
            <label for="need-cost">Cost of the promotion or billboard, in dollars</label>
            <input id="need-cost" type="text" inputMode="decimal" value={cost} onInput={(event) => setCost(event.currentTarget.value)} />
          </div>
          <div class="field">
            <label for="need-sale">Average sale to one customer, in dollars</label>
            <input id="need-sale" type="text" inputMode="decimal" value={sale} onInput={(event) => setSale(event.currentTarget.value)} />
          </div>
          <div class="field">
            <label for="need-kept">Share of a sale left after the cost of the goods, in percent</label>
            <input id="need-kept" type="text" inputMode="decimal" value={kept} onInput={(event) => setKept(event.currentTarget.value)} />
          </div>
          <div class="field">
            <label for="need-days">Days it runs (optional)</label>
            <input id="need-days" type="text" inputMode="numeric" value={days} onInput={(event) => setDays(event.currentTarget.value)} />
          </div>
          <div class="field">
            <label for="need-road">Road it relies on (optional)</label>
            <select id="need-road" value={roadId} onChange={(event) => setRoadId(event.currentTarget.value)}>
              <option value="">No road chosen</option>
              {report.counts.map((candidate) => (
                <option key={candidate.id} value={String(candidate.id)}>
                  {roadLabel(candidate)}, {count(candidate.vehiclesPerDay)} a day
                </option>
              ))}
            </select>
          </div>
        </form>
        <div class="traffic-answer" role="status">
          {needed === null ? (
            <p class="empty">Enter the cost, the average sale and the share left after the cost of the goods.</p>
          ) : (
            <dl>
              <div>
                <dt>Customers needed to cover the cost</dt>
                <dd>{count(needed.customers)}</dd>
              </div>
              {needed.perDay !== null && (
                <div>
                  <dt>Customers needed a day</dt>
                  <dd>{needed.perDay.toLocaleString('en-US')}</dd>
                </div>
              )}
              {needed.oneIn !== null && road !== undefined && (
                <div>
                  <dt>Of the vehicles on {roadLabel(road)} over those days</dt>
                  <dd>1 in {count(needed.oneIn)}</dd>
                </div>
              )}
            </dl>
          )}
          <p class="basis">Customers needed is the cost divided by what one sale leaves after the cost of the goods, rounded up.</p>
        </div>
      </div>
    </section>
  );
}

export function Traffic({ path }: { path: string }) {
  const { traffic, failed } = useTraffic();
  const { report } = useHousePromotions();
  if (failed) return <p class="notice">The traffic counts did not load. Reload this page.</p>;
  if (traffic === null) return <p class="empty">Loading the traffic counts.</p>;
  if (traffic.counts.length === 0 || traffic.countYear === null) return <p class="empty">No traffic counts have been loaded yet.</p>;
  const highway = besideStore(traffic.counts, 'highway');
  const street = besideStore(traffic.counts, 'street');
  const basis = `${traffic.source}${traffic.readOn === null ? '' : `, read ${longDate(traffic.readOn)}`}.`;
  return (
    <div class="traffic">
      <Screens label="Traffic past the store">
        <Screen id="a-day" title="Vehicles a day past the store" figure={highway === undefined ? '' : count(highway.vehiclesPerDay)} detail="On Highway 40 (I-64)">
          <section class="plate plate-marked traffic-plate" aria-labelledby="traffic-title">
            <header class="section-plate-head">
              <div>
                <h2 id="traffic-title">{busiestText(traffic, highway)}</h2>
                {offerText(traffic, report?.promotions ?? []) !== '' && <p>{offerText(traffic, report?.promotions ?? [])}</p>}
                <p class="basis">
                  {basis} Vehicles a day in {traffic.countYear}. These counts are for an average day; the counts by hour below come from a federal counter on I-64.
                </p>
              </div>
              {highway !== undefined && (
                <PinButton
                  item={{
                    itemKey: 'traffic:highway',
                    title: `Highway 40 (I-64) past the store: ${count(highway.vehiclesPerDay)} vehicles a day`,
                    detail: `${directionsText(highway)}. ${traffic.countYear}.`,
                    path,
                  }}
                />
              )}
            </header>
            <Link class="button traffic-map-link" href="/map">
              See the roads and their traffic on the map
            </Link>
            <dl class="fact-tiles traffic-tiles">
              {highway !== undefined && (
                <div class="traffic-lead">
                  <dt>Highway 40 (I-64), {highway.stretch}</dt>
                  <dd>{count(highway.vehiclesPerDay)}</dd>
                </div>
              )}
              {highway?.directions.map((direction) => (
                <div key={direction.name}>
                  <dt>{direction.name} on Highway 40</dt>
                  <dd>{count(direction.vehiclesPerDay)}</dd>
                </div>
              ))}
              {street !== undefined && (
                <div>
                  <dt>
                    {street.road}, {street.stretch.charAt(0).toLowerCase()}
                    {street.stretch.slice(1)}
                  </dt>
                  <dd>{count(street.vehiclesPerDay)}</dd>
                </div>
              )}
            </dl>
          </section>
        </Screen>
        {traffic.counter !== null && (
          <Screen id="by-hour" title="The busiest hours" detail="Eastbound and westbound, any day of the week">
            <TrafficHours counter={traffic.counter} path={path} />
          </Screen>
        )}
        {grouped(traffic.counts).map((group) => {
          const largest = group.counts[0]!.vehiclesPerDay;
          const title = `${group.title}: vehicles a day, ${traffic.countYear}`;
          return (
            <Screen key={group.kind} id={slugOf(group.kind)} title={group.title} detail={`Up to ${count(largest)} vehicles a day`}>
              <section class="plate traffic-plate" aria-labelledby={`traffic-${group.kind}`}>
                <h2 id={`traffic-${group.kind}`}>{group.title}</h2>
                <Exportable title={title} note={basis}>
                  <table class="data-table traffic-table">
                    <thead>
                      <tr>
                        <th scope="col">Road</th>
                        <th scope="col">Stretch</th>
                        <th scope="col">Vehicles a day, both directions</th>
                        <th scope="col">By direction</th>
                        <th scope="col">Miles from the store</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.counts.map((row) => (
                        <tr key={row.id} class={row.passesStore ? 'is-home' : undefined}>
                          <th scope="row">{row.road}</th>
                          <td data-label="Stretch">
                            {row.stretch}
                            {row.passesStore && <span class="traffic-passes">Passes the store</span>}
                          </td>
                          <td data-label="Vehicles a day">
                            <span class="traffic-bar" aria-hidden="true">
                              <span style={{ width: `${barShare(row.vehiclesPerDay, largest)}%` }} />
                            </span>
                            <span class="traffic-value">{count(row.vehiclesPerDay)}</span>
                          </td>
                          <td data-label="By direction">{directionsText(row)}</td>
                          <td data-label="Miles from the store">{row.milesFromStore.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Exportable>
              </section>
            </Screen>
          );
        })}
        <Screen id="customers-needed" title="Customers a promotion needs" detail="Enter a cost and see how many it takes">
          <Calculator report={traffic} />
        </Screen>
      </Screens>
    </div>
  );
}
