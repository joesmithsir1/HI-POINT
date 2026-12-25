import { useMemo, useState } from 'preact/hooks';
import type { CustomerGroups, GroupSource, Market, TargetFinding } from '../../../src/shared/api';
import { demandByZip, TESTED } from '../best-targets';
import { useBestTargets } from '../best-targets-store';
import { dollars, GROUP_CATEGORIES, roughly, sumOf, TARGET_SOURCES, whole } from '../customer-groups';
import { useCustomerGroups } from '../customer-groups-store';
import { longDate } from '../dates';
import { rounded } from '../demographics/consumers';
import { useDemographics } from '../demographics-store';
import { count } from '../format';
import { useMarket } from '../market-store';
import { ClosestOpen, FirstPrices } from '../parts/ClosestOpen';
import { Exportable } from '../parts/Exportable';
import { Part, Tile } from '../parts/GroupParts';
import { PinButton } from '../parts/PinButton';
import { StoreToBeat } from '../parts/StoreToBeat';
import { openScreen, Screen, Screens, WhenClosed } from '../parts/Screens';
import { usePhone } from '../phone';
import { createProject } from '../projects-store';
import { Link, navigate } from '../router';
import { bestPlan, findingsFor, leadersText, lowerForm, money, movesFor, planProject, totalGain, type BestPlan, type Move, type RankedTarget } from '../target-moves';
import { useTraffic } from '../traffic-store';
import { useMonthlySales } from '../store-sales-store';
import { slugOf } from '../trail';

const TOPICS: Array<{ topic: TargetFinding['topic']; title: string }> = [
  { topic: 'choose', title: 'What they like' },
  { topic: 'avoid', title: 'What puts them off' },
  { topic: 'when', title: 'When they shop' },
  { topic: 'reach', title: 'What brings them in' },
];

const MOST_FINDINGS = 3;

const lower = (name: string): string => name.replace(/^./, (letter) => letter.toLowerCase());

function Ranking({ plan, chosen, onChoose }: { plan: BestPlan; chosen: string; onChoose: (id: string) => void }) {
  const most = plan.targets[0]!.gain;
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>Who moves sales the most</h2>
          <p class="basis">Added sales a month from each group if every move with a figure is made. Press a group to see it and its plan.</p>
        </div>
      </header>
      <Exportable
        title="Best targets"
        note="Estimated."
        rows={async () => ({
          headers: ['Group', 'Added sales a month', 'Consumers', 'Spend a month, together', 'Spent at other dispensaries', 'ZIP codes with the most to gain'],
          rows: plan.targets.map((target) => [target.group.name, roughly(target.gain), rounded(target.consumers), dollars(target.spent), dollars(target.elsewhere), target.topZips.map((zip) => zip.zip).join(', ')]),
        })}
      >
        <ol class="target-ranks">
          {plan.targets.map((target) => (
            <li key={target.group.id}>
              <button type="button" class="target-rank" aria-pressed={target.group.id === chosen} data-hint={`Shows ${lower(target.group.name)} below`} onClick={() => onChoose(target.group.id)}>
                <span class="target-rank-name">{target.group.name}</span>
                <span class="target-rank-track">
                  <span class={plan.leaders.includes(target) ? 'is-first' : ''} style={{ width: `${(target.gain / most) * 100}%` }} />
                </span>
                <strong>{roughly(target.gain)}</strong>
                <span class="target-rank-spend">of {dollars(target.elsewhere)} they spend elsewhere</span>
              </button>
            </li>
          ))}
        </ol>
      </Exportable>
    </section>
  );
}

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

