import { useRef, useState } from 'preact/hooks';
import type { EdibleValue } from '../../../src/shared/api';
import { useEdibleValue } from '../competitors-store';
import { longDate } from '../dates';
import { ALL_KINDS, amountRows, bestByStore, kindsIn, piecesText, pricesFor, standingAt, valueFinding, type AmountRow, type EdibleBasis, type Priced } from '../edible-value';
import { count, money } from '../format';
import { Choices } from '../parts/Choices';
import { Exportable } from '../parts/Exportable';
import { PinButton } from '../parts/PinButton';
import { Screen, Screens, WhenClosed } from '../parts/Screens';
import { usePhone } from '../phone';

const BASES: Array<{ id: EdibleBasis; label: string }> = [
  { id: 'price', label: 'Before tax' },
  { id: 'outTheDoorAdultUse', label: 'Out the door, adult-use' },
  { id: 'outTheDoorMedical', label: 'Out the door, medical' },
];
const SHOWN: Array<{ id: 'list' | 'promotional'; label: string }> = [
  { id: 'list', label: 'List prices' },
  { id: 'promotional', label: 'Promotional prices' },
];
const STANDING = { lower: 'Hi-Pointe is lower', same: 'Same price', higher: 'Competitor is lower', alone: 'Only at Hi-Pointe', absent: 'Not at Hi-Pointe' };

const amount = (mg: number): string => `${mg.toLocaleString('en-US')} mg`;
const described = (row: Priced): string => [row.productName, piecesText(row.pieces)].filter((part) => part !== '').join(', ');

function PriceBars({ rows, value, text, under }: { rows: Priced[]; value: (row: Priced) => number; text: (row: Priced) => string; under?: (row: Priced) => string }) {
  const most = Math.max(...rows.map(value));
  return (
    <ul class="rival-list compare-bars">
      {rows.map((row) => (
        <li key={row.store} class={row.isHiPointe ? 'is-us' : ''}>
          <span class="rival-name">{row.store}</span>
          <span class="rival-value">
            {text(row)}
            {under !== undefined && <span>{under(row)}</span>}
          </span>
          <span class="lean-track">
            <span class="lean-fill is-plain" style={{ width: `${(value(row) / most) * 100}%` }} />
          </span>
          <span class="edible-product">{described(row)}</span>
        </li>
      ))}
    </ul>
  );
}

function Best({ best, finding, priceWords, path }: { best: Priced[]; finding: string; priceWords: string; path: string }) {
  return (
    <section class="plate edible-plate">
      <header class="section-plate-head">
        <div>
          <h2>The most THC for the money</h2>
          <p class="basis">Each store’s best package. A longer bar is more THC for each dollar. {priceWords}</p>
        </div>
        <PinButton item={{ itemKey: 'edible-value:best', title: 'Edibles: the most THC for the money', detail: finding.slice(0, 500), path }} />
      </header>
      <p class="edible-finding">{finding}</p>
      <Exportable
        title="Edibles: the most THC for the money, each store’s best package"
        note={priceWords}
        rows={async () => ({
          headers: ['Store', 'Product', 'Brand', 'Pieces', 'THC in the package', 'Price', 'Price for each 100 mg of THC', 'Menu as of'],
          rows: best.map((row) => [row.store, row.productName, row.brand, row.pieces === null ? '' : String(row.pieces), amount(row.thcMg), money(row.paid), money(row.perHundred), longDate(row.menuAsOf)]),
        })}
      >
        <PriceBars
          rows={best}
          value={(row) => row.thcMg / row.paid}
          text={(row) => `${amount(row.thcMg)} for ${money(row.paid)}`}
          under={(row) => `${money(row.perHundred)} for each 100 mg`}
        />
      </Exportable>
    </section>
  );
}

function Amounts({ rows, chosen, onChoose, priceWords }: { rows: AmountRow[]; chosen: AmountRow; onChoose: (thcMg: number) => void; priceWords: string }) {
  const panel = useRef<HTMLDivElement>(null);
  const phone = usePhone();
  const choose = (thcMg: number): void => {
    onChoose(thcMg);
    if (phone) panel.current?.scrollIntoView({ block: 'center' });
  };
  return (
    <section class="plate edible-plate">
      <h2>The lowest price at each amount of THC</h2>
      <p class="basis">Packages with the same THC, whatever the number of pieces. Prices within $1 count as the same. Choose an amount to see every store. {priceWords}</p>
      <div class="edible-amounts">
        <Exportable title="Edibles: the lowest price at each amount of THC, Hi-Pointe and the competitors" note={priceWords}>
          <table class="data-table edible-table">
            <thead>
              <tr>
                <th scope="col">THC in the package</th>
                <th scope="col">Hi-Pointe</th>
                <th scope="col">Lowest competitor</th>
                <th scope="col">Standing</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.thcMg} class={row === chosen ? 'is-chosen' : ''}>
                  <th scope="row">
                    <button type="button" class="edible-amount" aria-pressed={row === chosen} onClick={() => choose(row.thcMg)}>
                      {amount(row.thcMg)}
                    </button>
                  </th>
                  <td data-label="Hi-Pointe">{row.hiPointe === null ? 'None' : money(row.hiPointe.paid)}</td>
                  <td data-label="Lowest competitor">
                    {row.competitor === null ? 'None' : money(row.competitor.paid)}
                    {row.competitor !== null && <span class="edible-where">{row.competitor.store}</span>}
                  </td>
                  <td data-label="Standing">
                    <span class={`edible-standing is-${standingAt(row)}`}>{STANDING[standingAt(row)]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Exportable>
        <div class="edible-chosen" ref={panel}>
          <h3>{amount(chosen.thcMg)} of THC, lowest price first</h3>
          <PriceBars rows={chosen.stores} value={(row) => row.paid} text={(row) => money(row.paid)} />
        </div>
      </div>
    </section>
  );
}

