import { useState } from 'preact/hooks';
import type { CustomerGroups, ZipArea } from '../../../src/shared/api';
import { useCustomerReviews } from '../competitors-store';
import { whole } from '../customer-groups';
import type { DemographicData } from '../demographics-store';
import { rounded } from '../demographics/consumers';
import { count } from '../format';
import { usePhone } from '../phone';
import { createProject } from '../projects-store';
import { navigate } from '../router';
import { answersFor, type NewConsumers as Found } from '../target-groups';
import { AnswerBars, Part, Tile } from './GroupParts';
import { HomesMap } from './HomesMap';
import { PinButton } from './PinButton';
import { Screen, Screens, WhenClosed } from './Screens';

const LENGTHS = ['This is my first time', 'Less than a year', '1 to 5 years', 'More than 5 years'];

export function waysToCount(neverReturn: number): Array<{ title: string; text: string }> {
  return [
    { title: 'Ask how long each customer has used cannabis', text: `The counter form asks it and keeps the answers: “How long have you used cannabis?” ${LENGTHS.join('. ')}.` },
    { title: 'Count first-visit discounts every week', text: 'The counter form also asks if this is a first visit. The discounts given are a second way to check that number.' },
    { title: 'Keep the first purchase', text: 'The counter form records the category each new consumer buys first.' },
    { title: 'Count who comes back within 30, 90 and 180 days', text: `Across 1,060 dispensaries, ${(100 - neverReturn).toFixed(1)}% come back within 180 days.` },
    { title: 'Ask how they heard about the store', text: 'The counter form records it. This shows which ads and events bring new consumers in.' },
  ];
}

