import { useMemo, useRef, useState } from 'preact/hooks';
import type { CustomerGroups, TargetFinding } from '../../../src/shared/api';
import { NEARBY, TARGET_GROUPS, type ZipDemand } from '../best-targets';
import { dollars, GROUP_CATEGORIES, roughly, whole } from '../customer-groups';
import type { DemographicData } from '../demographics-store';
import { rounded } from '../demographics/consumers';
import { count } from '../format';
import { basketWords, bestByCategory, exactly, GOALS, goalOptions, goalProject, KEPT, matchCost, oneIn, optionId, optionName, splitPart, stepsFor, topZipsOf, visitsADay, type Basket, type GoalOption } from '../goal-options';
import { joined, NOUN } from '../menu-fit';
import { usePhone } from '../phone';
import { createProject } from '../projects-store';
import { navigate } from '../router';
import { useStoreMatches } from '../store-matches-store';
import { homeSpots, placeName } from '../store-to-beat';
import { findingFor, money } from '../target-moves';
import { adAreas } from '../win-area';
import { Choices } from './Choices';
import { Exportable } from './Exportable';
import { Part, Tile } from './GroupParts';
import { PinButton } from './PinButton';

const TOPICS: Array<TargetFinding['topic']> = ['choose', 'when', 'reach'];
const BASKETS: Array<{ id: Basket; label: string }> = [
  { id: 'category', label: 'Only that category' },
  { id: 'all', label: 'Everything they buy' },
];
const GOAL_CHOICES = GOALS.map((percent) => ({ id: String(percent), label: `${percent}%` }));

const PLACES = 4;

const picked: { percent: string; basket: Basket; id: string | null } = { percent: '15', basket: 'category', id: null };

const shade = (part: number): number => (part > 1 ? 0 : Math.round(8 + 62 * Math.max(0, 1 - part / 0.4)));

