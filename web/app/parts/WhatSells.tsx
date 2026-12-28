import { useState } from 'preact/hooks';
import type { MenuFit, MenuFitStore } from '../../../src/shared/api';
import { longDate } from '../dates';
import { count } from '../format';
import { homeOf, NOUN, rivalsOf, type FitCategory } from '../menu-fit';
import { usePhone } from '../phone';
import { storeNameParts } from '../sections';
import { money } from '../target-moves';
import { type KindGroup, kindGroups, mixRows, newBrand, nonBreaking, priceRange, productsAt, sellerCounts, sellersIn, shareText, soldAt } from '../what-sells';
import { Choices, type Choice } from './Choices';

export type SellsView = 'do' | 'kinds' | 'best';

const SPLIT: Record<string, string> = { Kind: 'By type', Type: 'By type', Size: 'By size', Pack: 'Singles and packs', Infused: 'Infused or not' };
const VIEWS: Array<Choice<SellsView>> = [
  { id: 'do', label: 'What to do' },
  { id: 'kinds', label: 'Every size' },
  { id: 'best', label: 'Best sellers' },
];

const label = (store: MenuFitStore, stores: MenuFitStore[]): string => {
  if (store.isHiPointe) return 'Hi-Pointe';
  const { name, place } = storeNameParts(store.name);
  return stores.filter((each) => storeNameParts(each.name).name === name).length > 1 ? `${name}, ${place}` : name;
};

export function SellsViews({ id, view, choose }: { id: string; view: SellsView; choose: (view: SellsView) => void }) {
  return <Choices label="Show" id={id} choices={VIEWS} chosen={view} onChoose={choose} />;
}

