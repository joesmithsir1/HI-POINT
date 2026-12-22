import type { ComponentChildren } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import type { CustomerGroups, Market, UseRate, ZipArea } from '../../../src/shared/api';
import { bandRate, ROUTES, type AgeBand } from '../../../src/shared/consumers';
import { deciders, dollars, everyone, GROUP_CATEGORIES, homesOf, leans, localGroups, menuFor, offersFor, reachouts, reasonsApply, totalOf, visitOf, whole, type LocalGroup } from '../customer-groups';
import { useCustomerGroups } from '../customer-groups-store';
import { longDate } from '../dates';
import { useDemographics, type DemographicData } from '../demographics-store';
import { REACHES, ROUTE_FACTS, rounded, within, type Reach } from '../demographics/consumers';
import { classBreaks, classOf, shadeOf } from '../demographics/measures';
import { mapFrame } from '../demographics/projection';
import { pictureOfSvg } from '../export/svg-picture';
import { count } from '../format';
import { useMarket } from '../market-store';
import { usePhone } from '../phone';
import { Exportable } from '../parts/Exportable';
import { PatientSpending } from '../parts/PatientSpending';
import { PinButton } from '../parts/PinButton';
import { Screen, Screens, WhenClosed } from '../parts/Screens';
import { Link, navigate } from '../router';
import { slugOf, withTrail } from '../trail';

const HOMES = 5;
const SHADES = 5;
const MAP_WIDE = 420;
const MAP_PAD = 8;

const placeOf = (reach: Reach): string => `${reach.label.toLowerCase()} of the store`;
const agesTitle = (band: AgeBand): string => `Ages ${band.label}`;

function Kind({ measured }: { measured: boolean }) {
  return <span class={`figure-kind${measured ? ' is-measured' : ''}`}>{measured ? 'Measured' : 'Estimated'}</span>;
}

function SpendingBlocks({ locals, chosen, onChoose }: { locals: LocalGroup[]; chosen: string; onChoose: (key: string) => void }) {
  const labelFrom = usePhone() ? 0.12 : 0.08;
  return (
    <div class="spend-blocks">
      <ul class="spend-key" aria-label="Colors">
        {GROUP_CATEGORIES.map((category) => (
          <li key={category}>
            <span class={`spend-swatch is-${slugOf(category)}`} aria-hidden="true" />
            {category}
          </li>
        ))}
      </ul>
      {locals.map((group) => (
        <button
          key={group.band.key}
          type="button"
          class="spend-block"
          aria-pressed={chosen === group.band.key}
          data-hint={`Shows what ages ${group.band.label} buy, where they live and what Hi-Pointe has for them`}
          onClick={() => onChoose(group.band.key)}
        >
          <span class="spend-block-name">
            <strong>{group.band.label}</strong>
            <span>{dollars(group.monthly)}</span>
          </span>
          <span class="spend-block-bar" style={{ height: `${Math.max(34, Math.round(group.monthlyShare * 340))}px` }}>
            {GROUP_CATEGORIES.map((category) => (
              <span key={category} class={`spend-part is-${slugOf(category)}`} style={{ width: `${group.mix[category] * 100}%` }} title={`${category}, ages ${group.band.label}: ${dollars(group.spend[category])} a month, ${whole(group.mix[category])} of what they spend`}>
                {group.mix[category] >= labelFrom && <span>{whole(group.mix[category])}</span>}
              </span>
            ))}
          </span>
        </button>
      ))}
    </div>
  );
}

function Tile({ label, figure, detail, measured }: { label: string; figure: string; detail: string; measured: boolean }) {
  return (
    <div class="group-tile">
      <p class="group-tile-label">{label}</p>
      <p class="group-tile-figure">{figure}</p>
      <p class="group-tile-detail">{detail}</p>
      <Kind measured={measured} />
    </div>
  );
}

function Part({ title, note, measured, children }: { title: string; note?: string; measured?: boolean; children: ComponentChildren }) {
  return (
    <section class="group-part">
      <h3>{title}</h3>
      {note !== undefined && (
        <p class="basis">
          {measured !== undefined && <Kind measured={measured} />} {note}
        </p>
      )}
      {children}
    </section>
  );
}

