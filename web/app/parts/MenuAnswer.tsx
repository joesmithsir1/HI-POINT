import { useState } from 'preact/hooks';
import type { StoreSummary } from '../../../src/shared/api';
import { useMenuFit } from '../competitors-store';
import { longDate } from '../dates';
import { count, rate } from '../format';
import { ratingText } from '../google-rating';
import { drinksVerdict, menuAnswer, verdicts, worstFirst, type Verdict } from '../menu-fit';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

function Row({ verdict, open, choose }: { verdict: Verdict; open: boolean; choose: () => void }) {
  const { what, bars } = verdict.proof;
  const most = Math.max(...bars.map((bar) => bar.value), 1e-9);
  const id = `fit-${verdict.category.toLowerCase()}`;
  return (
    <li class={`fit-row is-${verdict.kind}${open ? ' is-open' : ''}`}>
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
        <span class="fit-mark" aria-hidden="true" />
      </button>
      {open && (
        <div class="fit-open" id={id}>
          <p>{verdict.why}</p>
          {verdict.lines.length > 0 && (
            <table class="fit-table">
              <caption>{verdict.title}</caption>
              <thead>
                <tr>
                  {verdict.heads.map((head) => (
                    <th key={head} scope="col">
                      {head}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {verdict.lines.map((line) => (
                  <tr key={line.what}>
                    <th scope="row">{line.what.replace(/ (m?g)$/, '\u00a0$1')}</th>
                    <td>{line.here}</td>
                    <td>{line.there}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {verdict.note !== '' && <p class="fit-note">{verdict.note}</p>}
        </div>
      )}
    </li>
  );
}

const NAMES_SHOWN = 14;

function OnlyHere({ strains }: { strains: string[] }) {
  const [all, setAll] = useState(false);
  if (strains.length === 0) return null;
  return (
    <section class="plate fit-plate">
      <h2>
        {count(strains.length)} flower {strains.length === 1 ? 'strain' : 'strains'} no nearby store has
      </h2>
      <p class="only-here-why">There is no lower price nearby to match. Put {strains.length === 1 ? 'it' : 'them'} first on the menu and in ads.</p>
      <ul class="only-here">
        {(all ? strains : strains.slice(0, NAMES_SHOWN)).map((strain) => (
          <li key={strain}>{strain}</li>
        ))}
      </ul>
      {strains.length > NAMES_SHOWN && (
        <button class="button button-small" type="button" data-hint={all ? 'Shows only the first strains' : 'Shows every strain no nearby store has'} aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${count(strains.length)}`}
        </button>
      )}
    </section>
  );
}

export function MenuAnswer({ store, path }: { store: StoreSummary; path: string }) {
  const fit = useMenuFit();
  const [chosen, setChosen] = useState<string | null>(null);
  if (fit === null) return <p class="empty">Comparing the menu.</p>;
  const drinks = drinksVerdict(fit);
  const all = [...verdicts(fit), ...(drinks === null ? [] : [drinks])];
  if (all.length === 0) return <p class="empty">This shows after the first menus are read.</p>;
  const answer = menuAnswer(all);
  const open = chosen ?? worstFirst(all)[0]?.category ?? '';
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
      <OnlyHere strains={fit.onlyHere} />
      <p class="basis">
        Menus as of {asOf}. Prices are list prices before tax. Each flower strain counts once. This shows what is on the menu, not what sells. Google rating {ratingText(store)}. Tax is {rate(store.adultUseTaxRate)} for adult-use and {rate(store.medicalTaxRate)} for medical.
      </p>
    </div>
  );
}
