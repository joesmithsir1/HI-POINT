import { useState } from 'preact/hooks';
import type { MenuChange, MenuChanges as Report } from '../../../src/shared/api';
import { useAllMenuChanges, useMenuChanges, useMenuFit } from '../competitors-store';
import { longDate } from '../dates';
import { count, money, productTitle } from '../format';
import { ALL_STORES, CHANGE_GROUPS, changeAnswer, changeCount, changesShown, firstGroup, totalChanges, type ChangeGroup } from '../menu-changes';
import { hereText } from '../menu-fit';
import { bulkOff } from '../ounces';
import { storePath } from '../sections';
import { AnswerTitle } from './AnswerTitle';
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
                <span class="visually-hidden">Save</span>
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
                      path: storePath(row.store),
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
  const fit = useMenuFit();
  if (newest === null) return <p class="empty">Loading the changes.</p>;
  const started = newest.stores.some((each) => each.since !== null);
  const bulk = fit?.bulk ?? [];
  const answer = changeAnswer(newest, bulk);
  const found = answer.cuts.length > 0;
  return (
    <section class="plate deals menu-changes answer-plate" aria-labelledby="changes-title">
      <header class="section-plate-head">
        <AnswerTitle id="changes-title" text={started ? answer.text : 'What changed on the menus'} />
        {found && (
          <PinButton
            item={{
              itemKey: `menu-changes:answer:${newest.stores[0]!.menuAsOf}`,
              title: answer.text,
              detail: answer.cuts.map((row) => `${row.brand}, ${row.formWeight}: ${money(row.now!)} at ${row.store}, from ${hereText(row.hiPointeListPrice!, bulkOff(bulk, row.formWeight))} at Hi-Pointe`).join('. '),
              path: '/menus/menu-changes',
            }}
          />
        )}
      </header>
      {found && (
        <>
          <h3 class="voices-where">Match these, or say why Hi-Pointe’s is worth more</h3>
          <ul class="fit-lines">
            {answer.cuts.map((row) => (
              <li key={row.id}>
                <span class="fit-what">
                  {row.brand}
                  <span class="deal-form">{row.formWeight}</span>
                </span>
                <span class="fit-here">From {hereText(row.hiPointeListPrice!, bulkOff(bulk, row.formWeight))} at Hi-Pointe</span>
                <span class="fit-there">
                  {money(row.now!)} at {row.store}, was {money(row.before!)}
                  <span class="deal-form">{productTitle(row.brand, row.productName)}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {started && (
        <details class="company-more voice-more" open={!found}>
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            Every change, by store
          </summary>
          {days === 'newest' ? <Board report={newest} days={days} onDays={setDays} /> : <AllDays onDays={setDays} />}
        </details>
      )}
      <p class="basis">{started ? `${changedSince(newest)} List prices before tax, on the same brand, form and weight.` : 'Changes show here after each store’s second daily menu.'}</p>
    </section>
  );
}

function AllDays({ onDays }: { onDays: (days: Days) => void }) {
  const report = useAllMenuChanges();
  return report === null ? <p class="empty">Loading the changes.</p> : <Board report={report} days="all" onDays={onDays} />;
}

function changedSince(report: Report): string {
  const compared = report.stores.filter((each) => each.since !== null);
  if (compared.length === 0) return '';
  const pairs = [...new Set(compared.map((each) => `${longDate(each.since!)} to ${longDate(each.menuAsOf)}`))];
  return `Each store’s newest menu against the one before it: ${pairs.join('; ')}. List prices and sale prices are kept apart.`;
}