function Mix({ fit, category }: { fit: MenuFit; category: FitCategory }) {
  const rows = mixRows(fit, category);
  if (rows.length === 0) return null;
  const splits = [...new Set(rows.map((row) => row.split))];
  return (
    <div class="mix">
      {splits.map((split) => {
        const mine = rows.filter((row) => row.split === split);
        return (
          <section key={split}>
            <h4>{SPLIT[split] ?? split}</h4>
            <ul>
              {mine.map((row) => (
                <li key={row.label} class={row.far === null ? undefined : `is-${row.far}`}>
                  <span class="mix-name">{nonBreaking(row.label)}</span>
                  <span class="mix-bar is-home">
                    <span class="mix-track" aria-hidden="true">
                      <span style={{ width: `${row.own * 100}%` }} />
                    </span>
                    <span>{shareText(row.own)} of Hi-Pointe’s</span>
                  </span>
                  {row.share !== null && (
                    <span class="mix-bar">
                      <span class="mix-track" aria-hidden="true">
                        <span style={{ width: `${row.share * 100}%` }} />
                      </span>
                      <span>{shareText(row.share)} of sales</span>
                    </span>
                  )}
                  {row.change !== null && (
                    <span class="mix-change">
                      Sales {row.change < 0 ? 'fell' : 'rose'} {shareText(Math.abs(row.change))} in a year
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <p class="mix-source">
              {mine[0]!.area} sales, {mine[0]!.period}.{' '}
              <a href={mine[0]!.url} target="_blank" rel="noreferrer">
                {mine[0]!.source}
              </a>
            </p>
          </section>
        );
      })}
    </div>
  );
}

function PhoneKind({ row, stores }: { row: ReturnType<typeof kindGroups>[number]['rows'][number]; stores: MenuFitStore[] }) {
  const [open, setOpen] = useState(false);
  const own = row.at.find((each) => each.storeId === stores[0]!.id);
  const near = row.at.filter((each) => each.storeId !== stores[0]!.id && stores.some((store) => store.id === each.storeId));
  return (
    <>
      <tr class={open ? 'is-open' : undefined}>
        <th scope="row">
          <button type="button" class="kinds-size" aria-expanded={open} onClick={() => setOpen(!open)}>
            {nonBreaking(row.size)}
          </button>
        </th>
        <td class="is-home">
          {own === undefined ? <span class="kinds-none">None</span> : <b>{count(own.products)}</b>}
          {own !== undefined && <span>{money(own.lowest)}</span>}
        </td>
        <td>
          {near.length === 0 ? <span class="kinds-none">None</span> : <b>{near.length === stores.length - 1 ? `${count(Math.min(...near.map((each) => each.products)))} to ${count(Math.max(...near.map((each) => each.products)))}` : `At ${near.length} of ${stores.length - 1}`}</b>}
          {near.length > 0 && <span>{money(Math.min(...near.map((each) => each.lowest)))}</span>}
        </td>
      </tr>
      {open && (
        <tr class="kinds-each">
          <td colSpan={3}>
            <ul>
              {stores.map((store) => {
                const at = row.at.find((each) => each.storeId === store.id);
                return (
                  <li key={store.id}>
                    <span>{label(store, stores)}</span>
                    <span>{at === undefined ? 'None' : `${count(at.products)}, ${priceRange(at.lowest, at.highest)}`}</span>
                  </li>
                );
              })}
            </ul>
          </td>
        </tr>
      )}
    </>
  );
}

export function KindsTable({ fit, category }: { fit: MenuFit; category: FitCategory }) {
  const phone = usePhone();
  const stores = [homeOf(fit)!, ...rivalsOf(fit)];
  const groups = kindGroups(fit, category, stores);
  const [open, setOpen] = useState('');
  const totals = (group: KindGroup, of: MenuFitStore[]): number => group.rows.reduce((sum, row) => sum + of.reduce((here, store) => here + productsAt(row, store.id), 0), 0);
  const mostIn = Math.max(...groups.flatMap((group) => (phone ? [totals(group, stores.slice(1))] : stores.map((store) => totals(group, [store])))));
  const most = Math.max(...groups.flatMap((group) => group.rows.flatMap((row) => row.at.map((each) => each.products))));
  return (
    <>
      <Mix fit={fit} category={category} />
      <table class={`kinds${phone ? ' is-phone' : ''}`}>
        <caption>
          How many products each store has. Choose a type to see its sizes and list prices before tax.
        </caption>
        <thead>
          <tr>
            <th scope="col">Type</th>
            {phone ? (
              <>
                <th scope="col">Hi-Pointe</th>
                <th scope="col">Nearby stores</th>
              </>
            ) : (
              stores.map((store) => (
                <th key={store.id} scope="col" class={store.isHiPointe ? 'is-home' : undefined}>
                  {label(store, stores)}
                </th>
              ))
            )}
          </tr>
        </thead>
        {groups.map((group) => (
          <tbody key={group.kind} class={open === group.kind ? 'is-open' : undefined}>
            <tr class="kinds-group">
              <th scope="rowgroup">
                <button type="button" class="kinds-size" aria-expanded={open === group.kind} data-hint={open === group.kind ? 'Closes these sizes' : 'Shows each size'} onClick={() => setOpen(open === group.kind ? '' : group.kind)}>
                  {group.kind}
                </button>
              </th>
              {(phone ? [totals(group, [stores[0]!]), totals(group, stores.slice(1))] : stores.map((store) => totals(group, [store]))).map((products, index) => (
                <td key={index} class={index === 0 ? 'is-home' : undefined} style={{ '--fill': String(products === 0 ? 0 : Math.round(8 + Math.sqrt(products / mostIn) * 34)) }}>
                  {products === 0 ? <span class="kinds-none">None</span> : <b>{count(products)}</b>}
                </td>
              ))}
            </tr>
            {(open === group.kind ? group.rows : []).map((row) =>
              phone ? (
                <PhoneKind key={row.size} row={row} stores={stores} />
              ) : (
                <tr key={row.size}>
                  <th scope="row">{nonBreaking(row.size)}</th>
                  {stores.map((store) => {
                    const at = row.at.find((each) => each.storeId === store.id);
                    return (
                      <td key={store.id} class={store.isHiPointe ? 'is-home' : undefined} style={at === undefined ? undefined : { '--fill': String(Math.round(8 + Math.sqrt(at.products / most) * 34)) }}>
                        {at === undefined ? <span class="kinds-none">None</span> : <b>{count(at.products)}</b>}
                        {at !== undefined && <span>{priceRange(at.lowest, at.highest)}</span>}
                      </td>
                    );
                  })}
                </tr>
              ),
            )}
          </tbody>
        ))}
      </table>
    </>
  );
}

export function SellerBoard({ fit }: { fit: MenuFit }) {
  const counts = sellerCounts(fit);
  const own = counts.find(({ store }) => store.isHiPointe);
  if (own === undefined || fit.best.length === 0) return null;
  const stores = counts.map(({ store }) => store);
  const brand = newBrand(fit);
  const all = fit.best.length;
  return (
    <section class="plate fit-plate">
      <h2>
        Hi-Pointe has {count(own.sellers)} of Missouri’s {count(all)} best sellers
      </h2>
      <p class="only-here-why">
        The top 10 in flower, vapes, pre-rolls, concentrates and edibles, by sales.
        {brand !== null && ` ${brand.brand} makes ${count(brand.sellers.length)} of them. ${brand.stores.length === stores.length - 1 ? `All ${count(brand.stores.length)}` : `${count(brand.stores.length)} of ${count(stores.length - 1)}`} nearby stores have the brand and Hi-Pointe does not.`}
      </p>
      <div class="fit-proof seller-board">
        {counts.map(({ store, sellers }) => (
          <span key={store.id} class={`fit-bar${store.isHiPointe ? ' is-home' : ''}`}>
            <span class="fit-bar-who">{label(store, stores)}</span>
            <span class="fit-bar-track" aria-hidden="true">
              <span style={{ width: `${(sellers / all) * 100}%` }} />
            </span>
            <b>{count(sellers)}</b>
          </span>
        ))}
      </div>
    </section>
  );
}

export function BestSellers({ fit, category }: { fit: MenuFit; category: FitCategory }) {
  const stores = [homeOf(fit)!, ...rivalsOf(fit)];
  const rows = sellersIn(fit, category);
  if (rows.length === 0) return <p>There is no best-seller list for this category yet.</p>;
  const have = rows.filter((row) => soldAt(row, stores[0]!.id) !== null).length;
  return (
    <>
      <p>
        <strong>
          Hi-Pointe has {have === 0 ? 'none' : count(have)} of Missouri’s {count(rows.length)} best-selling {category === 'Flower' ? 'flowers' : NOUN[category]}.
        </strong>
      </p>
      <table class="fit-table best-table">
        <thead>
          <tr>
            <th scope="col">Best seller</th>
            <th scope="col">Average price paid in Missouri</th>
            <th scope="col">At Hi-Pointe</th>
            <th scope="col">Nearby stores with it</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const own = soldAt(row, stores[0]!.id);
            const near = stores.slice(1).flatMap((store) => (soldAt(row, store.id) === null ? [] : [{ store, price: soldAt(row, store.id)! }]));
            return (
              <tr key={row.rank} class={own === null ? undefined : 'is-here'}>
                <th scope="row">
                  {row.rank}. {row.brand}
                  <span>{[row.product, row.kind, row.size].filter((part) => part !== '').join(', ')}</span>
                </th>
                <td data-label="Paid in Missouri">{row.paid === 0 ? 'Sold by weight' : money(row.paid)}</td>
                <td data-label="At Hi-Pointe">{own === null ? 'Not here' : money(own)}</td>
                <td data-label="Nearby">{near.length === 0 ? 'None' : `${count(near.length)} of ${count(stores.length - 1)}, from ${money(Math.min(...near.map((each) => each.price)))}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p class="mix-source">
        Missouri best sellers as of {longDate(rows[0]!.asOf)}.{' '}
        <a href={rows[0]!.url} target="_blank" rel="noreferrer">
          {rows[0]!.source}
        </a>
        . Prices paid are after discounts. Store prices are list prices.
      </p>
    </>
  );
}
