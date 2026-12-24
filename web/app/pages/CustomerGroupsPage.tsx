import { useMemo, useState } from 'preact/hooks';
import type { CustomerGroups, Market, ZipArea } from '../../../src/shared/api';
import { AGE_BANDS, ROUTES } from '../../../src/shared/consumers';
import { deciders, dollars, everyone, GROUP_CATEGORIES, leansOf, localGroups, menuFor, reachouts, reasonsApply, TARGET_SOURCES, totalOf, visitOf, whole, type ByCategory, type LocalGroup } from '../customer-groups';
import { useCustomerGroups } from '../customer-groups-store';
import { longDate } from '../dates';
import { useDemographics, type DemographicData } from '../demographics-store';
import { REACHES, ROUTE_FACTS, rounded, roundedCount, within, type Reach } from '../demographics/consumers';
import { consumersIn } from '../demographics/dots';
import { count } from '../format';
import { useMarket } from '../market-store';
import { usePhone } from '../phone';
import { Choices } from '../parts/Choices';
import { CountedHere } from '../parts/CountedHere';
import { Exportable } from '../parts/Exportable';
import { AnswerBars, Kind, Part, Tile } from '../parts/GroupParts';
import { GroupPlans } from '../parts/GroupPlans';
import { HomesMap } from '../parts/HomesMap';
import { CountThem, NewConsumers } from '../parts/NewConsumers';
import { PatientSpending } from '../parts/PatientSpending';
import { PinButton } from '../parts/PinButton';
import { OpenHours } from '../parts/OpenHours';
import { Screen, Screens, WhenClosed } from '../parts/Screens';
import { Standing } from '../parts/Standing';
import { Link } from '../router';
import { slugOf } from '../trail';
import { answersFor, categoriesFor, newConsumers, newPlans, offersForTarget, plansFor, SEXES, sexRows, sexUses, targetName, targetOf, WHO_CHOICES, type AgePick, type Sex, type SexRow, type Target, type Who } from '../target-groups';

const HOMES = 5;
const SEX_NAMES: Record<Sex, string> = { women: 'Women', men: 'Men' };
const AGES: Array<{ id: AgePick; label: string }> = [{ id: 'all', label: 'All ages' }, ...AGE_BANDS.map((band) => ({ id: band.key, label: band.label }))];
const picked: { who: Who; age: AgePick; reach: string } = { who: 'all', age: 'all', reach: REACHES.at(-1)!.id };

const placeOf = (reach: Reach): string => `${reach.label.toLowerCase()} of the store`;

interface Pick {
  who: Who;
  age: AgePick;
}