function Profile({ plan, target, findings, sources, path }: { plan: BestPlan; target: RankedTarget; findings: TargetFinding[]; sources: GroupSource[]; path: string }) {
  const most = target.topZips[0]!.gain;
  return (
    <section class="plate plate-marked">
      <header class="section-plate-head">
        <div>
          <h2>{target.group.name}</h2>
          <p class="basis">Everyone in the {plan.zips} ZIP codes around the store. What they like, what puts them off, when they shop and what brings them in come from national studies. The ones about this age or sex are first.</p>
        </div>
        <PinButton
          item={{
            itemKey: `best-targets:${target.group.id}`,
            title: `${target.group.name}: ${roughly(target.gain)} a month to gain`,
            detail: `${rounded(target.consumers)} consumers spend about ${dollars(target.spent)} a month, ${whole(target.elsewhere / target.spent)} of it at other dispensaries. Most to gain in ${target.topZips.slice(0, 3).map((zip) => zip.zip).join(', ')}.`,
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
          <Part title="Where they live" note="ZIP codes with the most sales for Hi-Pointe to gain." measured={false}>
            <ul class="lean-list">
              {target.topZips.map((zip) => (
                <li key={zip.zip}>
                  <span class="lean-name">{zip.zip}</span>
                  <span class="lean-value">{rounded(zip.consumers)} consumers</span>
                  <span class="lean-track">
                    <span class="lean-fill is-plain" style={{ width: `${(zip.gain / most) * 100}%` }} />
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

function MoveRow({ move, target, included, onInclude, path }: { move: Move; target: RankedTarget; included: boolean; onInclude: (on: boolean) => void; path: string }) {
  const id = `move-${move.id}`;
  return (
    <li class={`move${included ? ' is-in' : ''}`}>
      <div class="move-head">
        <input id={id} type="checkbox" checked={included} aria-label={`In the plan: ${move.title}`} onChange={(event) => onInclude(event.currentTarget.checked)} />
        <div>
          <label class="move-title" for={id}>
            {move.title}
          </label>
          <p class="move-does">{move.does}</p>
        </div>
        <div class="move-worth">
          {move.gain === null ? (
            <span class="move-unsized">No figure. The evidence is national.</span>
          ) : (
            <>
              <strong>{roughly(totalGain(move.gain))}</strong>
              <span>
                a month. {roughly(move.gain[target.group.id]!)} of it from {lower(target.group.name)}
              </span>
            </>
          )}
        </div>
      </div>
      <details class="company-more">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          Why, and how to do it
        </summary>
        <div class="company-more-body move-more">
          <div>
            <h4>Why</h4>
            <ul class="plan-why">
              {move.why.map((line) => (
                <li key={line}>{line}</li>
              ))}
              {move.gain !== null && (
                <li>
                  {roughly(move.low)} to {roughly(move.high)} a month across the {TESTED.length} versions tested.
                </li>
              )}
              {move.keep !== null && <li>It pays for itself if Hi-Pointe now keeps more than {Math.ceil(move.keep * 100)} cents of each dollar on these products after paying for them.</li>}
            </ul>
          </div>
          <div>
            <h4>How</h4>
            <ol class="move-steps">
              {move.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <div class="plan-actions">
              <Link class="button button-small" href={move.path}>
                See the data behind it
              </Link>
              <PinButton item={{ itemKey: `best-targets:move:${move.id}`, title: move.title, detail: `${move.does} ${move.gain === null ? '' : `About ${roughly(totalGain(move.gain))} a month in added sales, estimated.`}`.trim(), path }} />
            </div>
          </div>
          {move.lines.length > 0 && (
            <div class="move-lines">
              <Exportable title={move.title} note="Prices before tax.">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Product</th>
                      <th scope="col">Hi-Pointe’s price</th>
                      <th scope="col">Lowest nearby</th>
                      <th scope="col">Difference</th>
                      <th scope="col">Where</th>
                    </tr>
                  </thead>
                  <tbody>
                    {move.lines.map((line) => (
                      <tr key={`${line.brand}${line.formWeight}${line.listPrice}`}>
                        <th scope="row">
                          {line.brand}, {lowerForm(line.formWeight)}
                        </th>
                        <td data-label="Hi-Pointe’s price">{money(line.paid)}</td>
                        <td data-label="Lowest nearby">{money(line.lowestPrice)}</td>
                        <td data-label="Difference">{money(line.paid - line.lowestPrice)}</td>
                        <td data-label="Where">{line.lowestAt.replaceAll('; ', ', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Exportable>
            </div>
          )}
        </div>
      </details>
    </li>
  );
}

function Moves({ plan, target, left, onLeave, path }: { plan: BestPlan; target: RankedTarget; left: string[]; onLeave: (left: string[]) => void; path: string }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const shown = movesFor(plan.moves, target.group.id);
  const kept = shown.filter((move) => !left.includes(move.id));
  const sized = kept.filter((move) => move.gain !== null);
  const gain = sumOf(sized.map((move) => totalGain(move.gain!)));

  async function start(): Promise<void> {
    setBusy(true);
    const created = await createProject(planProject({ ...plan, leaders: [target] }, kept));
    setBusy(false);
    if (created === null) return setStatus('The project was not started. Try again.');
    navigate(`/workspace/projects/${created.id}`);
  }

  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>The plan for {lower(target.group.name)}</h2>
          <p class="basis">Moves with a figure are first. Uncheck any you do not want, and the total changes.</p>
        </div>
      </header>
      <div class="move-total">
        <p class="plan-worth-figure" role="status">
          {roughly(gain)}
        </p>
        <p class="plan-worth-text">
          added sales a month from every customer, before tax, with the {count(sized.length)} checked {sized.length === 1 ? 'move that has a figure' : 'moves that have a figure'}. That is {((gain / plan.sales) * 100).toFixed(1)}% more than Hi-Pointe’s sales now, set at {dollars(plan.sales)} a month.
        </p>
        <button type="button" class="button button-solid" disabled={busy || kept.length === 0} data-hint="Starts a project in the workspace with every checked move, its steps and its prices" onClick={() => void start()}>
          Put this plan in the workspace
        </button>
      </div>
      {status !== '' && <p class="notice">{status}</p>}
      <ul class="moves">
        {shown.map((move) => (
          <MoveRow key={move.id} move={move} target={target} included={!left.includes(move.id)} onInclude={(on) => onLeave(on ? left.filter((id) => id !== move.id) : [...left, move.id])} path={path} />
        ))}
      </ul>
    </section>
  );
}

function Basis({ plan, groups, market }: { plan: BestPlan; groups: CustomerGroups; market: Market }) {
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
          <dd>The figures on the Customer groups page, for each of {plan.zips} ZIP codes.</dd>
        </div>
        <div>
          <dt>Hi-Pointe’s part of it</dt>
          <dd>The standard retail method for store choice: people split their spending among all the dispensaries, and the closer a store is the larger its part. How strongly Hi-Pointe draws is set so its total comes to {dollars(plan.sales)} a month, the figure on the Missouri market data page. The average dispensary in its congressional district sold about {dollars(average.sales)} a month in {average.year}.</dd>
        </div>
        <div>
          <dt>The store to beat</dt>
          <dd>Points are spread evenly over each ZIP code, leaving out parks and water, and each one is matched to the closest of the area’s dispensaries in a straight line. A store’s homes to win are the points closest to it that are not much farther from Hi-Pointe.</dd>
        </div>
        <div>
          <dt>What a lower price brings</dt>
          <dd>A study of every legal sale in Washington State found that when one store lowers its price by 1%, it sells about {groups.figures.priceResponse!.toFixed(1)}% more of that product. The figures here are after the lower price. They count on competitors keeping their prices.</dd>
        </div>
        <div>
          <dt>How sure the ranking is</dt>
          <dd>
            The whole calculation was run {TESTED.length} times with different settings for distance and price. {leadersText(plan)} {plan.leaders.length === 1 ? 'was' : 'were'} at the top in {plan.steady} of the {TESTED.length}.
          </dd>
        </div>
        <div>
          <dt>What it does not know</dt>
          <dd>Hi-Pointe’s costs and customers, and what it sells to each group. With sales by ZIP code and age, the estimates here can be replaced with what actually happened.</dd>
        </div>
      </dl>
      <ul class="measure-notes">
        {groups.sources
          .filter((source) => [...TARGET_SOURCES, 'flowhub', 'first-visit'].includes(source.id))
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
  const { traffic, failed: trafficFailed } = useTraffic();
  const phone = usePhone();
  const [chosen, setChosen] = useState<string | null>(null);
  const [left, setLeft] = useState<string[]>([]);
  const [part, setPart] = useState<string | null>(null);
  const monthlySales = useMonthlySales();
  const zips = useMemo(() => (data === null || groups === null || market === null ? [] : demandByZip(data, groups, market, monthlySales)), [data, groups, market, monthlySales]);
  const plan = useMemo(() => (zips.length === 0 || groups === null || found === null || (traffic === null && !trafficFailed) ? null : bestPlan({ zips, groups, found, traffic })), [zips, groups, found, traffic, trafficFailed]);
  if (homesFailed || groupsFailed || marketFailed || foundFailed) return <p class="notice">The best targets did not load. Reload this page.</p>;
  if (plan === null || data === null || groups === null || market === null || found === null) return <p class="empty">Working out the best targets.</p>;
  const target = plan.targets.find((each) => each.group.id === chosen) ?? plan.targets[0]!;
  const choose = (id: string): void => {
    setChosen(id);
    if (phone) openScreen([], 0, 'target');
    else setPart('target');
  };
  const leading = sumOf(plan.leaders.map((each) => each.gain));

  return (
    <div class="demographics consumers customer-groups best-targets">
      <WhenClosed>
        <section class="plate plate-marked target-answer">
          <div>
            <h2>{leadersText(plan)} move Hi-Pointe’s sales the most</h2>
            <p>
              They spend about {dollars(sumOf(plan.leaders.map((each) => each.spent)))} a month on cannabis, and {whole(sumOf(plan.leaders.map((each) => each.elsewhere)) / sumOf(plan.leaders.map((each) => each.spent)))} of it goes to other dispensaries. The moves with a figure add about {roughly(plan.gain)} a month from every customer, and {whole(leading / plan.gain)} of that comes from {plan.leaders.length === 1 ? 'this group' : `these ${plan.leaders.length === 2 ? 'two' : plan.leaders.length} groups`}.
            </p>
          </div>
        </section>
      </WhenClosed>
      <Screens parts part={part} onPart={setPart} label="Best targets">
        <Screen id="beat" title="Which store to take them from" detail="Pick who and what they buy. See the store to beat and what to match">
          <StoreToBeat data={data} zips={zips} groups={groups} path={path} />
        </Screen>
        <Screen id="who" title="Who moves sales the most" detail={leadersText(plan)}>
          <Ranking plan={plan} chosen={target.group.id} onChoose={choose} />
        </Screen>
        <Screen id="target" title={target.group.name} figure={roughly(target.gain)} detail="Where they live, what they like, what puts them off">
          <Profile plan={plan} target={target} findings={found.findings} sources={groups.sources} path={path} />
        </Screen>
        <Screen id="plan" title="The plan" detail="Hours, first prices, what to do and what it could add">
          <ClosestOpen data={data} zips={zips} groups={groups} found={found} path={path} />
          <FirstPrices data={data} zips={zips} groups={groups} />
          <Moves plan={plan} target={target} left={left} onLeave={setLeft} path={path} />
        </Screen>
        <Screen id="basis" title="How this is worked out" detail="The method, the tests and the sources">
          <Basis plan={plan} groups={groups} market={market} />
        </Screen>
      </Screens>
    </div>
  );
}
