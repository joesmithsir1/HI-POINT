import type { UseRate } from '../../../src/shared/api';
import { longDate } from '../dates';
import type { DemographicData } from '../demographics-store';
import { Exportable } from './Exportable';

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

export function SurveyShares({ data }: { data: DemographicData }) {
  const source = data.useSource;
  if (source === null) return null;
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>Who uses cannabis, and how</h2>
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