function SpendingRows({ rows, chosen, onChoose }: { rows: SexRow[]; chosen: Pick; onChoose: (pick: Pick) => void }) {
  const labelFrom = usePhone() ? 0.2 : 0.11;
  const most = Math.max(...rows.flatMap((row) => SEXES.map((sex) => row[sex].monthly)));
  const all = (sex: Sex): number => rows.reduce((sum, row) => sum + row[sex].monthly, 0);
  const counted = (sex: Sex, age: AgePick): boolean => (chosen.who === 'all' || chosen.who === sex) && (chosen.age === 'all' || chosen.age === age);
  const cell = (row: SexRow, sex: Sex) => {
    const { spend, monthly } = row[sex];
    return (
      <button
        type="button"
        class={`pair-cell is-${sex}${counted(sex, row.band.key) ? ' is-counted' : ''}`}
        aria-pressed={chosen.who === sex && chosen.age === row.band.key}
        data-hint={`Shows ${SEX_NAMES[sex].toLowerCase()} aged ${row.band.label} below`}
        onClick={() => onChoose({ who: sex, age: row.band.key })}
      >
        <span class="pair-value">{dollars(monthly)}</span>
        <span class="pair-track">
          <span class="pair-bar" style={{ width: `${(monthly / most) * 100}%` }}>
            {GROUP_CATEGORIES.map((category) => (
              <span
                key={category}
                class={`spend-part is-${slugOf(category)}`}
                style={{ width: `${(spend[category] / monthly) * 100}%` }}
                title={`${category}, ${SEX_NAMES[sex].toLowerCase()} aged ${row.band.label}: ${dollars(spend[category])} a month, ${whole(spend[category] / monthly)} of what they spend`}
              >
                {(spend[category] / most) >= labelFrom && <span>{whole(spend[category] / monthly)}</span>}
              </span>
            ))}
          </span>
        </span>
      </button>
    );
  };
  return (
    <div class="spend-pairs">
      <ul class="spend-key" aria-label="Colors">
        {GROUP_CATEGORIES.map((category) => (
          <li key={category}>
            <span class={`spend-swatch is-${slugOf(category)}`} aria-hidden="true" />
            {category}
          </li>
        ))}
      </ul>
      <div class="pair-row pair-head">
        {SEXES.map((sex) => (
          <button key={sex} type="button" class={`pair-total is-${sex}`} aria-pressed={chosen.who === sex && chosen.age === 'all'} data-hint={`Shows all ${sex} below`} onClick={() => onChoose({ who: sex, age: 'all' })}>
            <strong>{SEX_NAMES[sex]}</strong>
            <span>{dollars(all(sex))} a month</span>
          </button>
        ))}
      </div>
      {rows.map((row) => (
        <div class="pair-row" key={row.band.key}>
          {cell(row, 'women')}
          <button type="button" class="pair-age" aria-pressed={chosen.who === 'all' && chosen.age === row.band.key} data-hint={`Shows everyone aged ${row.band.label} below`} onClick={() => onChoose({ who: 'all', age: row.band.key })}>
            {row.band.label}
          </button>
          {cell(row, 'men')}
        </div>
      ))}
    </div>
  );
}

function visitTile(groups: CustomerGroups, target: Target): { figure: string; detail: string } | null {
  const byAge = target.band === null ? null : visitOf(groups, target.band);
  if (target.who === 'all') return byAge;
  const items = groups.figures[`${target.who}VisitItems`]!.toFixed(1);
  return { figure: `$${Math.round(groups.figures[`${target.who}VisitDollars`]!)}`, detail: `${SEX_NAMES[target.who]} of all ages, ${items} items${byAge === null ? '' : `. ${target.band!.label}, everyone: ${byAge.figure}`}` };
}

