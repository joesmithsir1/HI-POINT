import { useEffect, useRef, useState } from 'preact/hooks';
import type { TodaysPromotions as Report } from '../../../src/shared/api';
import { centralIsoDate, centralMinute } from '../../shared/central-time';
import { longDate } from '../dates';
import { count, money, productTitle } from '../format';
import { useHousePromotions } from '../house-promotions-store';
import { weekdayOf } from '../house-promotions';
import { FIT_CATEGORIES, joined, menusAreOld } from '../menu-fit';
import { useTodaysPromotions } from '../competitors-store';
import { largestCuts, offersToday, promotedCategories, promotionGroups, type PromotionGroup } from '../todays-promotions';
import { useNow } from '../use-now';
import { CategoryChips } from './CategoryChips';
import { HoursToday } from './HoursToday';

const SHOWN = 6;

function Offers({ now, today }: { now: number; today: string }) {
  const { report } = useHousePromotions();
  if (report === null) return null;
  const { timed, always } = offersToday(report.promotions, weekdayOf(today), centralMinute(now));
  return (
    <>
      <ul class="promo-offers">
        {timed.map(({ offer, when, on }) => (
          <li key={offer.id} class={on ? 'is-on' : undefined}>
            <strong>{offer.gives}</strong>
            <span>{offer.name}</span>
            <small>{when}</small>
          </li>
        ))}
      </ul>
      <details class="company-more">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          {count(always.length)} more that run every day
        </summary>
        <ul class="promo-always">
          {always.map((offer) => (
            <li key={offer.id}>
              <span>{offer.name}</span>
              <strong>{offer.gives}</strong>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}

function Largest({ report, onChoose }: { report: Report; onChoose: (category: string) => void }) {
  const home = report.stores.find((store) => store.isHiPointe);
  const rows = home === undefined ? [] : largestCuts(report.products, home.id, FIT_CATEGORIES);
  const nameOf = (id: number): string => report.stores.find((store) => store.id === id)?.name ?? '';
  const words = (products: number): string => `${count(products)} ${products === 1 ? 'product' : 'products'}`;
  const bar = (name: string, percent: number, detail: string, own: boolean) => (
    <span class={`promo-cut${own ? ' is-own' : ''}`}>
      <span>{name}</span>
      <span class="promo-cut-track">
        <span style={{ width: `${percent}%` }} />
      </span>
      <strong>{percent === 0 ? 'None' : `${percent}% off`}</strong>
      <small>{detail}</small>
    </span>
  );
  return (
    <div class="promo-largest">
      <h3>The largest discount today in each category</h3>
      <ul>
        {rows.map(({ category, best, ours }) => (
          <li key={category}>
            <button type="button" data-hint={`Shows every ${category} promotion below`} onClick={() => onChoose(category)}>
              <span class="promo-cut-category">{category}</span>
              {best.storeId !== home!.id && bar(nameOf(best.storeId), best.percent, `${best.brand}, ${words(best.products)}`, false)}
              {bar('Hi-Pointe', ours?.percent ?? 0, ours === null ? '' : words(ours.products), true)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Group({ group }: { group: PromotionGroup }) {
  const [open, setOpen] = useState(false);
  const { percent, brand, category, products } = group;
  return (
    <li class={open ? 'is-open' : undefined}>
      <button type="button" class="promo-row" aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong>{percent}% off</strong>
        <span>
          {brand === '' ? 'No brand listed' : brand}
          <small>{category}</small>
        </span>
        <span class="promo-count">
          {count(products.length)} {products.length === 1 ? 'product' : 'products'}
        </span>
        <span class="fit-mark" aria-hidden="true" />
      </button>
      {open && (
        <ul class="promo-products">
          {products.map((product, index) => (
            <li key={index}>
              <span>
                {productTitle(product.brand, product.name)}
                <small>{product.size}</small>
              </span>
              <s>{money(product.list)}</s>
              <b>{money(product.promo)}</b>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Store({ report, store, category, now, today }: { report: Report; store: Report['stores'][number]; category: string; now: number; today: string }) {
  const [all, setAll] = useState(false);
  const groups = promotionGroups(report.products, store.id, category);
  const products = groups.reduce((sum, group) => sum + group.products.length, 0);
  const old = menusAreOld(store.menuAsOf, today);
  return (
    <section class={`promo-store${store.isHiPointe ? ' is-home' : ''}`}>
      <header>
        <h3>{store.name}</h3>
        <HoursToday storeId={store.id} short />
      </header>
      {store.isHiPointe && category === '' && <Offers now={now} today={today} />}
      {store.isHiPointe && category === '' && groups.length > 0 && <h4>On the menu</h4>}
      {groups.length === 0 ? (
        <p class="promo-none">Nothing on promotion{category === '' ? '' : ` in ${category.toLowerCase()}`}.</p>
      ) : (
        <>
          <p class="promo-from">
            {count(products)} {products === 1 ? 'product' : 'products'} on promotion{old ? `, on the ${longDate(store.menuAsOf!)} menu` : ''}
          </p>
          <ul class="promo-rows">
            {(all ? groups : groups.slice(0, SHOWN)).map((group) => (
              <Group key={group.key} group={group} />
            ))}
          </ul>
          {groups.length > SHOWN && (
            <button class="button button-small" type="button" data-hint={all ? 'Shows only the largest promotions' : 'Shows every promotion at this store'} aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : `Show all ${count(groups.length)}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

export function TodaysPromotions({ onClose }: { onClose?: () => void }) {
  const now = useNow();
  const today = centralIsoDate(now);
  const report = useTodaysPromotions();
  const [category, setCategory] = useState('');
  const top = useRef<HTMLElement>(null);

  useEffect(() => {
    if (onClose !== undefined) top.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, []);

  const read = (report?.stores ?? []).filter((store) => store.menuAsOf !== null);
  const waiting = (report?.stores ?? []).filter((store) => store.menuAsOf === null);
  const old = report === null ? [] : report.stores.filter((store) => menusAreOld(store.menuAsOf, today));
  return (
    <section ref={top} class="plate promos-today" aria-labelledby="promos-today-title">
      <header class="section-plate-head">
        <h2 id="promos-today-title">Today’s promotions</h2>
        {onClose !== undefined && (
          <button class="button button-small" type="button" data-hint="Puts the promotions away" onClick={onClose}>
            Close
          </button>
        )}
      </header>
      {report === null ? (
        <p class="empty">Loading the promotions.</p>
      ) : (
        <>
          {old.length > 0 && <p class="notice">Newer menus have not come in, so some of these may have ended. Each store shows the date of its menu.</p>}
          <Largest report={report} onChoose={setCategory} />
          <CategoryChips label="Category" categories={promotedCategories(report, FIT_CATEGORIES)} selected={category} includeAll onSelect={setCategory} />
          <div class="promo-stores">
            {read.map((store) => (
              <Store key={store.id} report={report} store={store} category={category} now={now} today={today} />
            ))}
          </div>
          {waiting.length > 0 && <p class="basis">Not here yet, because their menus have not been read: {joined(waiting.map((store) => store.name))}.</p>}
          <p class="basis">List prices and promotional prices are before tax. Products a store marks as a promotion are counted. Hi-Pointe’s own discounts do not combine.</p>
        </>
      )}
    </section>
  );
}
