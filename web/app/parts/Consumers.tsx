import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { UseRate } from '../../../src/shared/api';
import { ROUTES } from '../../../src/shared/consumers';
import { longDate } from '../dates';
import type { DemographicData } from '../demographics-store';
import { bandUse, findings, percent, REACHES, ROUTE_FACTS, rounded, totals, within, type Reach, type Totals } from '../demographics/consumers';
import { money } from '../format';
import { useMarket } from '../market-store';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';
import { Screen, Screens } from './Screens';

const KIND_TITLES: Record<UseRate['kind'], string> = { all: 'All adults', age: 'By age', sex: 'By sex', education: 'By education', race: 'By race and ethnicity' };
const KINDS: Array<UseRate['kind']> = ['all', 'age', 'sex', 'education', 'race'];
const whole = (value: number): string => `${Math.round(value)}%`;

function Bar({ label, share, value, detail }: { label: string; share: number; value: string; detail: string }) {
  return (
    <div class="use-bar" title={`${label}: ${value}. ${detail}`}>
      <span class="use-bar-label">{label}</span>
      <span class="use-bar-value">{value}</span>
      <span class="use-bar-track">
        <span class="use-bar-fill" style={{ width: `${Math.max(0, Math.min(100, share))}%` }} />
      </span>
      <span class="use-bar-detail">{detail}</span>
    </div>
  );
}

function Reached({ sum, reach, path }: { sum: Totals; reach: Reach; path: string }) {
  const of100 = (part: number): string => `${Math.round((part / sum.estimatedConsumers) * 100)} of every 100 consumers`;
  return (
    <div class="reach">
      <div class="reach-count">
        <p class="reach-number">{rounded(sum.estimatedConsumers)}</p>
        <p class="reach-label">Estimated adults who consume cannabis in a month</p>
        <p class="basis">
          {rounded(sum.adults21Plus)} adults 21 and older live in the {sum.areas} zip codes {reach.label.toLowerCase()} of the store.
        </p>
        <PinButton
          item={{
            itemKey: `consumers:reach:${reach.id}`,
            title: `${rounded(sum.estimatedConsumers)} estimated monthly consumers ${reach.label.toLowerCase()} of the store`,
            detail: ROUTES.map((route) => `${ROUTE_FACTS[route].products}: ${rounded(sum[ROUTE_FACTS[route].key])}`).join('. '),
            path,
          }}
        />
      </div>
      <div class="use-bars">
        <h3 class="use-bars-title">What they consume</h3>
        {ROUTES.map((route) => (
          <Bar
            key={route}
            label={ROUTE_FACTS[route].products}
            share={(sum[ROUTE_FACTS[route].key] / sum.estimatedConsumers) * 100}
            value={rounded(sum[ROUTE_FACTS[route].key])}
            detail={`${of100(sum[ROUTE_FACTS[route].key])} ${ROUTE_FACTS[route].verb}`}
          />
        ))}
        <h3 class="use-bars-title">How often</h3>
        <Bar label="Daily or near-daily" share={(sum.consumersDaily / sum.estimatedConsumers) * 100} value={rounded(sum.consumersDaily)} detail={`${of100(sum.consumersDaily)} use on 20 or more days a month`} />
      </div>
    </div>
  );
}

