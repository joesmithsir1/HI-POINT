import { useState } from 'preact/hooks';
import type { StoreSummary } from '../../../src/shared/api';
import { useMenuFit } from '../competitors-store';
import { longDate } from '../dates';
import { rate } from '../format';
import { ratingText } from '../google-rating';
import { menuAnswer, showOff, verdicts, worstFirst, type Verdict } from '../menu-fit';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

function Row({ verdict, open, choose }: { verdict: Verdict; open: boolean; choose: () => void }) {
  const { what, bars } = verdict.proof;
  const most = Math.max(...bars.map((bar) => bar.value), 1e-9);
  const id = `fit-${verdict.category.toLowerCase()}`;
  return (
    <li class={`fit-row is-${verdict.kind}`}>
      <button type="button" class="fit-head" aria-expanded={open} aria-controls={id} onClick={choose}>
        <span class="fit-name">
          {verdict.category}
          <strong class="fit-word">{verdict.word}</strong>
        </span>
        <span class="fit-proof">
          <span class="fit-proof-what">{bars.length === 0 ? verdict.why : what}</span>
          {bars.map((bar) => (
            <span key={bar.who} class={`fit-bar${bar.home ? ' is-home' : ''}`}>
              <span class="fit-bar-who">{bar.who}</span>
              <span class="fit-bar-track" aria-hidden="true">
                <span style={{ width: `${(bar.value / most) * 100}%` }} />
              </span>
              <b>{bar.text}</b>
            </span>
          ))}
        </span>
      </button>
      {open && (
        <div class="fit-open" id={id}>
          <p>{verdict.why}</p>
          {verdict.lines.length > 0 && (
            <ul class="fit-lines">
              {verdict.lines.map((line) => (
                <li key={line.what}>
                  <span class="fit-what">{line.what}</span>
                  <span class="fit-here">{line.here}</span>
                  {line.there !== '' && <span class="fit-there">{line.there}</span>}
                </li>
              ))}
            </ul>
          )}
          {verdict.note !== '' && <p class="fit-note">{verdict.note}</p>}
        </div>
      )}
    </li>
  );
}

export function MenuAnswer({ store, path }: { store: StoreSummary; path: string }) {
  const fit = useMenuFit();
  const [chosen, setChosen] = useState<string | null>(null);
  if (fit === null) return <p class="empty">Comparing the menu.</p>;
  const all = verdicts(fit);
  if (all.length === 0) return <p class="empty">This shows after the first menus are read.</p>;
  const answer = menuAnswer(all);
  const open = chosen ?? worstFirst(all)[0]?.category ?? '';
  const best = showOff(fit);
  const asOf = fit.capturedOn === null ? '' : longDate(fit.capturedOn);
  return (
    <div class="menu-answer">
      <section class="plate fit-plate">
        <header class="section-plate-head">
          <h2>{answer}</h2>
          <PinButton item={{ itemKey: 'menu-answer', title: 'What to change on the menu', detail: worstFirst(all).map((verdict) => `${verdict.category}: ${verdict.why}`).join(' '), path }} />
        </header>
        <Exportable
          title={`Hi-Pointe Cannabis: what to change on the menu, ${asOf}`}
          rows={() =>
            Promise.resolve({
              headers: ['Category', 'What to do', 'Compared', 'Figures', 'Why'],
              rows: all.map((verdict) => [verdict.category, verdict.word, verdict.proof.what, verdict.proof.bars.map((bar) => `${bar.who}: ${bar.text}`).join(', '), verdict.why]),
            })
          }
        >
          <ul class="fit-rows">
            {all.map((verdict) => (
              <Row key={verdict.category} verdict={verdict} open={open === verdict.category} choose={() => setChosen(open === verdict.category ? '' : verdict.category)} />
            ))}
          </ul>
        </Exportable>
      </section>
      {best.length > 0 && (
        <section class="plate fit-plate">
          <h2>Show these off</h2>
          <ul class="fit-best">
            {best.map((item) => (
              <li key={item.text}>
                <strong>{item.figure}</strong>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p class="basis">
        Menus as of {asOf}. Prices are list prices before tax. Each flower strain counts once. This shows what is on the menu, not what sells. Google rating {ratingText(store)}. Tax is {rate(store.adultUseTaxRate)} for adult-use and {rate(store.medicalTaxRate)} for medical.
      </p>
    </div>
  );
}
