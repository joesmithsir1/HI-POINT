import { useMemo, useState } from 'preact/hooks';
import type { CustomerGroups, GroupSource, Market, TargetFinding } from '../../../src/shared/api';
import { demandByZip, NEARBY } from '../best-targets';
import { useBestTargets } from '../best-targets-store';
import { dollars, GROUP_CATEGORIES, TARGET_SOURCES, whole } from '../customer-groups';
import { useCustomerGroups } from '../customer-groups-store';
import { longDate } from '../dates';
import { rounded } from '../demographics/consumers';
import { useDemographics } from '../demographics-store';
import { useMarket } from '../market-store';
import { ClosestOpen } from '../parts/ClosestOpen';
import { FirstLink } from '../parts/FirstLink';
import { GoalOptions } from '../parts/GoalOptions';
import { Part, Tile } from '../parts/GroupParts';
import { PinButton } from '../parts/PinButton';
import { StoreToBeat } from '../parts/StoreToBeat';
import { openScreen, Screen, Screens, WhenClosed } from '../parts/Screens';
import { usePhone } from '../phone';
import { Link } from '../router';
import { findingsFor, rankTargets, type RankedTarget } from '../target-moves';
import { useMonthlySales } from '../store-sales-store';
import { homeSpots } from '../store-to-beat';
import { slugOf } from '../trail';

const TOPICS: Array<{ topic: TargetFinding['topic']; title: string }> = [
  { topic: 'choose', title: 'What they like' },
  { topic: 'avoid', title: 'What puts them off' },
  { topic: 'when', title: 'When they shop' },
  { topic: 'reach', title: 'What brings them in' },
];

const MOST_FINDINGS = 3;
const PRICE_STUDY = 'price-response';

