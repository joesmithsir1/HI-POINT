import { useState } from 'preact/hooks';
import type { StoreSummary } from '../../../src/shared/api';
import { useMenuFit } from '../competitors-store';
import { longDate } from '../dates';
import { rate } from '../format';
import { ratingText } from '../google-rating';
import { menuAnswer, showOff, verdicts, worstFirst, type Verdict } from '../menu-fit';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

const percent = (value: number): number => Math.round(value * 100);

function Row({ verdict, most, open, choose }: { verdict: Verdict; most: number; open: boolean; choose: () => void }) {
  const id = `fit-${verdict.category.toLowerCase()}`;
  return (
    <li class={`fit-row is-${verdict.kind}`}>
      <button type="button" class="fit-head" aria-expanded={open} aria-controls={id} onClick={choose}>
        <span class="fit-name">{verdict.category}</span>
        <span class="fit-track" aria-hidden="true">
          <span class="fit-share" style={{ width: `${(verdict.share / most) * 100}%` }} />
          {verdict.sold !== null && <span class="fit-sold" style={{ left: `${(verdict.sold / most) * 100}%` }} />}
        </span>
        <span class="visually-hidden">
          {percent(verdict.share)}% of Hi-Pointe’s products{verdict.sold === null ? '' : `, ${percent(verdict.sold)}% of district sales`}.
        </span>
        <strong class="fit-word">{verdict.word}</strong>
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
  const most = Math.max(...all.flatMap((verdict) => [verdict.share, verdict.sold ?? 0]));
  const best = showOff(fit);
  const asOf = fit.capturedOn === null ? '' : longDate(fit.capturedOn);
  return (
    <div class="menu-answer">
      <section class="plate fit-plate">
        <header class="section-plate-head">
          <h2>{answer}</h2>
          <PinButton item={{ itemKey: 'menu-answer', title: 'What to change on the menu', detail: worstFirst(all).map((verdict) => `${verdict.category}: ${verdict.why}`).join(' '), path }} />
        </header>
        <p class="fit-key">
          <span class="fit-key-share">Share of Hi-Pointe’s products</span>
          {fit.sales !== null && <span class="fit-key-sold">Share of sales in District {fit.sales.district}, {fit.sales.year}</span>}
        </p>
        <Exportable
          title={`Hi-Pointe Cannabis: what to change on the menu, ${asOf}`}
          rows={() =>
            Promise.resolve({
              headers: ['Category', 'Share of products', 'Share of district sales', 'What it shows', 'Why'],
              rows: all.map((verdict) => [verdict.category, `${percent(verdict.share)}%`, verdict.sold === null ? '' : `${percent(verdict.sold)}%`, verdict.word, verdict.why]),
            })
          }
        >
          <ul class="fit-rows">
            {all.map((verdict) => (
              <Row key={verdict.category} verdict={verdict} most={most} open={open === verdict.category} choose={() => setChosen(open === verdict.category ? '' : verdict.category)} />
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