function LeftOut({ leftOut }: { leftOut: EdibleValue['leftOut'] }) {
  return (
    <section class="plate edible-plate">
      <h2>Edibles left out: {count(leftOut.length)}</h2>
      <p class="basis">The THC on the menu does not agree with the product’s name, is not stated, or cannot be right for the price. These are not in any comparison.</p>
      {leftOut.length === 0 ? (
        <p class="empty">None.</p>
      ) : (
        <Exportable title="Edibles left out of the THC comparison">
          <table class="data-table edible-table">
            <thead>
              <tr>
                <th scope="col">Store</th>
                <th scope="col">Product</th>
                <th scope="col">Amount on the menu</th>
                <th scope="col">List price</th>
              </tr>
            </thead>
            <tbody>
              {leftOut.map((row, index) => (
                <tr key={index}>
                  <th scope="row">{row.store}</th>
                  <td data-label="Product">{[row.productName, piecesText(row.pieces)].filter((part) => part !== '').join(', ')}</td>
                  <td data-label="Amount on the menu">{/^[0-9]/.test(row.listed) ? row.listed : 'Not stated'}</td>
                  <td data-label="List price">{money(row.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Exportable>
      )}
    </section>
  );
}

export function EdibleValuePage({ path }: { path: string }) {
  const value = useEdibleValue();
  const [kind, setKind] = useState(ALL_KINDS);
  const [shown, setShown] = useState<'list' | 'promotional'>('list');
  const [basis, setBasis] = useState<EdibleBasis>('price');
  const [thcMg, setThcMg] = useState(100);
  if (value === null) return <p class="empty">Loading the edibles.</p>;
  if (value.prices.length === 0) return <p class="empty">No edibles have been loaded yet.</p>;
  const rows = pricesFor(value.prices, kind, shown === 'promotional', basis);
  const best = bestByStore(rows);
  const amounts = amountRows(rows);
  const chosen = amounts.find((row) => row.thcMg === thcMg) ?? amounts[0];
  const dates = [...new Set(value.prices.map((row) => row.menuAsOf))].sort();
  const priceWords = `${SHOWN.find((each) => each.id === shown)!.label}, ${BASES.find((each) => each.id === basis)!.label.toLowerCase()}. Menus as of ${dates.map(longDate).join(' and ')}.`;

  return (
    <div class="edible-value">
      <WhenClosed>
        <div class="edible-choices">
          <Choices label="Kind" id="edible-kind" choices={[{ id: ALL_KINDS, label: 'All edibles' }, ...kindsIn(value.prices).map((each) => ({ id: each, label: each }))]} chosen={kind} onChoose={setKind} />
          <Choices label="Price" id="edible-shown" choices={SHOWN} chosen={shown} onChoose={setShown} />
          <Choices label="Tax" id="edible-basis" choices={BASES} chosen={basis} onChoose={setBasis} />
        </div>
      </WhenClosed>
      {best.length === 0 || chosen === undefined ? (
        <p class="empty">No store has one of these on promotion.</p>
      ) : (
        <Screens label="Edibles by THC">
          <Screen id="best" title="The most THC for the money" figure={money(best[0]!.perHundred)} detail={`For each 100 mg at ${best[0]!.store}`}>
            <Best best={best} finding={valueFinding(amounts, best)} priceWords={priceWords} path={path} />
          </Screen>
          <Screen id="amounts" title="The lowest price at each amount" figure={String(amounts.length)} detail="Hi-Pointe beside the lowest competitor">
            <Amounts rows={amounts} chosen={chosen} onChoose={setThcMg} priceWords={priceWords} />
          </Screen>
          <Screen id="left-out" title="Edibles left out" figure={String(value.leftOut.length)} detail="The THC does not agree or is not stated">
            <LeftOut leftOut={value.leftOut} />
          </Screen>
        </Screens>
      )}
    </div>
  );
}
