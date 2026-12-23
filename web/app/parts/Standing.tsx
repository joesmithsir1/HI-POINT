import type { ComponentChildren } from 'preact';
import type { StoreStanding } from '../../../src/shared/api';
import { whole, type Decider } from '../customer-groups';
import { count } from '../format';
import { hoursAWeek, openRows, timeOf } from '../open-hours';
import { slugOf } from '../trail';
import { PinButton } from './PinButton';
import { standingFindings } from '../standing';

interface Bar {
  store: string;
  isHiPointe: boolean;
  value: number;
  text: string;
  detail: string;
}

function Bars({ bars }: { bars: Bar[] }) {
  const most = Math.max(...bars.map((bar) => bar.value), 1);
  return (
    <ul class="rival-list compare-bars">
      {[...bars]
        .sort((a, b) => b.value - a.value)
        .map((bar) => (
          <li key={bar.store} class={bar.isHiPointe ? 'is-us' : ''}>
            <span class="rival-name">{bar.store}</span>
            <span class="rival-value">
              {bar.text}
              {bar.detail !== '' && <span>{bar.detail}</span>}
            </span>
            <span class="lean-track">
              <span class="lean-fill is-plain" style={{ width: `${(bar.value / most) * 100}%` }} />
            </span>
          </li>
        ))}
    </ul>
  );
}

function PriceBars({ standing }: { standing: StoreStanding[] }) {
  return (
    <>
      <ul class="spend-key">
        <li>
          <span class="spend-swatch compare-ours" aria-hidden="true" /> Hi-Pointe lists for less
        </li>
        <li>
          <span class="spend-swatch compare-same" aria-hidden="true" /> Same price
        </li>
        <li>
          <span class="spend-swatch compare-theirs" aria-hidden="true" /> Competitor lists for less
        </li>
      </ul>
      <ul class="rival-list">
        {standing
          .filter((store) => !store.isHiPointe && store.shared > 0)
          .map((store) => (
            <li key={store.store}>
              <span class="rival-name">{store.store}</span>
              <span class="rival-value">
                <span>{count(store.shared)} identical products</span>
              </span>
              <span class="compare-line">
                {(
                  [
                    ['compare-ours', store.hiPointeLower],
                    ['compare-same', store.samePrice],
                    ['compare-theirs', store.competitorLower],
                  ] as const
                ).map(([kind, products]) => products > 0 && (
                  <span key={kind} class={kind} style={{ width: `${(products / store.shared) * 100}%` }}>
                    {products}
                  </span>
                ))}
              </span>
            </li>
          ))}
      </ul>
    </>
  );
}

export function Standing({ standing, deciders, path }: { standing: StoreStanding[]; deciders: Decider[]; path: string }) {
  const charts: Record<string, () => ComponentChildren> = {
    Price: () => <PriceBars standing={standing} />,
    'THC potency': () => (
      <Bars
        bars={standing
          .filter((store) => store.flowers > 0)
          .map((store) => ({ store: store.store, isHiPointe: store.isHiPointe, value: store.flowersAt25 / store.flowers, text: whole(store.flowersAt25 / store.flowers), detail: `${count(store.flowersAt25)} of ${count(store.flowers)}. At 30% or more: ${count(store.flowersAt30)}` }))}
      />
    ),
    Convenience: () => (
      <Bars
        bars={standing
          .filter((store) => store.hours !== null)
          .map((store) => {
            const monday = openRows([store], 0)[0];
            return { store: store.store, isHiPointe: store.isHiPointe, value: hoursAWeek(store.hours!), text: `${hoursAWeek(store.hours!)} hours`, detail: monday === undefined ? '' : `Monday, ${timeOf(monday.opens)} to ${timeOf(monday.closes)}` };
          })}
      />
    ),
    Strain: () => <Bars bars={standing.map((store) => ({ store: store.store, isHiPointe: store.isHiPointe, value: store.strains, text: `${count(store.strains)} strains`, detail: '' }))} />,
  };
  return (
    <div class="compare-factors">
      {standingFindings(standing).map((entry) => {
        const decider = deciders.find((candidate) => candidate.factor === entry.factor);
        return (
          <article class="compare-factor" key={entry.factor}>
            <header class="section-plate-head">
              <div>
                {decider !== undefined && (
                  <p class="compare-share">
                    <strong>{whole(decider.share)}</strong> of consumers here say {entry.factor === 'THC potency' ? 'THC potency' : entry.factor.toLowerCase()} affects what they buy
                  </p>
                )}
                <h3>{entry.title}</h3>
                <p class="compare-finding">{entry.finding}</p>
              </div>
              <PinButton item={{ itemKey: `standing:${slugOf(entry.factor)}`, title: `${entry.factor}: how Hi-Pointe compares`, detail: `${decider === undefined ? '' : `${whole(decider.share)} of consumers here say it affects what they buy. `}${entry.finding}`, path }} />
            </header>
            {charts[entry.factor]!()}
          </article>
        );
      })}
    </div>
  );
}
