import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { MenuFit, UseRate } from '../../../src/shared/api';
import { ROUTES, type Route } from '../../../src/shared/consumers';
import { useMenuFit } from '../competitors-store';
import { longDate } from '../dates';
import type { DemographicData } from '../demographics-store';
import { findings, percent, REACHES, ROUTE_FACTS, rounded, totals, within, type Reach, type Totals } from '../demographics/consumers';
import { closestText, homesOf } from '../demographics/closest';
import { showOff, verdicts } from '../menu-fit';
import { Link } from '../router';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';
import { Screen, Screens } from './Screens';

const KIND_TITLES: Record<UseRate['kind'], string> = { all: 'All adults', age: 'By age', sex: 'By sex', education: 'By education', race: 'By race and ethnicity' };
const KINDS: Array<UseRate['kind']> = ['all', 'age', 'sex', 'education', 'race'];

export function Bar({ label, share, value, detail }: { label: string; share: number; value: string; detail: string }) {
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

function Reached({ sum, reach, path, fit }: { sum: Totals; reach: Reach; path: string; fit: MenuFit | null }) {
  const found = fit === null ? [] : verdicts(fit);
  const onMenu = (route: Route): string => {
    const said = found.filter((verdict) => ROUTE_FACTS[route].products.includes(verdict.category));
    return said.length === 0 ? '' : `For Hi-Pointe’s menu: ${said.map((verdict) => `${said.length === 1 ? '' : `${verdict.category} `}${verdict.word.toLowerCase()}`).join(', ')}.`;
  };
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
            detail={`${of100(sum[ROUTE_FACTS[route].key])} ${ROUTE_FACTS[route].verb}. ${onMenu(route)}`.trim()}
          />
        ))}
      </div>
    </div>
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
  const fit = useMenuFit();
  const reasons = fit === null ? [] : showOff(fit);
  const homes = homesOf(data);
  const closest = homes === null ? 0 : zips.reduce((total, zip) => total + zip.estimatedConsumers * (homes.closestShare[zip.zip] ?? 0), 0);
  const answer = homes === null ? '' : closestText(closest, sum.estimatedConsumers, reach.label.toLowerCase());
  if (data.useRates.length === 0 || sum.estimatedConsumers <= 0) return <p class="empty">No figures on how consumers use cannabis are loaded.</p>;
  return (
    <div class="demographics consumers">
      <Screens label="Who consumes what">
        <Screen id="around-the-store" title="Consumers around the store" figure={rounded(sum.estimatedConsumers)} detail="What they consume and how often">
          <section class="plate plate-marked">
            <header class="section-plate-head">
              <div>
                <h2>{answer === '' ? 'Consumers around the store' : answer}</h2>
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
            <Reached sum={sum} reach={reach} path={path} fit={fit} />
            {reasons.length > 0 && (
              <>
                <h3 class="use-bars-title">Reasons to come to Hi-Pointe</h3>
                <ul class="fit-best">
                  {reasons.map((item) => (
                    <li key={item.text}>
                      <strong>{item.figure}</strong>
                      <span>{item.text}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p class="basis">Estimates. Survey shares of who consumes cannabis and how, applied to the adults living in each zip code. A consumer can count under more than one product. Distance is a straight line.</p>
          </section>
        </Screen>
        <Screen id="where-they-live" title="Where they live" detail="Zip codes on the map, by product">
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
                  <details class="company-more">
                    <summary>
                      <span class="company-more-mark" aria-hidden="true" />
                      {finding.title}
                    </summary>
                    <p class="finding-text">{finding.text}</p>
                  </details>
                  <PinButton item={{ itemKey: `consumers:finding:${finding.id}:${reach.id}`, title: finding.title, detail: finding.text, path }} />
                </li>
              ))}
            </ul>
          </section>
        </Screen>
        <Screen id="customer-groups" title="Customer groups" detail="Women, men, each age and people new to cannabis" href="/customer-groups">
          <section class="plate groups-link">
            <div>
              <h2>Customer groups</h2>
              <p class="basis">Choose women, men, an age or people new to cannabis. See what they buy, what they spend, why they choose and where they live, with promotions built for them.</p>
            </div>
            <Link class="button" href="/customer-groups">
              Open customer groups
            </Link>
          </section>
        </Screen>
        <Screen id="how-figured" title="How these figures are made" detail="The survey and the method">
          <Rates data={data} />
        </Screen>
      </Screens>
    </div>
  );
}