function WhatItTakes({ option, basket, percent, goal, data, zips, groups, findings, onGroup, path }: { option: GoalOption; basket: Basket; percent: number; goal: number; data: DemographicData; zips: ZipDemand[]; groups: CustomerGroups; findings: TargetFinding[]; onGroup: (id: string) => void; path: string }) {
  const { matches } = useStoreMatches();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const spots = useMemo(() => homeSpots(data), [data]);
  const steps = useMemo(() => (matches === null ? null : stepsFor(option, zips, spots, groups, matches)), [option, zips, spots, groups, matches]);
  const places = useMemo(() => (steps === null ? [] : steps.rivals.map((rival) => adAreas(data, rival, NEARBY).flatMap((area) => area.names).slice(0, PLACES))), [steps, data]);
  const noun = NOUN[option.category];
  const known = TOPICS.flatMap((topic) => findingFor(findings, option.group, topic)?.finding ?? []);
  const nameOf = (id: number): string => data.stores.find((store) => store.id === id)?.name ?? '';
  const back = option.needed / option.firstVisits;
  const enough = option.part <= 1;
  const answer = enough
    ? `About ${rounded(option.needed)} of them have to become regular customers and spend ${dollars(option.each)} a month at Hi-Pointe on ${basketWords(option, basket)}. That is ${oneIn(option.part).toLowerCase()} of those nearby.`
    : `There are not enough of them nearby to reach the goal alone. It would take ${rounded(option.needed)}, and about ${rounded(option.nearby)} live nearby.`;

  async function start(): Promise<void> {
    setBusy(true);
    const created = await createProject(goalProject(option, steps!, { percent, goal, basket, names: matches!.names, nameOf, firstVisit: groups.firstVisitOffers, findings: known, places }));
    setBusy(false);
    if (created === null) return setStatus('The project was not started. Try again.');
    navigate(`/workspace/projects/${created.id}/board`);
  }

  return (
    <div class="goal-takes">
      <header class="section-plate-head">
        <div>
          <h3>{optionName(option)}</h3>
          <p class="goal-answer">{answer}</p>
        </div>
        <PinButton item={{ itemKey: `goal:${percent}:${basket}:${option.id}`, title: `${percent}% more sales: ${optionName(option)}`, detail: answer, path }} />
      </header>
      <div class="group-tiles">
        <Tile label="New regular customers" figure={rounded(option.needed)} detail={`Of about ${rounded(option.nearby)} nearby`} measured={false} />
        <Tile label="Each spends a month" figure={dollars(option.each)} detail={basket === 'all' ? `${dollars(option.onCategory)} of it on ${noun}` : `On ${noun}. ${option.group.sex === 'men' ? 'Men' : 'Women'} spend $${Math.round(option.visit)} a visit`} measured={false} />
        <Tile label="First visits to get them" figure={rounded(option.firstVisits)} detail={`${whole(back)} of first-time customers come back within six months`} measured={false} />
        <Tile label="More visits a day" figure={count(Math.round(visitsADay(goal, option.visit)))} detail={`At $${Math.round(option.visit)} a visit`} measured={false} />
      </div>
      {steps === null || matches === null ? (
        <p class="empty">Loading the nearby prices and brands.</p>
      ) : (
        <>
          <h3 class="goal-steps-title">What to do to get them</h3>
          <ol class="goal-steps">
            <li>
              <h4>Advertise where they live</h4>
              <p>ZIP codes {joined(topZipsOf(steps.rivals))} first. What they spend a month on {noun}, by the store they live closest to:</p>
              <ul>
                {steps.rivals.map((rival, index) => (
                  <li key={rival.place.key}>
                    {placeName(rival.place, matches.names)}: <strong>{roughly(rival.spend)}</strong> in {joined(places[index]!)}
                  </li>
                ))}
              </ul>
            </li>
            <li>
              <h4>What they pay less for nearby</h4>
              {steps.prices.length === 0 ? (
                <p>Nothing on both menus costs less at the stores near them.</p>
              ) : (
                <>
                  <ul>
                    {steps.prices.map((row) => (
                      <li key={`${row.product}${row.price}`}>
                        {row.product}: {money(row.price)} here, {money(row.lowest)} there. {matchCost(row)}.
                      </li>
                    ))}
                  </ul>
                  <p>That is if Hi-Pointe keeps {whole(KEPT)} of the price now, after paying for the product.</p>
                </>
              )}
            </li>
            <li>
              <h4>Add these brands</h4>
              {steps.brands.length === 0 ? (
                <p>Hi-Pointe carries every {noun} brand sold at three or more nearby competitors.</p>
              ) : (
                <ul>
                  {steps.brands.map((row) => (
                    <li key={row.brand}>
                      {row.brand}, at {row.stores} nearby competitors from {money(row.lowest)}
                    </li>
                  ))}
                </ul>
              )}
            </li>
            <li>
              <h4>Get the second visit</h4>
              <p>{whole(1 - back)} of first-time customers do not come back within six months. What Hi-Pointe gives now:</p>
              <ul>
                {groups.firstVisitOffers.map((offer) => (
                  <li key={offer.name}>
                    {offer.name}: {offer.gives.replace(/^./, (letter) => letter.toLowerCase())}
                  </li>
                ))}
              </ul>
            </li>
            <li class="goal-know">
              <h4>Know this about them</h4>
              <ul>
                {known.map((finding) => (
                  <li key={finding}>{finding}</li>
                ))}
              </ul>
            </li>
          </ol>
          <div class="goal-actions">
            <button type="button" class="button button-solid" disabled={busy} data-hint="Starts a project in the workspace with these numbers, brands and ZIP codes" onClick={() => void start()}>
              Put this in the workspace
            </button>
            <button type="button" class="button" data-hint={`Shows where ${option.group.name.toLowerCase()} live and what they like`} onClick={() => onGroup(option.group.id)}>
              More about {option.group.name.toLowerCase()}
            </button>
          </div>
        </>
      )}
      {status !== '' && <p class="notice">{status}</p>}
    </div>
  );
}