function Profile({ target, all, groups, data, zips, homes, reach, path }: { target: Target; all: ByCategory; groups: CustomerGroups; data: DemographicData; zips: ZipArea[]; homes: Array<{ zip: ZipArea; consumers: number }>; reach: Reach; path: string }) {
  const phone = usePhone();
  const uses = useMemo(() => sexUses(groups, data.useRates, target.who), [groups, data.useRates, target.who]);
  const countOf = (zip: ZipArea): number => consumersIn(zip, uses, target.band === null ? 'all' : target.band.key, 'all');
  const visit = visitTile(groups, target);
  const leaning = leansOf(target.mix, all).map((lean) => lean.category);
  const categories = categoriesFor(target, all);
  const shown = categories.slice(0, Math.max(2, leaning.length));
  const offers = offersForTarget(groups.offers, shown, target.band);
  const widest = Math.max(...GROUP_CATEGORIES.map((category) => Math.max(target.mix[category], all[category])));
  const everybody = target.who === 'all' && target.band === null;
  const buy = (
    <Part title="What they buy" measured={false} note={everybody ? 'Share of what they spend.' : 'Share of what they spend. The line marks all consumers here.'}>
      <Exportable
        title={`What ${target.words} buy, ${placeOf(reach)}`}
        note="Estimated."
        rows={async () => ({
          headers: ['Category', 'Share of what they spend', 'Share for all consumers', 'Estimated dollars a month', 'Estimated dollars a month each'],
          rows: GROUP_CATEGORIES.map((category) => [category, whole(target.mix[category]), whole(all[category]), dollars(target.spend[category]), dollars(target.perConsumer * target.mix[category])]),
        })}
      >
        <ul class="lean-list">
          {GROUP_CATEGORIES.map((category) => (
            <li key={category} title={`${category}: ${whole(target.mix[category])} of what they spend, ${whole(all[category])} for all consumers here`}>
              <span class="lean-name">{category}</span>
              <span class="lean-value">
                {whole(target.mix[category])}
                <span>{dollars(target.perConsumer * target.mix[category])} each</span>
              </span>
              <span class="lean-track">
                <span class={`lean-fill is-${slugOf(category)}`} style={{ width: `${(target.mix[category] / widest) * 100}%` }} />
                {!everybody && <span class="lean-mark" style={{ left: `${(all[category] / widest) * 100}%` }} />}
              </span>
            </li>
          ))}
        </ul>
      </Exportable>
    </Part>
  );
  const months = target.who === 'women' ? answersFor(groups, 'women', 'month') : [];
  const month = months.length === 0 ? null : (
    <Part title="What women say they spend a month" measured note="Women of all ages who use cannabis, national. The survey does not give a figure for $150 to $250.">
      <AnswerBars answers={months} />
    </Part>
  );
  const live = (
    <Part title="Where they live" measured={false} note={homes.length < zips.length ? `The ${homes.length} zip codes with the most are highlighted on the map.` : 'The zip codes are numbered from the most.'}>
      <HomesMap data={data} zips={zips} countOf={countOf} words={target.words} named={homes.map((entry) => entry.zip.zip)} />
      <ol class="homes-list">
        {homes.map((entry, index) => (
          <li key={entry.zip.zip}>
            <span class={`top-zip-rank top-${index + 1}`}>{index + 1}</span>
            <strong>{entry.zip.zip}</strong>
            <span>{roundedCount(entry.consumers)}</span>
            <span>{everybody ? `of ${count(entry.zip.adults21Plus)} adults 21 and older` : `${whole(entry.zip.estimatedConsumers === 0 ? 0 : entry.consumers / entry.zip.estimatedConsumers)} of consumers there`}</span>
          </li>
        ))}
      </ol>
    </Part>
  );
  const use = (
    <Part title="How they use it" measured={target.who === 'all'} note={`Share of ${target.words}, 22 states. One person can do more than one.`}>
      <AnswerBars answers={ROUTES.map((route) => ({ answer: ROUTE_FACTS[route].verb.replace(' it', '').replace(/^./, (letter) => letter.toUpperCase()), share: target.routes[route], compared: null }))} />
    </Part>
  );
  const older = target.band !== null && target.who !== 'women' && reasonsApply(target.band);
  const why = older ? (
    <Part title="Why they use it" measured note="Adults 50 and older who used cannabis in the past year, national.">
      <AnswerBars answers={groups.reasons.slice(0, 6).map((entry) => ({ answer: entry.reason, share: entry.share, compared: null }))} />
    </Part>
  ) : target.who === 'men' ? (
    <Part title="Medical reasons they give" measured note="Men of all ages who use it for a medical reason, national. The line marks women.">
      <AnswerBars answers={answersFor(groups, 'men', 'reason')} compared="women" />
    </Part>
  ) : (
    <Part title="Why they use it" measured note={target.who === 'women' ? 'Women of all ages who use cannabis, national.' : 'Adults of all ages who have ever used cannabis, national.'}>
      <AnswerBars answers={answersFor(groups, target.who, 'reason')} />
    </Part>
  );
  const choices = target.who === 'women' ? answersFor(groups, 'women', 'choice') : [];
  const choice = choices.length === 0 ? null : (
    <Part title="What makes them choose a product" measured note="Women of all ages who use cannabis, national.">
      <AnswerBars answers={choices} />
    </Part>
  );
  const has = (
    <Part title="What Hi-Pointe has for them" note={groups.menuAsOf === null ? undefined : `Menu as of ${longDate(groups.menuAsOf)}.`}>
      {shown.map((category) => {
        const menu = menuFor(groups.menu, category);
        return (
          <div class="group-menu" key={category}>
            <p class="group-menu-head">
              <strong>{count(menu.products)}</strong> {category}
            </p>
            <p class="group-menu-forms">{menu.forms.map((form) => `${form.form} ${count(form.products)}`).join(', ')}</p>
          </div>
        );
      })}
      {offers.length > 0 && (
        <ul class="group-offers">
          {offers.map((offer) => (
            <li key={offer.name}>
              <strong>{offer.gives}</strong>
              <span>{offer.name}</span>
              <span class="basis">{offer.who}</span>
            </li>
          ))}
        </ul>
      )}
      <Link class="button button-small" href="/hi-pointe">
        Open Hi-Pointe’s menu
      </Link>
    </Part>
  );
  const buying = leaning.length > 0 ? `More ${leaning.map((category) => category.toLowerCase()).join(' and ')} than consumers overall` : 'Close to the mix for all consumers';
  return (
    <section class="plate plate-marked group-profile">
      <WhenClosed>
        <header class="section-plate-head">
          <div>
            <h2>{target.name}</h2>
            <p class="basis">
              {leaning.length > 0
                ? `They put more of their spending into ${leaning.map((category) => category.toLowerCase()).join(' and ')} than consumers overall.`
                : everybody
                  ? 'Women and men of every age together.'
                  : 'What they buy is close to the mix for all consumers.'}{' '}
              Figures cover the zip codes {placeOf(reach)} unless marked national.
            </p>
          </div>
          <PinButton
            item={{
              itemKey: `customer-groups:${target.who}:${target.band?.key ?? 'all'}:${reach.id}`,
              title: `${target.name}: ${rounded(target.consumers)} people, ${dollars(target.monthly)} a month ${placeOf(reach)}`,
              detail: `Estimated. ${GROUP_CATEGORIES.map((category) => `${category}: ${whole(target.mix[category])}, ${dollars(target.spend[category])} a month`).join('. ')}.`,
              path,
            }}
          />
        </header>
        <div class="group-tiles">
          <Tile label="Consumers" figure={rounded(target.consumers)} detail={everybody ? placeOf(reach).replace(/^./, (letter) => letter.toUpperCase()) : `${whole(target.consumerShare)} of consumers here`} measured={false} />
          <Tile label="Spend a month, together" figure={dollars(target.monthly)} detail={everybody ? 'Wherever they shop' : `${whole(target.monthlyShare)} of all spending here`} measured={false} />
          <Tile label="Each spends a month" figure={dollars(target.perConsumer)} detail="Wherever they shop" measured={false} />
          <Tile label="Use on 20 or more days a month" figure={`${Math.round(target.daily)}%`} detail={`Of ${target.words}, 22 states`} measured={target.who === 'all'} />
          {visit !== null && <Tile label="Spent per visit, national" figure={visit.figure} detail={visit.detail} measured />}
          {target.who === 'women' && <Tile label="Hold a medical card, national" figure={`${groups.figures.womenMedicalCard}%`} detail="Of women who use cannabis" measured />}
        </div>
      </WhenClosed>
      {phone ? (
        <Screens label={target.name}>
          <Screen id="buy" title="What they buy" detail={buying}>
            {buy}
            {month}
          </Screen>
          <Screen id="live" title="Where they live" detail={`Most in ${homes.slice(0, 3).map((entry) => entry.zip.zip).join(', ')}`}>
            {live}
          </Screen>
          <Screen id="use" title="How they use it" detail="Smoke, vape, dab or eat">
            {use}
          </Screen>
          <Screen id="why" title="Why they use it" detail={target.who === 'women' ? 'Reasons, and what makes them choose' : 'The reasons they give'}>
            {why}
            {choice}
          </Screen>
          <Screen id="for-them" title="What Hi-Pointe has for them" detail={shown.map((category) => `${count(menuFor(groups.menu, category).products)} ${category}`).join(', ')}>
            {has}
          </Screen>
        </Screens>
      ) : (
        <div class="group-parts">
          <div>
            {buy}
            {use}
            {month}
          </div>
          <div>
            {live}
            {has}
          </div>
          <div>{why}</div>
          {choice !== null && <div>{choice}</div>}
        </div>
      )}
    </section>
  );
}

