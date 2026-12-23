import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { PricePoint, PricePointCategory, StoreSummary } from '../../../src/shared/api';
import { api } from '../api';
import { count, money } from '../format';
import { CategoryChips } from './CategoryChips';
import { longDate } from '../dates';
import { pricePointGrid } from '../export/rows';
import { Exportable } from './Exportable';
import { usePhone } from '../phone';
import { slugOf } from '../trail';
import { PinButton } from './PinButton';
import { Screen, Screens, WhenClosed } from './Screens';

function PointTable({ title, priceHeader, points }: { title: string; priceHeader: string; points: PricePoint[] }) {
  const most = Math.max(...points.map((point) => point.products));
  return (
    <table class="point-table">
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">{priceHeader}</th>
          <th scope="col">Out the door, adult-use</th>
          <th scope="col">Out the door, medical</th>
          <th scope="col">Tax gap</th>
          <th scope="col">Products at this price</th>
        </tr>
      </thead>
      <tbody>
        {points.map((point) => (
          <tr key={point.price}>
            <th scope="row">{money(point.price)}</th>
            <td>{money(point.outTheDoorAdultUse)}</td>
            <td>{money(point.outTheDoorMedical)}</td>
            <td>{money(point.outTheDoorAdultUse - point.outTheDoorMedical)}</td>
            <td class="point-count">
              <span class="point-bar" aria-hidden="true">
                <span style={{ width: `${Math.max(4, Math.round((point.products / most) * 100))}%` }} />
              </span>
              {count(point.products)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function priceSpan(prices: number[], list: boolean): string {
  const kind = list ? 'List price' : 'Promotional price';
  return prices.length === 1 ? `${kind}, ${money(prices[0]!)}` : `${kind}s, ${money(Math.min(...prices))} to ${money(Math.max(...prices))}`;
}

export function PricePoints({ store, path }: { store: StoreSummary; path: string }) {
  const [categories, setCategories] = useState<PricePointCategory[] | null>(null);
  const [selected, setSelected] = useState('');
  const phone = usePhone();

  useEffect(() => {
    void api<PricePointCategory[]>('GET', `/api/stores/${store.id}/price-points`).then((result) => {
      setCategories(result.data);
      setSelected(result.data?.[0]?.category ?? '');
    });
  }, [store.id]);

  if (categories === null) return <p class="empty">Loading price points.</p>;
  if (categories.length === 0) return <p class="empty">No price points have been loaded for this store.</p>;
  const category = categories.find((candidate) => candidate.category === selected) ?? categories[0]!;

  const card = (group: PricePointCategory['groups'][number]): ComponentChildren => (
    <section class="card" key={group.formWeight}>
      <header class="card-head">
        <h3>{group.formWeight}</h3>
        <PinButton
          item={{
            itemKey: `price-points:${store.id}:${category.category}:${group.formWeight}`.slice(0, 200),
            title: `${store.name}: ${group.formWeight} price points`.slice(0, 200),
            detail: group.list.map((point) => `${money(point.price)} (${point.products})`).join(', ').slice(0, 1000),
            path,
          }}
        />
      </header>
      {group.list.length > 0 && <PointTable title="List prices" priceHeader="List price" points={group.list} />}
      {group.promotional.length > 0 && <PointTable title="Promotional prices" priceHeader="Promotional price" points={group.promotional} />}
    </section>
  );

  if (phone) {
    return (
      <div class="price-points">
        <WhenClosed>
          <CategoryChips label="Category" categories={categories.map((candidate) => candidate.category)} selected={category.category} onSelect={setSelected} />
        </WhenClosed>
        <Screens label={`${category.category} by form and weight`}>
          {category.groups.map((group) => {
            const prices = (group.list.length > 0 ? group.list : group.promotional).map((point) => point.price);
            return (
              <Screen key={group.formWeight} id={slugOf(group.formWeight)} title={group.formWeight} figure={String(prices.length)} detail={priceSpan(prices, group.list.length > 0)}>
                {card(group)}
              </Screen>
            );
          })}
        </Screens>
      </div>
    );
  }

  return (
    <div class="price-points">
      <p class="basis">
        Every distinct price at each exact form and weight, with the number of products at that price. Single items only. Edibles are grouped by package size, such as 100 mg. List prices and promotional
        prices are kept apart. Tax gap is the adult-use out-the-door price minus the medical one.
      </p>
      <CategoryChips label="Category" categories={categories.map((candidate) => candidate.category)} selected={category.category} onSelect={setSelected} />
      <Exportable
        title={`${store.name}: ${category.category} price points${store.menuCapturedOn === null ? '' : `, menu as of ${longDate(store.menuCapturedOn)}`}`}
        note="Every distinct price at each exact form and weight, with the number of products at that price. Single items only. Edibles are grouped by package size, such as 100 mg."
        rows={async () => pricePointGrid(category)}
      >
        <div class="point-grid">
          {category.groups.map(card)}
        </div>
      </Exportable>
    </div>
  );
}