export function CountThem({ groups }: { groups: CustomerGroups }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const ways = waysToCount(groups.figures.neverReturn!);
  async function open(): Promise<void> {
    setBusy(true);
    const created = await createProject({
      kind: 'project',
      title: 'Count the customers who are new to cannabis',
      goal: 'Know how many customers are new to cannabis, what they buy first and how many come back.',
      eventDate: '',
      sections: [
        { heading: 'The question to ask', body: `How long have you used cannabis?\n${LENGTHS.join('\n')}` },
        { heading: 'What to compare it with', body: `${(100 - groups.figures.neverReturn!).toFixed(1)}% of first-time customers return to the same store within 180 days, across 1,060 dispensaries.\nWith a discount on the first visit, ${groups.figures.returnWithDiscount}% return. Without one, ${groups.figures.returnWithoutDiscount}%.` },
      ],
      tasks: ways.map((way) => `${way.title}.`),
    });
    setBusy(false);
    if (created === null) return setStatus('The project was not started. Try again.');
    navigate(`/workspace/projects/${created.id}`);
  }
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>How to count them at Hi-Pointe</h2>
          <p class="basis">Five things the store can start recording. Open them as a project to mark each one done.</p>
        </div>
        <button type="button" class="button button-small" disabled={busy} data-hint="Starts a project in the workspace with these five steps in it" onClick={() => void open()}>
          Open as a project
        </button>
      </header>
      {status !== '' && <p class="notice">{status}</p>}
      <ul class="finding-list">
        {ways.map((way) => (
          <li class="finding" key={way.title}>
            <div>
              <h3 class="finding-title">{way.title}</h3>
              <p class="finding-text">{way.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FirstVisitReviews() {
  const report = useCustomerReviews();
  const said = (report?.stores ?? []).flatMap((store) => [...store.praise, ...store.complaints].filter((point) => point.subject === 'First-visit discount').map((point) => ({ store: store.name, detail: point.detail })));
  if (said.length === 0) return null;
  return (
    <Part title="What reviewers say about first-visit discounts" measured note="Google reviews of the stores named here.">
      <ul class="plan-why">
        {said.map((entry) => (
          <li key={entry.store}>
            <strong>{entry.store}.</strong> {entry.detail}
          </li>
        ))}
      </ul>
    </Part>
  );
}

function ComesBack({ groups }: { groups: CustomerGroups }) {
  const { figures } = groups;
  return (
    <>
      <Part title="How many first-time customers come back" measured note="Share who return to the same store within six months, 1,060 dispensaries.">
        <AnswerBars
          answers={[
            { answer: 'With a discount on the first visit', share: figures.returnWithDiscount!, compared: null },
            { answer: 'Without a discount', share: figures.returnWithoutDiscount!, compared: null },
          ]}
        />
      </Part>
      <Part title="A small first discount against a large one" measured note="The same customers, followed for six months.">
        <table class="data-table discount-table">
          <thead>
            <tr>
              <th scope="col">Discount on the first visit</th>
              <th scope="col">Come back</th>
              <th scope="col">Spend in six months</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">1% to 10%</th>
              <td data-label="Come back">{figures.smallDiscountReturn}%</td>
              <td data-label="Spend in six months">${figures.smallDiscountDollars}</td>
            </tr>
            <tr>
              <th scope="row">50% or more</th>
              <td data-label="Come back">{figures.largeDiscountReturn}%</td>
              <td data-label="Spend in six months">${figures.largeDiscountDollars}</td>
            </tr>
          </tbody>
        </table>
      </Part>
      <Part title="Who comes back, by what they bought first" measured note="Share who return within six months.">
        <AnswerBars answers={answersFor(groups, 'new', 'comes-back')} />
      </Part>
      <FirstVisitReviews />
    </>
  );
}

export function NewConsumers({ groups, data, zips, found, place, path }: { groups: CustomerGroups; data: DemographicData; zips: ZipArea[]; found: Found; place: string; path: string }) {
  const phone = usePhone();
  const { figures } = groups;
  const countOf = (zip: ZipArea): number => (zip.adults21Plus * figures.wouldTry!) / 100;
  const most = [...zips].sort((a, b) => b.adults21Plus - a.adults21Plus).slice(0, 5);
  const first = (
    <Part title="What they would try first" measured note="Adults who do not use cannabis, national.">
      <AnswerBars answers={answersFor(groups, 'new', 'first-product')} />
    </Part>
  );
  const uses = (
    <Part title="What they use once they start" measured note="People in their first months of use, Canada. The line marks experienced consumers.">
      <AnswerBars answers={answersFor(groups, 'new', 'product')} compared="experienced" />
    </Part>
  );
  const why = (
    <Part title="Why they use it" measured note="People in their first months of use, Canada. The line marks experienced consumers.">
      <AnswerBars answers={answersFor(groups, 'new', 'reason')} compared="experienced" />
    </Part>
  );
  const who = (
    <Part title="Who would consider trying it" measured note="Share of each group that has never tried it and would consider it, national.">
      <AnswerBars answers={answersFor(groups, 'new', 'would-try')} />
    </Part>
  );
  const live = (
    <Part title="Where they live" measured={false} note="Adults 21 and older in each zip code × the share who have never tried it and would consider it.">
      <HomesMap data={data} zips={zips} countOf={countOf} words="adults who would consider trying cannabis" named={most.map((zip) => zip.zip)} />
      <ol class="homes-list">
        {most.map((zip, index) => (
          <li key={zip.zip}>
            <span class={`top-zip-rank top-${index + 1}`}>{index + 1}</span>
            <strong>{zip.zip}</strong>
            <span>{rounded(countOf(zip))}</span>
            <span>of {count(zip.adults21Plus)} adults 21 and older</span>
          </li>
        ))}
      </ol>
    </Part>
  );
  return (
    <section class="plate plate-marked group-profile">
      <WhenClosed>
        <header class="section-plate-head">
          <div>
            <h2>New to cannabis</h2>
            <p class="basis">Adults {place} who have never tried it and would, what they start with, and what brings them back.</p>
          </div>
          <PinButton
            item={{
              itemKey: `customer-groups:new:${zips.length}`,
              title: `New to cannabis: ${rounded(found.wouldTry)} adults ${place} would consider trying it`,
              detail: `Estimated. About ${rounded(found.firstUse)} adults here try it for the first time in a year. ${whole(found.womenShare)} of adults who try it for the first time are women.`,
              path,
            }}
          />
        </header>
        <div class="group-tiles">
          <Tile label="Never tried it and would consider it" figure={rounded(found.wouldTry)} detail={`${figures.wouldTry}% of adults 21 and older here`} measured={false} />
          <Tile label="Try it for the first time in a year" figure={rounded(found.firstUse)} detail={`${figures.firstUseShare}% of adults 21 and older here`} measured={false} />
          <Tile label="Are women, national" figure={whole(found.womenShare)} detail="Of adults who tried it for the first time in 2024" measured />
          <Tile label="Are 26 or older, national" figure={whole(found.olderShare)} detail="Of those 21 and older who tried it for the first time in 2024" measured />
          <Tile label="Do not return to the same store" figure={`${Math.round(figures.neverReturn!)}%`} detail="Of all first-time customers, within six months" measured />
        </div>
      </WhenClosed>
      {phone ? (
        <Screens label="New to cannabis">
          <Screen id="first" title="What they try first" detail="Edibles lead">
            {first}
            {uses}
          </Screen>
          <Screen id="why" title="Why they use it" detail="Against experienced consumers">
            {why}
          </Screen>
          <Screen id="who" title="Who would consider trying it" detail="By sex and age">
            {who}
          </Screen>
          <Screen id="live" title="Where they live" detail={`Most in ${most.slice(0, 3).map((zip) => zip.zip).join(', ')}`}>
            {live}
          </Screen>
          <Screen id="back" title="What brings them back" detail="First-visit discounts and second visits">
            <ComesBack groups={groups} />
          </Screen>
        </Screens>
      ) : (
        <div class="group-parts">
          <div>
            {first}
            {uses}
            {why}
          </div>
          <div>
            {live}
            {who}
            <ComesBack groups={groups} />
          </div>
        </div>
      )}
    </section>
  );
}