function HomesMap({ data, zips, band, named }: { data: DemographicData; zips: ZipArea[]; band: AgeBand; named: string[] }) {
  const svg = useRef<SVGSVGElement>(null);
  const frame = useMemo(() => mapFrame(Object.fromEntries(zips.map((zip) => [zip.zip, data.shapes[zip.zip] ?? []])), MAP_WIDE, MAP_PAD), [data.shapes, zips.length]);
  const values = zips.map((zip) => zip[band.key] ?? 0);
  const breaks = classBreaks(values, SHADES);
  const home = data.stores.find((store) => store.isHiPointe);
  const title = `Where consumers aged ${band.label} live, by zip code`;
  return (
    <Exportable title={title} table={false} picture={() => pictureOfSvg(svg.current!, title, 'Estimated monthly consumers. The zip codes with numbers have the most.', [])}>
      <svg class="zip-map homes-map" ref={svg} viewBox={`0 0 ${frame.width} ${frame.height.toFixed(0)}`} role="img" aria-label={title}>
        {zips.map((zip) => (
          <path key={zip.zip} class={`zip-shape zip-shade-${shadeOf(classOf(zip[band.key] ?? 0, breaks), breaks.length + 1, SHADES)}`} d={frame.path(data.shapes[zip.zip] ?? [])}>
            <title>{`${zip.zip}: an estimated ${rounded(zip[band.key] ?? 0)} consumers aged ${band.label}`}</title>
          </path>
        ))}
        {zips
          .filter((zip) => named.includes(zip.zip))
          .map((zip) => {
            const [x, y] = frame.point(zip.labelLongitude, zip.labelLatitude);
            return (
              <text key={zip.zip} class="zip-label homes-label" x={x.toFixed(1)} y={y.toFixed(1)} text-anchor="middle" dominant-baseline="middle">
                {zip.zip}
              </text>
            );
          })}
        {home !== undefined &&
          (() => {
            const [x, y] = frame.point(home.longitude, home.latitude);
            return (
              <g class="homes-store" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
                <path d="M0 -8L8 0L0 8L-8 0Z" />
                <title>Hi-Pointe Cannabis</title>
              </g>
            );
          })()}
      </svg>
    </Exportable>
  );
}

