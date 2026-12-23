import { useState } from 'preact/hooks';
import type { GroupOffer, RivalCategory } from '../../../src/shared/api';
import { centralIsoDate } from '../../shared/central-time';
import { useAreaEvents } from '../area-events-store';
import { dollars } from '../customer-groups';
import { count } from '../format';
import { createProject } from '../projects-store';
import { occasions, type Occasion } from '../open-hours';
import { navigate } from '../router';
import { useTeams } from '../teams-store';
import { DISCOUNTS, projectFrom, rivalsIn, WINS, worthOf, type Plan, type Worth } from '../target-groups';
import { Choices } from './Choices';
import { PinButton } from './PinButton';
import { Screen, Screens, WhenClosed } from './Screens';

interface About {
  key: string;
  name: string;
  words: string;
  place: string;
  homes: string;
}

function RivalBars({ rivals, plan, discount }: { rivals: RivalCategory[]; plan: Plan; discount: number }) {
  const most = Math.max(discount, 50, ...rivals.map((rival) => rival.deepest));
  return (
    <div class={`plan-rivals${plan.categories.length > 1 ? ' is-wide' : ''}`}>
      {plan.categories.map((category) => (
        <div key={category}>
          <h4>{category} on promotion now</h4>
          <ul class="rival-list">
            {rivalsIn(rivals, category).map((rival) => (
              <li key={rival.store}>
                <span class="rival-name">{rival.store}</span>
                <span class="rival-value">
                  {rival.onPromotion === 0 ? 'None now' : rival.deepest === 0 ? 'Bundles only' : `Up to ${rival.deepest}% off`}
                  <span>
                    {count(rival.onPromotion)} of {count(rival.products)} products
                  </span>
                </span>
                <span class="lean-track">
                  <span class="lean-fill is-plain" style={{ width: `${(rival.deepest / most) * 100}%` }} />
                  {discount > 0 && <span class="rival-ours" style={{ left: `${(discount / most) * 100}%` }} />}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {discount > 0 && (
        <p class="basis plan-line-key">
          <span class="rival-ours-key" aria-hidden="true" /> {discount}% off, the discount chosen above
        </p>
      )}
    </div>
  );
}

function WorthBar({ plan, worth, win }: { plan: Plan; worth: Worth; win: number }) {
  const kept = worth.shelf === 0 ? 0 : (worth.sales / worth.shelf) * 100;
  return (
    <div class="plan-worth">
      <p class="plan-worth-figure">{dollars(worth.sales)}</p>
      <p class="plan-worth-text">
        in sales {plan.period}, before tax, if {win}% of them ({count(Math.round(worth.people))} people) {plan.basis}
      </p>
      <div class="worth-bar" aria-hidden="true">
        <span class="worth-kept" style={{ width: `${kept}%` }} />
        <span class="worth-given" style={{ width: `${100 - kept}%` }} />
      </div>
      <dl class="worth-parts">
        <div>
          <dt>At shelf prices</dt>
          <dd>{dollars(worth.shelf)}</dd>
        </div>
        <div>
          <dt>Given up in discounts</dt>
          <dd>{dollars(worth.given)}</dd>
        </div>
      </dl>
    </div>
  );
}

function PlanCard({ plan, about, rivals, discount, win, occasion, ticketOffers, path }: { plan: Plan; about: About; rivals: RivalCategory[]; discount: number; win: number; occasion: Occasion | undefined; ticketOffers: GroupOffer[]; path: string }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const worth = worthOf(plan, win, discount);
  const relevant = plan.categories.flatMap((category) => rivalsIn(rivals, category));

  async function open(): Promise<void> {
    setBusy(true);
    const project = projectFrom(plan, { ...about, rivals: relevant, ticketOffers, worth, discount, win, occasion });
    const created = await createProject(project);
    setBusy(false);
    if (created === null) return setStatus('The project was not started. Try again.');
    navigate(`/workspace/projects/${created.id}`);
  }

  return (
    <article class="plan">
      <header class="plan-head">
        <div>
          <h3>{plan.title}</h3>
          <p class="plan-offer">{plan.offer(discount, occasion?.onDate)}</p>
          {occasion !== undefined && <p class="plan-date">{occasion.text}</p>}
        </div>
        <div class="plan-actions">
          <button type="button" class="button button-small" disabled={busy} data-hint="Starts a project in the workspace with this plan written into it" onClick={() => void open()}>
            {occasion === undefined ? 'Open as a project' : 'Open as an event'}
          </button>
          <PinButton
            item={{
              itemKey: `customer-groups:plan:${plan.id}:${about.key}:${discount}:${win}`,
              title: `${plan.title}: ${dollars(worth.sales)} ${plan.period}`,
              detail: `${plan.offer(discount)} Estimated for ${about.words} ${about.place}, if ${win}% ${plan.basis}.`,
              path,
            }}
          />
        </div>
      </header>
      {status !== '' && <p class="notice">{status}</p>}
      <div class="plan-body">
        <WorthBar plan={plan} worth={worth} win={win} />
        <div>
          <h4>Why it fits them</h4>
          <ul class="plan-why">
            {plan.why.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        {plan.categories.length > 0 && <RivalBars rivals={rivals} plan={plan} discount={discount} />}
        {plan.running.length > 0 && (
          <div>
            <h4>What Hi-Pointe already gives</h4>
            <ul class="group-offers">
              {plan.running.map((offer) => (
                <li key={offer.name}>
                  <strong>{offer.gives}</strong>
                  <span>{offer.name}</span>
                  <span class="basis">{offer.who}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </article>
  );
}

export function GroupPlans({ plans, about, rivals, ticketOffers, path }: { plans: Plan[]; about: About; rivals: RivalCategory[]; ticketOffers: GroupOffer[]; path: string }) {
  const [discount, setDiscount] = useState(20);
  const [win, setWin] = useState(2);
  const [tied, setTied] = useState('');
  const { teams } = useTeams();
  const { events } = useAreaEvents();
  const dates = occasions(teams ?? [], events ?? [], centralIsoDate(Math.floor(Date.now() / 1000)));
  const occasion = dates.find((entry) => entry.id === tied);
  const card = (plan: Plan) => <PlanCard key={`${plan.id}:${about.key}`} plan={plan} about={about} rivals={rivals} discount={discount} win={win} occasion={occasion} ticketOffers={ticketOffers} path={path} />;
  return (
    <section class="plate plate-marked group-plans">
      <WhenClosed>
        <header class="section-plate-head">
          <div>
            <h2>Promotions for {about.words}</h2>
            <p class="basis">Built from what they buy, what they spend, what makes them choose, where they live and what competitors have on promotion. Change the discount or the share, and every plan changes with it.</p>
          </div>
        </header>
      </WhenClosed>
      <div class="map-controls">
        <Choices label="Discount" id="plan-discount" choices={DISCOUNTS.map((value) => ({ id: String(value), label: value === 0 ? 'None' : `${value}%` }))} chosen={String(discount)} onChoose={(id) => setDiscount(Number(id))} />
        <Choices label="Share of them who buy" id="plan-share" choices={WINS.map((value) => ({ id: String(value), label: `${value}%` }))} chosen={String(win)} onChoose={(id) => setWin(Number(id))} />
        {dates.length > 0 && (
          <div class="field map-products plan-date-field">
            <label class="field-label" for="plan-occasion">
              Tie it to a home game or event
            </label>
            <select id="plan-occasion" value={tied} onChange={(event) => setTied(event.currentTarget.value)}>
              <option value="">No date</option>
              {dates.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <div class="plans">
        <Screens label="Promotions">
          {plans.map((plan) => (
            <Screen key={plan.id} id={plan.id} title={plan.title} figure={dollars(worthOf(plan, win, discount).sales)} detail={plan.offer(discount, occasion?.onDate)}>
              {card(plan)}
            </Screen>
          ))}
        </Screens>
      </div>
      <p class="basis">
        The sales figures are arithmetic, not a forecast: people here × the share chosen × what each spends on those products. The share who buy is yours to choose. Competitor discounts are the largest on any one item; bundles are left out.
      </p>
    </section>
  );
}