function Findings({ target, findings, sources }: { target: RankedTarget; findings: TargetFinding[]; sources: GroupSource[] }) {
  return (
    <div class="target-findings">
      {TOPICS.map(({ topic, title }) => {
        const found = findingsFor(findings, target.group, topic).slice(0, MOST_FINDINGS);
        return found.length === 0 ? null : (
          <Part key={topic} title={title}>
            <ul class="plan-why">
              {found.map((entry) => {
                const source = sources.find((each) => each.id === entry.sourceId);
                return (
                  <li key={entry.finding}>
                    {entry.finding}{' '}
                    {source !== undefined && (
                      <a class="target-source" href={source.url} target="_blank" rel="noreferrer" title={source.covers}>
                        {source.name.split(',')[0]}
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </Part>
        );
      })}
    </div>
  );
}

function Profile({ zips, targets, target, onChoose, findings, sources, path }: { zips: number; targets: RankedTarget[]; onChoose: (id: string) => void; target: RankedTarget; findings: TargetFinding[]; sources: GroupSource[]; path: string }) {
  const most = target.topZips[0]!.near;
  return (
    <section class="plate plate-marked">
      <div class="field">
        <label for="target-group">Group, by what they spend near Hi-Pointe</label>
        <select id="target-group" value={target.group.id} onChange={(event) => onChoose(event.currentTarget.value)}>
          {targets.map((each) => (
            <option key={each.group.id} value={each.group.id}>
              {each.group.name}: {dollars(each.near)} a month
            </option>
          ))}
        </select>
      </div>
      <header class="section-plate-head">
        <div>
          <h2>{target.group.name}</h2>
          <p class="basis">Everyone in the {zips} ZIP codes around the store. What they like, what puts them off, when they shop and what brings them in come from national studies. The ones about this age or sex are first.</p>
        </div>
        <PinButton
          item={{
            itemKey: `best-targets:${target.group.id}`,
            title: `${target.group.name}: ${dollars(target.near)} a month spent near Hi-Pointe`,
            detail: `${rounded(target.consumers)} consumers spend about ${dollars(target.spent)} a month, ${whole(target.elsewhere / target.spent)} of it at other dispensaries. Most near Hi-Pointe in ${target.topZips.slice(0, 3).map((zip) => zip.zip).join(', ')}.`,
            path,
          }}
        />
      </header>
      <div class="group-tiles">
        <Tile label="Consumers" figure={rounded(target.consumers)} detail="Used cannabis in the past month" measured={false} />
        <Tile label="Spend a month, together" figure={dollars(target.spent)} detail="Wherever they shop" measured={false} />
        <Tile label="Each spends a month" figure={dollars(target.spent / target.consumers)} detail="Wherever they shop" measured={false} />
        <Tile label="Spent at other dispensaries" figure={whole(target.elsewhere / target.spent)} detail={`${dollars(target.elsewhere)} a month`} measured={false} />
      </div>
      <div class="group-parts target-parts">
        <div>
          <Part title="Where they live" note={`What they spend from homes no more than ${NEARBY} miles farther from Hi-Pointe than from their closest dispensary.`} measured={false}>
            <ul class="lean-list">
              {target.topZips.map((zip) => (
                <li key={zip.zip}>
                  <span class="lean-name">{zip.zip}</span>
                  <span class="lean-value">{dollars(zip.near)} a month</span>
                  <span class="lean-track">
                    <span class="lean-fill is-plain" style={{ width: `${(zip.near / most) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
            <Link class="button button-small" href={`/map?who=${target.group.id}`}>
              See them on the map
            </Link>
          </Part>
        </div>
        <div>
          <Part title="What they buy" note="Share of what they spend." measured={false}>
            <ul class="lean-list">
              {GROUP_CATEGORIES.map((category) => (
                <li key={category}>
                  <span class="lean-name">{category}</span>
                  <span class="lean-value">{whole(target.mix[category])}</span>
                  <span class="lean-track">
                    <span class={`lean-fill is-${slugOf(category)}`} style={{ width: `${(target.mix[category] / Math.max(...Object.values(target.mix))) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </Part>
        </div>
      </div>
      <Findings target={target} findings={findings} sources={sources} />
    </section>
  );
}

function Basis({ sales, zips, groups, market }: { sales: number; zips: number; groups: CustomerGroups; market: Market }) {
  const year = market.districts.find((district) => district.holdsHiPointe)?.years.at(-1);
  const average = { year: year?.year, sales: (year?.salesPerDispensary ?? 0) / 12 };
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>How this is worked out</h2>
          <p class="basis">It runs again each time new menus load. Menus here are {groups.menuAsOf === null ? 'not dated' : `as of ${longDate(groups.menuAsOf)}`}.</p>
        </div>
      </header>
      <dl class="basis-steps">
        <div>
          <dt>What each group spends</dt>
          <dd>The figures on the Customer groups page, for each of {zips} ZIP codes.</dd>
        </div>
        <div>
          <dt>Hi-Pointe’s part of it</dt>
          <dd>The standard retail method for store choice: people split their spending among all the dispensaries, and the closer a store is the larger its part. How strongly Hi-Pointe draws is set so its total comes to {dollars(sales)} a month, the figure on the Missouri market data page. The average dispensary in its congressional district sold about {dollars(average.sales)} a month in {average.year}.</dd>
        </div>
        <div>
          <dt>The store to beat</dt>
          <dd>Points are spread evenly over each ZIP code, leaving out parks and water, and each one is matched to the closest of the area’s dispensaries in a straight line. A store’s homes to win are the points closest to it that are not much farther from Hi-Pointe.</dd>
        </div>
        <div>
          <dt>How the groups are ranked</dt>
          <dd>By what each one spends a month from homes no more than {NEARBY} miles farther from Hi-Pointe than from their closest dispensary. Those are the people who would not have to go out of their way.</dd>
        </div>
        <div>
          <dt>What it does not know</dt>
          <dd>Hi-Pointe’s costs and customers, and what it sells to each group. With sales by ZIP code and age, the estimates here can be replaced with what actually happened.</dd>
        </div>
      </dl>
      <ul class="measure-notes">
        {groups.sources
          .filter((source) => source.id !== PRICE_STUDY && [...TARGET_SOURCES, 'flowhub', 'first-visit'].includes(source.id))
          .map((source) => (
            <li key={source.id}>
              <strong>{source.name}.</strong> {source.covers}{' '}
              <a href={source.url} target="_blank" rel="noreferrer">
                Open the source
              </a>
            </li>
          ))}
      </ul>
    </section>
  );
}

export function BestTargetsPage({ path }: { path: string }) {
  const { data, failed: homesFailed } = useDemographics();
  const { groups, failed: groupsFailed } = useCustomerGroups();
  const { market, failed: marketFailed } = useMarket();
  const { found, failed: foundFailed } = useBestTargets();
  const phone = usePhone();
  const [chosen, setChosen] = useState<string | null>(null);
  const [part, setPart] = useState<string | null>(null);
  const sales = useMonthlySales();
  const zips = useMemo(() => (data === null || groups === null || market === null ? [] : demandByZip(data, groups, market, sales)), [data, groups, market, sales]);
  const spots = useMemo(() => (data === null ? {} : homeSpots(data)), [data]);
  const targets = useMemo(() => (zips.length === 0 ? [] : rankTargets(zips, spots)), [zips, spots]);
  if (homesFailed || groupsFailed || marketFailed || foundFailed) return <p class="notice">The best targets did not load. Reload this page.</p>;
  if (targets.length === 0 || data === null || groups === null || market === null || found === null) return <p class="empty">Working out the best targets.</p>;
  const target = targets.find((each) => each.group.id === chosen) ?? targets[0]!;
  const choose = (id: string): void => {
    setChosen(id);
    if (phone) openScreen([], 0, 'target');
    else setPart('target');
  };

  return (
    <div class="demographics consumers customer-groups best-targets">
      <WhenClosed>
        <FirstLink />
      </WhenClosed>
      <Screens parts part={part} onPart={setPart} label="Best targets">
        <Screen id="goal" title="Reach a sales goal" detail="Pick a goal. See who could get you there, how many it takes and what to do">
          <GoalOptions data={data} zips={zips} groups={groups} findings={found.findings} sales={sales} onGroup={choose} path={path} />
        </Screen>
        <Screen id="beat" title="Which store to take them from" detail="Pick who and what they buy. See the store to beat and how it compares">
          <StoreToBeat data={data} zips={zips} groups={groups} path={path} />
        </Screen>
        <Screen id="target" title="One group" detail="Where they live, what they like, what puts them off">
          <Profile zips={zips.length} targets={targets} target={target} onChoose={setChosen} findings={found.findings} sources={groups.sources} path={path} />
        </Screen>
        <Screen id="hours" title="When to be open" detail="The hours Hi-Pointe is the closest open store for the most people">
          <ClosestOpen data={data} zips={zips} groups={groups} found={found} path={path} />
        </Screen>
        <Screen id="basis" title="How this is worked out" detail="The method, the tests and the sources">
          <Basis sales={sales} zips={zips.length} groups={groups} market={market} />
        </Screen>
      </Screens>
    </div>
  );
}
