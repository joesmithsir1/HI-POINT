import { useState } from 'preact/hooks';
import type { MenuChange, MenuChanges as Report } from '../../../src/shared/api';
import { useAllMenuChanges, useMenuChanges } from '../competitors-store';
import { longDate } from '../dates';
import { count, money, productTitle } from '../format';
import { ALL_STORES, CHANGE_GROUPS, changeCount, changeFinding, changesShown, firstGroup, totalChanges, type ChangeGroup } from '../menu-changes';
import { COMPETITOR_VIEWS, viewPath } from '../sections';
import { Choices } from './Choices';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

const STEP = 15;
type Days = 'newest' | 'all';
type Which = 'also' | 'every';

const isSale = (change: MenuChange): boolean => change.kind.startsWith('sale');
const was = (change: MenuChange): string => (change.kind === 'gone' ? money(change.listPrice) : change.before === null ? '' : money(change.before));
const now = (change: MenuChange): string => {
  if (change.kind === 'gone') return 'Off the menu';
  if (change.kind === 'sale-ended') return 'No sale price';
  if (change.kind === 'new' || change.kind === 'back') return change.now === null ? money(change.listPrice) : `${money(change.listPrice)}, on sale for ${money(change.now)}`;
  return money(change.now!);
};
const difference = (change: MenuChange): string => {
  if (change.before === null || change.now === null) return '';
  const gap = change.now - change.before;
  return `${money(Math.abs(gap))} ${gap < 0 ? 'lower' : 'higher'}`;
};
const pathOf = (store: string): string => {
  const view = COMPETITOR_VIEWS.find((candidate) => candidate.label === store);
  return view === undefined ? '/hi-pointe' : viewPath(view);
};