function Differences({ groups }: { groups: CustomerGroups }) {
  const { figures } = groups;
  const less = (value: number): string => `$${Math.abs(value).toFixed(0)} less`;
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>What else changes how much a person spends</h2>
          <p class="basis">
            <Kind measured /> 1,524 consumers across the country, January 2025. Each difference is with the other traits held equal.
          </p>
        </div>
      </header>
      <div class="group-tiles">
        <Tile label="Every consumer" figure={`$${figures.monthlyMean!.toFixed(0)}`} detail="A month, average" measured />
        <Tile label="A college degree" figure={less(figures.monthlyDegree!)} detail="A month than consumers without one" measured />
        <Tile label="Every 10 years of age" figure={less(figures.monthlyPerYear! * 10)} detail="A month" measured />
        <Tile label="Women and men" figure={`$${Math.abs(figures.monthlyWomen!).toFixed(0)} apart`} detail="A month, too small to count as a difference" measured />
      </div>
    </section>
  );
}

function ToReach({ locals, zips, groups, market, reach, path }: { locals: LocalGroup[]; zips: ZipArea[]; groups: CustomerGroups; market: Market; reach: Reach; path: string }) {
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>What stands out at each age</h2>
          <p class="basis">Written from the figures for the zip codes {placeOf(reach)}. Zip codes are followed by their estimated consumers.</p>
        </div>
      </header>
      <ul class="finding-list">
        {reachouts(locals, zips, groups, market, placeOf(reach)).map((found) => (
          <li class="finding" key={found.id}>
            <div>
              <h3 class="finding-title">{found.title}</h3>
              <p class="finding-text">{found.text}</p>
            </div>
            <PinButton item={{ itemKey: `customer-groups:reach:${slugOf(found.id)}:${reach.id}`, title: found.title, detail: found.text, path }} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Deciders({ market, zips, reach, groups, path }: { market: Market; zips: ZipArea[]; reach: Reach; groups: CustomerGroups; path: string }) {
  const found = deciders(market, zips);
  const most = found[0]?.consumers ?? 1;
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>What decides a purchase, and how Hi-Pointe compares</h2>
          <p class="basis">
            The shares are from the state’s survey of 1,200 Missouri consumers, applied to the zip codes {placeOf(reach)}. The comparisons are from the menus of Hi-Pointe and {groups.standing.length - 1} competitors as of {groups.menuAsOf === null ? 'the last reading' : longDate(groups.menuAsOf)}.
          </p>
        </div>
      </header>
      <Standing standing={groups.standing} deciders={found} path={path} />
      <details class="company-more">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          Everything the survey asked about, by district
        </summary>
        <div class="company-more-body">
          <Exportable title={`What decides a purchase, consumers ${placeOf(reach)}`} note="Missouri Cannabis Market Study, Phase 1, October 2026.">
            <table class="data-table decider-table">
              <thead>
                <tr>
                  <th scope="col">What affects the choice</th>
                  <th scope="col">Estimated consumers</th>
                  {found[0]?.byDistrict.map((entry) => (
                    <th scope="col" key={entry.district}>
                      District {entry.district}
                    </th>
                  ))}
                  <th scope="col">Most important one, Missouri</th>
                </tr>
              </thead>
              <tbody>
                {found.map((decider) => (
                  <tr key={decider.factor}>
                    <th scope="row">{decider.factor}</th>
                    <td class="decider-count" data-label="Estimated consumers">
                      <span class="decider-bar" aria-hidden="true">
                        <span style={{ width: `${(decider.consumers / most) * 100}%` }} />
                      </span>
                      {rounded(decider.consumers)}
                    </td>
                    {decider.byDistrict.map((entry) => (
                      <td key={entry.district} data-label={`District ${entry.district}`}>
                        {whole(entry.share)}
                      </td>
                    ))}
                    <td data-label="Most important one, Missouri">{decider.first === null ? 'Not published' : whole(decider.first)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Exportable>
          <ul class="measure-notes">
            {market.districts
              .filter((district) => found[0]?.byDistrict.some((entry) => entry.district === district.district))
              .map((district) => (
                <li key={district.district}>
                  <strong>District {district.district}.</strong> {district.area}.{district.holdsHiPointe ? ' Hi-Pointe is in it.' : ''}
                </li>
              ))}
          </ul>
        </div>
      </details>
    </section>
  );
}

function Basis({ groups }: { groups: CustomerGroups }) {
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>How these figures are made</h2>
          <p class="basis">
            <Kind measured /> comes from a published survey or from register sales. Two published age groups are combined where a group here spans both. <Kind measured={false} /> is worked out from measured figures, as follows. No sales or rewards records from Hi-Pointe are used.
          </p>
        </div>
      </header>
      <dl class="basis-steps">
        <div>
          <dt>Consumers</dt>
          <dd>Adults each age in a zip code × the share of adults that age who use cannabis, matched to Missouri’s own rate of past-month use.</dd>
        </div>
        <div>
          <dt>All spending</dt>
          <dd>Adults 21 and older × $331 a year, which is Missouri’s 2025 dispensary sales divided by its adults. It is spending by the people who live here, wherever they shop. The state’s survey answer, $149.95 a month per consumer at licensed stores, adds up to more than Missouri’s stores sold, so actual sales are used.</dd>
        </div>
        <div>
          <dt>Spending by age</dt>
          <dd>Each generation’s share of register spending is spread evenly over its years of age and compared with the share of consumers that age. All spending here is then divided in those proportions.</dd>
        </div>
        <div>
          <dt>What each age buys</dt>
          <dd>Each generation’s mix of spending, adjusted so the four ages together match what licensed stores in these congressional districts sold in 2025. Products outside the five categories are left out.</dd>
        </div>
        <div>
          <dt>Women and men</dt>
          <dd>Consumers of each age are split by the number of women and men that age in the country × the share of each who use cannabis. Spending of each age is split by the register spending of women and men in each generation. The published gender figures for Generation X and baby boomers are worked out from the totals.</dd>
        </div>
        <div>
          <dt>New to cannabis</dt>
          <dd>Adults 21 and older in each zip code × the share of adults across the country who have never tried cannabis and would consider it, 7%, or who tried it for the first time in 2024, 0.6%.</dd>
        </div>
      </dl>
      <details class="company-more">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          The published figures for each generation
        </summary>
        <div class="company-more-body">
          <Exportable title="Cannabis spending by generation, 15 states" note={groups.sources[0]?.covers}>
            <table class="data-table">
              <thead>
                <tr>
                  <th scope="col">Generation</th>
                  <th scope="col">Born</th>
                  <th scope="col">Share of all spending</th>
                  {GROUP_CATEGORIES.map((category) => (
                    <th scope="col" key={category}>
                      {category}
                    </th>
                  ))}
                  <th scope="col">Buy the same brand again</th>
                </tr>
              </thead>
              <tbody>
                {groups.generations.map((generation) => (
                  <tr key={generation.name}>
                    <th scope="row">{generation.name}</th>
                    <td>{generation.born}</td>
                    {[generation.spendingShare, generation.flower, generation.vape, generation.preRolls, generation.concentrates, generation.edibles, generation.sameBrandAgain].map((value, index) => (
                      <td key={index}>{value.toFixed(1)}%</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Exportable>
        </div>
      </details>
      <ul class="measure-notes">
        {groups.sources.filter((source) => !TARGET_SOURCES.includes(source.id)).map((source) => (
          <li key={source.id}>
            <strong>{source.name}.</strong> {source.covers}{' '}
            <a href={source.url} target="_blank" rel="noreferrer">
              Open the source
            </a>
          </li>
        ))}
        <li>
          <strong>Missouri Division of Cannabis Regulation, Cannabis Market Study, Phase 1, October 2026.</strong> What decides a purchase, medical and adult-use spending, and sales by district. The survey of use by age is described under <Link href="/local-demographics">Local demographics</Link>.
        </li>
      </ul>
    </section>
  );
}

function Loaded({ data, groups, market, path }: { data: DemographicData; groups: CustomerGroups; market: Market; path: string }) {
  const [choice, setChoice] = useState({ ...picked });
  const change = (next: Partial<typeof picked>): void => setChoice(Object.assign(picked, next) && { ...picked });
  const reach = REACHES.find((candidate) => candidate.id === choice.reach)!;
  const zips = within(data.zips, reach.miles);
  const locals = useMemo(() => localGroups(groups, data.useRates, market, zips), [groups, data, market, choice.reach]);
  const rows = useMemo(() => sexRows(groups, data.useRates, locals), [groups, data, locals]);
  if (locals.length === 0 || rows.length === 0) return <p class="empty">No figures on customer groups are loaded.</p>;
  const all = everyone(locals);
  const isNew = choice.who === 'new';
  const who = choice.who === 'new' ? 'all' : choice.who;
  const target = targetOf(groups, data.useRates, rows, who, choice.age);
  if (target === null) return <p class="empty">No figures on customer groups are loaded.</p>;
  const uses = sexUses(groups, data.useRates, who);
  const homes = zips
    .map((zip) => ({ zip, consumers: consumersIn(zip, uses, choice.age, 'all') }))
    .sort((a, b) => b.consumers - a.consumers || a.zip.zip.localeCompare(b.zip.zip))
    .slice(0, HOMES);
  const found = newConsumers(groups, zips);
  const crowded = [...zips].sort((a, b) => b.adults21Plus - a.adults21Plus).slice(0, 3).map((zip) => zip.zip);
  const nearest = homes.slice(0, 3).map((entry) => entry.zip.zip);
  const plans = isNew ? newPlans(groups, found, crowded) : plansFor(groups, target, all, nearest);
  const about = isNew
    ? { key: `new:${reach.id}`, name: 'Adults who have never tried cannabis and would consider it', words: 'people new to cannabis', place: placeOf(reach), homes: `The most live in ${crowded.join(', ')}.` }
    : { key: `${who}:${choice.age}:${reach.id}`, name: target.name, words: target.words, place: placeOf(reach), homes: `The most live in ${homes.slice(0, 3).map((entry) => `${entry.zip.zip} (${rounded(entry.consumers)})`).join(', ')}.` };
  const total = locals.reduce((sum, entry) => sum + entry.monthly, 0);
  const plansPlate = <GroupPlans plans={plans} about={about} rivals={groups.rivals} ticketOffers={groups.ticketOffers} path={path} />;

  return (
    <div class="demographics consumers customer-groups">
      <WhenClosed>
        <section class="plate group-picker" aria-label="Who to reach">
          <Choices label="Who to reach" id="groups-who" choices={WHO_CHOICES} chosen={choice.who} onChoose={(id) => change({ who: id })} />
          {!isNew && <Choices label="Age" id="groups-age" choices={AGES} chosen={choice.age} onChoose={(id) => change({ age: id })} />}
          <Choices label="Distance from the store" id="groups-reach" choices={REACHES} chosen={choice.reach} onChoose={(id) => change({ reach: id })} />
        </section>
      </WhenClosed>
      <Screens label="Customer groups">
        {isNew ? (
          <Screen id="new" title="New to cannabis" figure={rounded(found.wouldTry)} detail={`Adults ${placeOf(reach)} who would consider trying it`}>
            <NewConsumers groups={groups} data={data} zips={zips} found={found} place={placeOf(reach)} path={path} />
          </Screen>
        ) : (
          <Screen id="group" title={target.name} figure={rounded(target.consumers)} detail={`Consumers. ${dollars(target.monthly)} a month, ${dollars(target.perConsumer)} each`}>
            <Profile target={target} all={all} groups={groups} data={data} zips={zips} homes={homes} reach={reach} path={path} />
          </Screen>
        )}
        {isNew && (
          <Screen id="counted" title="Counted at Hi-Pointe" detail="What customers answered at the counter">
            <CountedHere path={path} />
          </Screen>
        )}
        <Screen id="promotions" title={isNew ? 'Promotions for new consumers' : `Promotions for ${target.words}`} figure={String(plans.length)} detail="Built from everything on this page">
          {plansPlate}
        </Screen>
        <Screen id="when" title="When to run it" detail="Traffic by hour, store hours and Hi-Pointe’s offers">
          <OpenHours standing={groups.standing} path={path} />
        </Screen>
        {isNew ? (
          <Screen id="count" title="How to count them" detail="Five things the store can record">
            <CountThem groups={groups} />
          </Screen>
        ) : (
          <Screen id="spending" title="Women and men of each age" figure={dollars(total)} detail={`A month, everyone ${placeOf(reach)}`}>
            <section class="plate">
              <header class="section-plate-head">
                <div>
                  <h2>What women and men of each age spend</h2>
                  <p class="basis">
                    <Kind measured={false} /> {dollars(total)} a month {placeOf(reach)}. The longer the bar, the more they spend. Colors show what the money goes to. Choose a bar to see that group.
                  </p>
                </div>
              </header>
              <Exportable
                title={`Estimated monthly spending by sex, age and category, ${placeOf(reach)}`}
                note="Estimated."
                rows={async () => ({
                  headers: ['Group', 'Consumers', 'Dollars a month', 'Dollars a month each', ...GROUP_CATEGORIES],
                  rows: rows.flatMap((row) => SEXES.map((sex) => [targetName(sex, row.band), rounded(row[sex].consumers), dollars(totalOf(row[sex].spend)), dollars(row[sex].monthly / row[sex].consumers), ...GROUP_CATEGORIES.map((category) => dollars(row[sex].spend[category]))])),
                })}
              >
                <SpendingRows rows={rows} chosen={choice} onChoose={change} />
              </Exportable>
            </section>
          </Screen>
        )}
        {!isNew && (
          <Screen id="to-reach" title="What stands out at each age" detail="The findings, with zip codes and products">
            <ToReach locals={locals} zips={zips} groups={groups} market={market} reach={reach} path={path} />
          </Screen>
        )}
        {!isNew && (
          <Screen id="deciders" title="What decides a purchase" detail="Price, potency, hours and strains, against each competitor">
            <Deciders market={market} zips={zips} reach={reach} groups={groups} path={path} />
          </Screen>
        )}
        {!isNew && (
          <Screen id="patients" title="What else changes spending" detail="Medical patients, education and age">
            <PatientSpending />
            <Differences groups={groups} />
          </Screen>
        )}
        <Screen id="how-figured" title="How these figures are made" detail="What is measured, what is estimated, and the sources">
          <Basis groups={groups} />
        </Screen>
      </Screens>
    </div>
  );
}

export function CustomerGroupsPage({ path }: { path: string }) {
  const { data, failed } = useDemographics();
  const { groups, failed: groupsFailed } = useCustomerGroups();
  const { market } = useMarket();
  if (failed || groupsFailed) return <p class="notice">The customer groups did not load. Reload this page.</p>;
  if (data === null || groups === null || market === null) return <p class="empty">Loading the customer groups.</p>;
  return <Loaded data={data} groups={groups} market={market} path={path} />;
}