function Ages({ sum, rates }: { sum: Totals; rates: UseRate[] }) {
  return (
    <div class="age-grid">
      {bandUse(rates).map((use) => (
        <div class="age-card" key={use.band.key}>
          <p class="age-card-label">Aged {use.band.label}</p>
          <p class="age-card-count">{rounded(sum[use.band.key])}</p>
          <p class="age-card-share">{percent(sum[use.band.key], sum.estimatedConsumers)} of consumers here</p>
          <span class="use-bar-track age-card-track">
            <span class="use-bar-fill" style={{ width: `${(sum[use.band.key] / sum.estimatedConsumers) * 100}%` }} />
          </span>
          <dl class="age-uses">
            {ROUTES.map((route) => (
              <div key={route} title={`${whole(use.routes[route])} of consumers aged ${use.band.label} ${ROUTE_FACTS[route].verb}`}>
                <dt>{ROUTE_FACTS[route].products}</dt>
                <dd>
                  <span class="use-bar-track">
                    <span class="use-bar-fill" style={{ width: `${use.routes[route]}%` }} />
                  </span>
                  <span class="age-uses-value">{whole(use.routes[route])}</span>
                </dd>
              </div>
            ))}
            <div title={`${whole(use.daily)} of consumers aged ${use.band.label} use on 20 or more days a month`}>
              <dt>Daily or near-daily</dt>
              <dd>
                <span class="use-bar-track">
                  <span class="use-bar-fill" style={{ width: `${use.daily}%` }} />
                </span>
                <span class="age-uses-value">{whole(use.daily)}</span>
              </dd>
            </div>
          </dl>
        </div>
      ))}
    </div>
  );
}

function Spending() {
  const { market } = useMarket();
  const products = market === null ? [] : market.spending.filter((entry) => entry.adultUse !== null && entry.patients !== null);
  if (products.length === 0) return null;
  const most = Math.max(...products.map((entry) => Math.max(entry.adultUse!, entry.patients!)));
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>What a Missouri consumer spends in a month, by product</h2>
          <p class="basis">Average spending per past-month consumer, licensed and unlicensed sources together. Missouri Cannabis Market Study, Phase 1, October 2026. Statewide, not local.</p>
        </div>
      </header>
      <div class="spend-grid">
        {products.map((entry) => (
          <div class="spend-row" key={entry.category}>
            <h3 class="spend-name">{entry.category}</h3>
            <Bar label="Adult-use consumers" share={(entry.adultUse! / most) * 100} value={money(entry.adultUse!)} detail="a month" />
            <Bar label="Medical patients" share={(entry.patients! / most) * 100} value={money(entry.patients!)} detail="a month" />
          </div>
        ))}
      </div>
    </section>
  );
}

function Rates({ data }: { data: DemographicData }) {
  const source = data.useSource;
  if (source === null) return null;
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>How these figures are made</h2>
          <p class="basis">
            Each zip code’s estimated monthly consumers are split across four age groups in proportion to the adults that age × the share of adults that age who used in the past month. Each age group’s consumers are then
            multiplied by the share of consumers that age who smoke, vape, dab or eat it. The survey groups 18 to 24 and 25 to 34 are combined for ages 21 to 34, and 35 to 44 and 45 to 54 for ages 35 to 54, weighted by the
            years each covers.
          </p>
          <p class="basis">
            Only age is applied. The survey also publishes shares by sex, education, and race and ethnicity, shown below, but not for age and those together, so they are not applied to a zip code. Smoking is counted as flower
            and pre-rolls, vaping as vape, dabbing as concentrates and eating as edibles.
          </p>
          <p class="basis">
            Source: {source.name}, {source.surveyYear}, published {longDate(source.publishedOn)}. {source.covers}{' '}
            <a href={source.url} target="_blank" rel="noreferrer">
              Open the report
            </a>
          </p>
        </div>
      </header>
      <details class="company-more">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          The survey’s shares for every group
        </summary>
        <div class="company-more-body">
          <Exportable title={`Ways adults consume cannabis, ${source.surveyYear} survey of 22 states`} note={`${source.name}, ${source.surveyYear}. ${source.covers}`}>
            <table class="data-table rate-table">
              <thead>
                <tr>
                  <th scope="col">Group</th>
                  <th scope="col">Adults who used in the past month</th>
                  <th scope="col">Adults who used on 20 or more days</th>
                  <th scope="col">Consumers who smoke it</th>
                  <th scope="col">Consumers who vape it</th>
                  <th scope="col">Consumers who dab it</th>
                  <th scope="col">Consumers who eat it</th>
                </tr>
              </thead>
              {KINDS.map((kind) => (
                <tbody key={kind}>
                  <tr class="rate-kind">
                    <th scope="rowgroup" colSpan={7}>
                      {KIND_TITLES[kind]}
                    </th>
                  </tr>
                  {data.useRates
                    .filter((rate) => rate.kind === kind)
                    .map((rate) => (
                      <tr key={rate.label}>
                        <th scope="row">{rate.label}</th>
                        <td>{rate.currentUse.toFixed(1)}%</td>
                        <td>{rate.dailyUse.toFixed(1)}%</td>
                        <td>{rate.smoke.toFixed(1)}%</td>
                        <td>{rate.vape.toFixed(1)}%</td>
                        <td>{rate.dab.toFixed(1)}%</td>
                        <td>{rate.eat.toFixed(1)}%</td>
                      </tr>
                    ))}
                </tbody>
              ))}
            </table>
          </Exportable>
        </div>
      </details>
    </section>
  );
}