function Changes({ rows, total, label, dated }: { rows: MenuChange[]; total: number; label: string; dated: boolean }) {
  const [most, setMost] = useState(STEP);
  if (rows.length === 0) return <p class="empty">None.</p>;
  const headers = ['Store', 'Category', 'Product', 'Form and weight', 'Date', 'Was', 'Now', 'Change', 'Store’s list price', 'Hi-Pointe’s lowest list price, same product'];
  return (
    <>
      <Exportable
        title={`Menu changes: ${label}`}
        note="List prices and sale prices are before tax. Hi-Pointe’s price is its lowest list price on the same brand, category, form and weight. Edibles are matched by THC."
        rows={async () => ({
          headers,
          rows: rows.map((row) => [row.store, row.category, productTitle(row.brand, row.productName), row.formWeight, longDate(row.onDate), was(row), now(row), difference(row), money(row.listPrice), row.hiPointeListPrice === null ? '' : money(row.hiPointeListPrice)]),
        })}
      >
        <table class="data-table change-table">
          <thead>
            <tr>
              <th scope="col">Product</th>
              <th scope="col">Was</th>
              <th scope="col">Now</th>
              <th scope="col">Hi-Pointe’s lowest list price</th>
              <th scope="col">
                <span class="visually-hidden">Pin</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, most).map((row) => (
              <tr key={row.id}>
                <th scope="row">
                  <span class="deal-category">
                    {row.store}, {row.category}
                    {dated && `, ${longDate(row.onDate)}`}
                  </span>
                  <span class="deal-product">{productTitle(row.brand, row.productName)}</span>
                  {row.formWeight !== '' && <span class="deal-form">{row.formWeight}</span>}
                </th>
                <td data-label="Was">{was(row) !== '' ? was(row) : isSale(row) ? 'No sale price' : 'Not on the menu'}</td>
                <td data-label="Now" data-key="">
                  <span>
                    {now(row)}
                    {difference(row) !== '' && <span class={`change-gap is-${row.now! < row.before! ? 'lower' : 'higher'}`}>{difference(row)}</span>}
                    {isSale(row) && <span class="deal-form">List price {money(row.listPrice)}</span>}
                  </span>
                </td>
                <td data-label="Hi-Pointe’s lowest list price">{row.hiPointeListPrice === null ? 'Not carried' : money(row.hiPointeListPrice)}</td>
                <td class="deal-pin">
                  <PinButton
                    item={{
                      itemKey: `menu-change:${row.onDate}:${row.kind}:${row.store}:${row.productName}:${row.formWeight}`.slice(0, 200),
                      title: `${row.store}: ${productTitle(row.brand, row.productName)}`.slice(0, 200),
                      detail: `${label}, ${longDate(row.onDate)}. ${row.formWeight}. ${was(row) === '' ? '' : `Was ${was(row)}. `}Now: ${now(row)}.`,
                      path: pathOf(row.store),
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Exportable>
      {rows.length > most && (
        <button data-hint="Lists more of these changes" type="button" class="button change-more" onClick={() => setMost(most + STEP)}>
          Show {Math.min(STEP, rows.length - most)} more
        </button>
      )}
      {total > rows.length && <p class="basis">The {count(rows.length)} largest of {count(total)} are listed.</p>}
    </>
  );
}

function Board({ report, days, onDays }: { report: Report; days: Days; onDays: (days: Days) => void }) {
  const [which, setWhich] = useState<Which>(totalChanges(report, true) > 0 ? 'also' : 'every');
  const [picked, setPicked] = useState(ALL_STORES);
  const [chosen, setChosen] = useState<ChangeGroup | null>(null);
  const also = which === 'also';
  const listed = report.stores.filter((each) => !also || !each.isHiPointe);
  const store = listed.some((each) => each.store === picked) ? picked : ALL_STORES;
  const group = chosen !== null && changeCount(report, chosen, store, also) > 0 ? chosen : firstGroup(report, store, also);
  const { label } = CHANGE_GROUPS.find((each) => each.id === group)!;
  const totals = listed.map((each) => ({ ...each, total: changeCount(report, group, each.store, also) }));
  const most = Math.max(1, ...totals.map((each) => each.total));

  return (
    <>
      <p class="edible-finding">{changeFinding(report, money)}</p>
      <div class="edible-choices change-choices">
        <Choices
          label="Products"
          id="change-which"
          choices={[
            { id: 'also', label: 'Hi-Pointe also carries' },
            { id: 'every', label: 'Every product' },
          ]}
          chosen={which}
          onChoose={setWhich}
        />
        <Choices
          label="Menus"
          id="change-days"
          choices={[
            { id: 'newest', label: 'Newest menus' },
            { id: 'all', label: `Last ${report.days} days` },
          ]}
          chosen={days}
          onChoose={onDays}
        />
      </div>
      <div class="change-kinds" role="group" aria-label="Kind of change">
        {CHANGE_GROUPS.map((each) => {
          const found = changeCount(report, each.id, store, also);
          return (
            <button key={each.id} type="button" class={`change-kind is-${each.id}`} aria-pressed={each.id === group} disabled={found === 0} onClick={() => setChosen(each.id)}>
              <span class="change-figure">{count(found)}</span>
              <span>{each.label}</span>
            </button>
          );
        })}
      </div>
      <div class="change-body">
        <div>
          <h3>{label}, by store</h3>
          <ul class="change-stores">
            <li>
              <button type="button" class="change-store" aria-pressed={store === ALL_STORES} onClick={() => setPicked(ALL_STORES)}>
                <span>All competitors</span>
                <span class="change-total">{count(changeCount(report, group, ALL_STORES, also))}</span>
              </button>
            </li>
            {totals.map((each) => (
              <li key={each.store}>
                <button type="button" class={`change-store${each.isHiPointe ? ' is-us' : ''}`} aria-pressed={store === each.store} onClick={() => setPicked(each.store)}>
                  <span>{each.store}</span>
                  <span class="change-total">{each.since === null ? 'First menu' : count(each.total)}</span>
                  <span class="lean-track" aria-hidden="true">
                    <span class="lean-fill" style={{ width: `${(each.total / most) * 100}%` }} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>
            {label}
            {store === ALL_STORES ? '' : `, ${store}`}
          </h3>
          <Changes key={`${group}:${store}:${which}:${days}`} rows={changesShown(report, group, store, also)} total={changeCount(report, group, store, also)} label={label} dated={days === 'all'} />
        </div>
      </div>
    </>
  );
}

export function MenuChanges() {
  const [days, setDays] = useState<Days>('newest');
  const newest = useMenuChanges();
  return (
    <section class="plate deals menu-changes" aria-labelledby="changes-title">
      <header class="deals-head">
        <h2 id="changes-title">What changed on the menus</h2>
        <p class="basis">{newest === null ? '' : changedSince(newest)}</p>
      </header>
      {newest === null ? <p class="empty">Loading the changes.</p> : days === 'newest' ? <Shown report={newest} days={days} onDays={setDays} /> : <AllDays onDays={setDays} />}
    </section>
  );
}

function AllDays({ onDays }: { onDays: (days: Days) => void }) {
  const report = useAllMenuChanges();
  return report === null ? <p class="empty">Loading the changes.</p> : <Shown report={report} days="all" onDays={onDays} />;
}

function Shown({ report, days, onDays }: { report: Report; days: Days; onDays: (days: Days) => void }) {
  if (report.stores.every((each) => each.since === null)) return <p class="empty">Changes show here after each store’s second daily menu.</p>;
  return <Board report={report} days={days} onDays={onDays} />;
}

function changedSince(report: Report): string {
  const compared = report.stores.filter((each) => each.since !== null);
  if (compared.length === 0) return '';
  const pairs = [...new Set(compared.map((each) => `${longDate(each.since!)} to ${longDate(each.menuAsOf)}`))];
  return `Each store’s newest menu against the one before it: ${pairs.join('; ')}. List prices and sale prices are kept apart.`;
}