export function GoalOptions({ data, zips, groups, findings, sales, onGroup, path }: { data: DemographicData; zips: ZipDemand[]; groups: CustomerGroups; findings: TargetFinding[]; sales: number; onGroup: (id: string) => void; path: string }) {
  const phone = usePhone();
  const takes = useRef<HTMLDivElement>(null);
  const [choice, setChoice] = useState({ ...picked });
  const change = (next: Partial<typeof picked>): void => setChoice({ ...Object.assign(picked, next) });
  const percent = Number(choice.percent);
  const goal = (sales * percent) / 100;
  const options = useMemo(() => goalOptions(zips, homeSpots(data), groups, data.useRates, goal, choice.basket), [zips, data, groups, goal, choice.basket]);
  const best = bestByCategory(options);
  const option = options.find((each) => each.id === choice.id) ?? best[0];
  if (option === undefined) return null;
  const choose = (id: string): void => {
    change({ id });
    if (phone) requestAnimationFrame(() => takes.current?.scrollIntoView({ block: 'start' }));
  };
  const top = best[0]!;
  const split = splitPart(best, goal);
  return (
    <section class="plate plate-marked goal-options">
      <header class="section-plate-head">
        <div>
          <h2>
            {percent}% more is {exactly(goal)} a month. Start with {top.group.name.toLowerCase()} who buy {NOUN[top.category]}
          </h2>
          <p class="basis">
            From {dollars(sales)} a month now. Each option below reaches the whole goal alone.
          </p>
        </div>
      </header>
      <div class="group-picker goal-picker" role="group" aria-label="The goal">
        <Choices label="Raise sales by" id="goal-percent" choices={GOAL_CHOICES} chosen={choice.percent} onChoose={(id) => change({ percent: id })} />
        <Choices label="What they would buy at Hi-Pointe" id="goal-basket" choices={BASKETS} chosen={choice.basket} onChoose={(basket) => change({ basket })} />
      </div>
      <Part title="The best group for each category" measured={false} note={`The bar is the part of the group nearby that has to become regular customers. ${phone ? 'Tap' : 'Press'} one to see what it takes.`}>
        <ol class="target-ranks goal-ranks">
          {best.map((each) => (
            <li key={each.id}>
              <button type="button" class="target-rank" aria-pressed={each.id === option.id} data-hint={`Shows what it takes to win ${optionName(each).toLowerCase()}`} onClick={() => choose(each.id)}>
                <span class="target-rank-name">
                  {each.category}: {each.group.name.toLowerCase()}
                </span>
                <span class="target-rank-track">
                  <span class={each === top ? 'is-first' : ''} style={{ width: `${Math.min(1, each.part) * 100}%` }} />
                </span>
                <strong>{oneIn(each.part)}</strong>
                <span class="target-rank-spend">
                  {rounded(each.needed)} people at {dollars(each.each)} a month
                </span>
              </button>
            </li>
          ))}
        </ol>
        {split <= 1 && (
          <p class="goal-split">
            Or split it across all five: about {oneIn(split)} of each group, buying only that category.
          </p>
        )}
      </Part>
      <div ref={takes} class="goal-anchor">
        <WhatItTakes key={`${option.id}${percent}${choice.basket}`} option={option} basket={choice.basket} percent={percent} goal={goal} data={data} zips={zips} groups={groups} findings={findings} onGroup={onGroup} path={path} />
      </div>
      <Part title="Every option" measured={false} note={`New regular customers needed, and how many that is of those nearby. A brighter square is easier to reach. ${phone ? 'Tap' : 'Press'} a square to see what it takes.`}>
        <Exportable
          title={`New regular customers needed to raise sales ${percent}%`}
          note={`Each option reaches ${exactly(goal)} a month alone. Estimated.`}
          rows={async () => ({
            headers: ['Group', 'Category', 'New regular customers needed', 'Nearby', 'Part of those nearby', 'Each spends a month', 'First visits to get them'],
            rows: options.map((each) => [each.group.name, each.category, rounded(each.needed), rounded(each.nearby), oneIn(each.part), dollars(each.each), rounded(each.firstVisits)]),
          })}
        >
          <table class="goal-grid">
            <thead>
              <tr>
                <th scope="col">
                  <span class="visually-hidden">Group</span>
                </th>
                {GROUP_CATEGORIES.map((category) => (
                  <th key={category} scope="col">
                    {category}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TARGET_GROUPS.map((group) => (
                <tr key={group.id}>
                  <th scope="row">{group.name}</th>
                  {GROUP_CATEGORIES.map((category) => {
                    const each = options.find((entry) => entry.id === optionId(group, category));
                    if (each === undefined) return <td key={category} />;
                    return (
                      <td key={category}>
                        <button type="button" aria-pressed={each.id === option.id} aria-label={`${optionName(each)}: ${rounded(each.needed)} people, ${oneIn(each.part).toLowerCase()} of those nearby`} data-hint="Shows what it takes, above" style={{ '--shade': `${shade(each.part)}%` }} onClick={() => choose(each.id)}>
                          {each.part <= 1 && <strong>{rounded(each.needed)}</strong>}
                          <span>{oneIn(each.part)}</span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Exportable>
      </Part>
      <p class="basis">
        Nearby means no more than {NEARBY} miles farther from Hi-Pointe than from their closest dispensary, in a straight line. The best group is the one that takes the fewest new customers, where 1 in 10 of those nearby or fewer is enough. Where no group has that many, it is the one that takes the smallest part. Some of them already shop at Hi-Pointe, and the site cannot tell which. What each group spends and buys comes from national sales by age and sex. Flower and pre-rolls both count everyone who smokes cannabis, so fewer of them buy pre-rolls than shown.
      </p>
    </section>
  );
}