export function Consumers({ data, path, map }: { data: DemographicData; path: string; map: ComponentChildren }) {
  const [reachId, setReachId] = useState(REACHES.at(-1)!.id);
  const reach = REACHES.find((candidate) => candidate.id === reachId)!;
  const zips = within(data.zips, reach.miles);
  const sum = totals(zips);
  if (data.useRates.length === 0 || sum.estimatedConsumers <= 0) return <p class="empty">No figures on how consumers use cannabis are loaded.</p>;
  return (
    <div class="demographics consumers">
      <Screens label="Who consumes what">
        <Screen id="around-the-store" title="Consumers around the store" figure={rounded(sum.estimatedConsumers)} detail="What they consume and how often">
          <section class="plate plate-marked">
            <header class="section-plate-head">
              <div>
                <h2>Consumers around the store</h2>
                <p class="basis">Estimates. Survey shares of who consumes cannabis and how, applied to the adults living in each zip code. A consumer can count under more than one product.</p>
              </div>
            </header>
            <div class="field reach-switch">
              <span class="field-label" id="reach-label">
                Zip codes counted, by distance from the store at their nearest point
              </span>
              <div class="segmented" role="group" aria-labelledby="reach-label">
                {REACHES.map((candidate) => (
                  <button key={candidate.id} type="button" class="segment" aria-pressed={candidate.id === reachId} onClick={() => setReachId(candidate.id)}>
                    {candidate.label}
                  </button>
                ))}
              </div>
            </div>
            <Reached sum={sum} reach={reach} path={path} />
          </section>
        </Screen>
        <Screen id="by-age" title="By age" detail="What each age group consumes">
          <section class="plate">
            <header class="section-plate-head">
              <div>
                <h2>Consumers by age, and what each age consumes</h2>
                <p class="basis">
                  The count is consumers living in the {sum.areas} zip codes {reach.label.toLowerCase()}. The bars under it are the share of consumers that age who consume each way, from the survey.
                </p>
              </div>
            </header>
            <Ages sum={sum} rates={data.useRates} />
          </section>
        </Screen>
        <Screen id="where-they-live" title="Where they live" figure={String(data.zips.length)} detail="Zip codes on the map, by product">
          {map}
        </Screen>
        <Screen id="findings" title="What the figures say" detail="The findings, in a few sentences each">
          <section class="plate">
            <header class="section-plate-head">
              <div>
                <h2>What the figures say</h2>
                <p class="basis">Written from the figures for the {sum.areas} zip codes {reach.label.toLowerCase()} of the store. Zip codes are followed by their estimated count.</p>
              </div>
            </header>
            <ul class="finding-list">
              {findings(zips, data.useRates, reach).map((finding) => (
                <li class="finding" key={finding.id}>
                  <div>
                    <h3 class="finding-title">{finding.title}</h3>
                    <p class="finding-text">{finding.text}</p>
                  </div>
                  <PinButton item={{ itemKey: `consumers:finding:${finding.id}:${reach.id}`, title: finding.title, detail: finding.text, path }} />
                </li>
              ))}
            </ul>
          </section>
        </Screen>
        <Screen id="spending" title="What they spend in a month" detail="By product, adult-use and medical">
          <Spending />
        </Screen>
        <Screen id="how-figured" title="How these figures are made" detail="The survey and the method">
          <Rates data={data} />
        </Screen>
      </Screens>
    </div>
  );
}