function Profile({ group, locals, groups, data, zips, rates, reach, path }: { group: LocalGroup; locals: LocalGroup[]; groups: CustomerGroups; data: DemographicData; zips: ZipArea[]; rates: UseRate[]; reach: Reach; path: string }) {
  const phone = usePhone();
  const all = everyone(locals);
  const visit = visitOf(groups, group.band);
  const homes = homesOf(zips, group.band, HOMES);
  const leaning = leans(group, all);
  const shown = leaning.length > 0 ? leaning.map((lean) => lean.category) : [[...GROUP_CATEGORIES].sort((a, b) => group.mix[b] - group.mix[a])[0]!];
  const offers = offersFor(groups.offers, group, all);
  const widest = Math.max(...GROUP_CATEGORIES.map((category) => Math.max(group.mix[category], all[category])));
  const buy = (
    <Part title="What they buy" measured={false} note="Share of what they spend. The line marks all consumers here.">
      <Exportable
        title={`What consumers aged ${group.band.label} buy, ${placeOf(reach)}`}
        note="Estimated."
        rows={async () => ({
          headers: ['Category', 'Share of what they spend', 'Share for all consumers', 'Estimated dollars a month', 'Estimated dollars a month each'],
          rows: GROUP_CATEGORIES.map((category) => [category, whole(group.mix[category]), whole(all[category]), dollars(group.spend[category]), dollars(group.perConsumer * group.mix[category])]),
        })}
      >
        <ul class="lean-list">
          {GROUP_CATEGORIES.map((category) => (
            <li key={category} title={`${category}: ${whole(group.mix[category])} of what they spend, ${whole(all[category])} for all consumers here`}>
              <span class="lean-name">{category}</span>
              <span class="lean-value">
                {whole(group.mix[category])}
                <span>{dollars(group.perConsumer * group.mix[category])} each</span>
              </span>
              <span class="lean-track">
                <span class={`lean-fill is-${slugOf(category)}`} style={{ width: `${(group.mix[category] / widest) * 100}%` }} />
                <span class="lean-mark" style={{ left: `${(all[category] / widest) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </Exportable>
    </Part>
  );
  const live = (
    <Part title="Where they live" measured={false} note="The zip codes with numbers have the most consumers that age.">
      <HomesMap data={data} zips={zips} band={group.band} named={homes.map((entry) => entry.zip.zip)} />
      <ol class="homes-list">
        {homes.map((entry) => (
          <li key={entry.zip.zip}>
            <strong>{entry.zip.zip}</strong>
            <span>{rounded(entry.consumers)}</span>
            <span>{whole(entry.share)} of consumers there</span>
          </li>
        ))}
      </ol>
    </Part>
  );
  const use = (
    <Part title="How they use it" measured note="Share of consumers that age, 22 states. One person can do more than one.">
      <ul class="lean-list">
        {ROUTES.map((route) => {
          const share = bandRate(rates, group.band, (rate) => rate[route]) ?? 0;
          return (
            <li key={route}>
              <span class="lean-name">{ROUTE_FACTS[route].verb.replace(' it', '').replace(/^./, (letter) => letter.toUpperCase())}</span>
              <span class="lean-value">{Math.round(share)}%</span>
              <span class="lean-track">
                <span class="lean-fill is-plain" style={{ width: `${share}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </Part>
  );
  const why = reasonsApply(group.band) ? (
    <Part title="Why they use it" measured note="Adults 50 and older who used cannabis in the past year, national.">
      <ul class="lean-list">
        {groups.reasons.slice(0, 6).map((entry) => (
          <li key={entry.reason}>
            <span class="lean-name">{entry.reason}</span>
            <span class="lean-value">{entry.share}%</span>
            <span class="lean-track">
              <span class="lean-fill is-plain" style={{ width: `${entry.share}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </Part>
  ) : null;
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
          {offers.map(({ offer, why }) => (
            <li key={`${offer.name}:${why}`}>
              <strong>{offer.gives}</strong>
              <span>{offer.name}</span>
              <span class="basis">{why}</span>
            </li>
          ))}
        </ul>
      )}
      <Link class="button button-small" href="/hi-pointe">
        Open Hi-Pointe’s menu
      </Link>
    </Part>
  );
  return (
    <section class="plate plate-marked group-profile">
      <header class="section-plate-head">
        <div>
          <h2>{agesTitle(group.band)}</h2>
          <p class="basis">
            {leaning.length > 0
              ? `They put more of their spending into ${leaning.map((lean) => lean.category.toLowerCase()).join(' and ')} than consumers overall.`
              : 'What they buy is close to the mix for all consumers.'}{' '}
            Figures cover the zip codes {placeOf(reach)} unless marked national.
          </p>
        </div>
        <PinButton
          item={{
            itemKey: `customer-groups:${group.band.key}:${reach.id}`,
            title: `Consumers aged ${group.band.label}: ${rounded(group.consumers)} people, ${dollars(group.monthly)} a month ${placeOf(reach)}`,
            detail: `Estimated. ${GROUP_CATEGORIES.map((category) => `${category}: ${whole(group.mix[category])}, ${dollars(group.spend[category])} a month`).join('. ')}.`,
            path,
          }}
        />
      </header>
      <WhenClosed>
        <div class="group-tiles">
          <Tile label="Consumers" figure={rounded(group.consumers)} detail={`${whole(group.consumerShare)} of consumers here`} measured={false} />
          <Tile label="Each spends a month" figure={dollars(group.perConsumer)} detail={`${whole(group.monthlyShare)} of all spending here`} measured={false} />
          <Tile label="Spent per visit, national" figure={visit.figure} detail={visit.detail} measured />
          <Tile label="Use on 20 or more days a month" figure={`${Math.round(group.daily)}%`} detail="Of consumers that age, 22 states" measured />
          <Tile label="Buy the same brand again, national" figure={`${Math.round(group.national.sameBrandAgain)}%`} detail="Of the brands they have bought" measured={false} />
        </div>
      </WhenClosed>
      {phone ? (
        <Screens label={agesTitle(group.band)}>
          <Screen id="buy" title="What they buy" detail={leaning.length > 0 ? `More ${leaning.map((lean) => lean.category.toLowerCase()).join(' and ')} than consumers overall` : 'Close to the mix for all consumers'}>
            {buy}
          </Screen>
          <Screen id="live" title="Where they live" detail={`Most in ${homes.slice(0, 3).map((entry) => entry.zip.zip).join(', ')}`}>
            {live}
          </Screen>
          <Screen id="use" title="How they use it" detail="Smoke, vape, dab or eat">
            {use}
          </Screen>
          {why !== null && (
            <Screen id="why" title="Why they use it" detail={groups.reasons.slice(0, 2).map((entry) => `${entry.reason}, ${entry.share}%`).join('. ')}>
              {why}
            </Screen>
          )}
          <Screen id="for-them" title="What Hi-Pointe has for them" detail={shown.map((category) => `${count(menuFor(groups.menu, category).products)} ${category}`).join(', ')}>
            {has}
          </Screen>
        </Screens>
      ) : (
        <div class="group-parts">
          <div>
            {buy}
            {use}
            {why}
          </div>
          <div>
            {live}
            {has}
          </div>
        </div>
      )}
    </section>
  );
}

function ToReach({ locals, zips, groups, market, reach, path }: { locals: LocalGroup[]; zips: ZipArea[]; groups: CustomerGroups; market: Market; reach: Reach; path: string }) {
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>Who to reach, and with what</h2>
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

function Deciders({ market, zips, reach }: { market: Market; zips: ZipArea[]; reach: Reach }) {
  const found = deciders(market, zips);
  const most = found[0]?.consumers ?? 1;
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>What decides a purchase</h2>
          <p class="basis">
            Estimated consumers {placeOf(reach)} who say each one affects what they buy. The shares are from the state’s survey of 1,200 Missouri consumers, applied to the congressional district each zip code is in. The survey does not break them out by age.
          </p>
        </div>
      </header>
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
        {groups.sources.map((source) => (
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
  const [reachId, setReachId] = useState(REACHES.at(-1)!.id);
  const [chosen, setChosen] = useState('');
  const phone = usePhone();
  const reach = REACHES.find((candidate) => candidate.id === reachId)!;
  const zips = within(data.zips, reach.miles);
  const locals = useMemo(() => localGroups(groups, data.useRates, market, zips), [groups, data, market, reachId]);
  if (locals.length === 0) return <p class="empty">No figures on customer groups are loaded.</p>;
  const largest = [...locals].sort((a, b) => b.monthly - a.monthly)[0]!;
  const group = locals.find((candidate) => candidate.band.key === chosen) ?? largest;
  const profile = (shown: LocalGroup) => <Profile group={shown} locals={locals} groups={groups} data={data} zips={zips} rates={data.useRates} reach={reach} path={path} />;
  const choose = (key: string): void => {
    if (!phone) return setChosen(key);
    navigate(withTrail(location.pathname, [slugOf(locals.find((entry) => entry.band.key === key)!.band.label)]));
  };
  const all = locals.reduce((sum, entry) => sum + entry.monthly, 0);

  return (
    <div class="demographics consumers customer-groups">
      <WhenClosed>
        <div class="field reach-switch">
          <span class="field-label" id="groups-reach-label">
            Zip codes counted, by distance from the store
          </span>
          <div class="segmented" role="group" aria-labelledby="groups-reach-label">
            {REACHES.map((candidate) => (
              <button key={candidate.id} type="button" class="segment" aria-pressed={candidate.id === reachId} onClick={() => setReachId(candidate.id)}>
                {candidate.label}
              </button>
            ))}
          </div>
        </div>
      </WhenClosed>
      <Screens label="Customer groups">
        <Screen id="spending" title="What each age group spends" figure={dollars(all)} detail={`A month, ${placeOf(reach)}`}>
          <section class="plate">
            <header class="section-plate-head">
              <div>
                <h2>
                  Ages {largest.band.label} spend the most: {dollars(largest.monthly)} of {dollars(all)} a month
                </h2>
                <p class="basis">
                  <Kind measured={false} /> The taller the row, the more that age group spends. Widths show what the money goes to.{phone ? '' : ' Choose a row to see that group below.'}
                </p>
              </div>
            </header>
            <Exportable
              title={`Estimated monthly spending by age and category, ${placeOf(reach)}`}
              note="Estimated."
              rows={async () => ({
                headers: ['Age', 'Consumers', 'Dollars a month', ...GROUP_CATEGORIES],
                rows: locals.map((entry) => [`Ages ${entry.band.label}`, rounded(entry.consumers), dollars(totalOf(entry.spend)), ...GROUP_CATEGORIES.map((category) => dollars(entry.spend[category]))]),
              })}
            >
              <SpendingBlocks locals={locals} chosen={phone ? '' : group.band.key} onChoose={choose} />
            </Exportable>
          </section>
        </Screen>
        {phone
          ? locals.map((entry) => (
              <Screen key={entry.band.key} id={slugOf(entry.band.label)} title={agesTitle(entry.band)} figure={rounded(entry.consumers)} detail={`Consumers. ${dollars(entry.perConsumer)} a month each`}>
                {profile(entry)}
              </Screen>
            ))
          : profile(group)}
        <Screen id="to-reach" title="Who to reach, and with what" detail="The findings, with zip codes and products">
          <ToReach locals={locals} zips={zips} groups={groups} market={market} reach={reach} path={path} />
        </Screen>
        <Screen id="deciders" title="What decides a purchase" detail="Price, potency, strain, testing and the rest">
          <Deciders market={market} zips={zips} reach={reach} />
        </Screen>
        <Screen id="patients" title="Medical patients" detail="What they spend against adult-use consumers">
          <PatientSpending />
        </Screen>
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
