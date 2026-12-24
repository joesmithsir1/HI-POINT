import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, type HistoryLine, type PriceHistory, type PriceHistorySearch, type StoreSummary, type TrackedListing } from '../../../src/shared/api';
import { api } from '../api';
import { addDays, longDate } from '../dates';
import { count, money, productTitle } from '../format';
import { changesOf, finding, holdAnswer, listPath, plotFor, priceOn, promoSpans, saleHolds, type HistoryBasis, type HistoryPlot } from '../price-history';
import { chooseListing, HISTORY_PATH, useChosenListing } from '../price-history-store';
import { useStores } from '../stores-store';
import { useSaleMoves } from '../competitors-store';
import { AnswerTitle } from '../parts/AnswerTitle';
import { CategoryChips } from '../parts/CategoryChips';
import { Choices } from '../parts/Choices';
import { Exportable } from '../parts/Exportable';
import { PinButton } from '../parts/PinButton';

const BASES: Array<{ id: HistoryBasis; label: string }> = [
  { id: 'price', label: 'Before tax' },
  { id: 'outTheDoorAdultUse', label: 'Out the door, adult-use' },
  { id: 'outTheDoorMedical', label: 'Out the door, medical' },
];
const STEP = 8;
const LARGE = { height: 260, pad: { top: 18, right: 18, bottom: 34, left: 62 } };
const SMALL = { height: 130, pad: { top: 12, right: 10, bottom: 26, left: 52 } };

function useWidth(): [{ current: HTMLDivElement | null }, number] {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = frame.current;
    if (element === null) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    setWidth(element.clientWidth);
    return () => observer.disconnect();
  }, []);
  return [frame, width];
}

function PriceLine({ line, scale, basis, large }: { line: HistoryLine; scale: HistoryLine[]; basis: HistoryBasis; large: boolean }) {
  const [frame, width] = useWidth();
  const [at, setAt] = useState<string | null>(null);
  const { height, pad } = large ? LARGE : SMALL;
  const plot: HistoryPlot | null = width === 0 ? null : plotFor(scale, basis, width, height, pad);
  const first = line.points[0]!.onDate;
  const shown = at === null ? null : priceOn(line, at);

  function track(event: PointerEvent): void {
    const bounds = frame.current?.getBoundingClientRect();
    if (bounds === undefined || plot === null) return;
    const share = Math.min(1, Math.max(0, (event.clientX - bounds.left - plot.left) / (plot.right - plot.left)));
    const start = plot.dates[0]!.iso;
    const iso = addDays(start, Math.round(share * plot.days));
    setAt(iso < first ? first : iso > line.seenThrough ? line.seenThrough : iso);
  }

  function step(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next = addDays(at ?? line.seenThrough, event.key === 'ArrowRight' ? 1 : -1);
    if (next >= first && next <= line.seenThrough) setAt(next);
  }

  return (
    <div
      class="chart history-chart"
      ref={frame}
      tabIndex={0}
      role="img"
      aria-label={`${finding(line, basis)} Left and right arrow keys read each day.`}
      onPointerMove={track}
      onPointerDown={track}
      onPointerLeave={() => setAt(null)}
      onKeyDown={step}
      onBlur={() => setAt(null)}
    >
      {plot !== null && (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false">
          {plot.ticks.map((tick) => (
            <g key={tick.value}>
              <line class="chart-grid" x1={plot.left} x2={plot.right} y1={tick.y} y2={tick.y} />
              <text class="chart-tick" x={plot.left - 8} y={tick.y} text-anchor="end" dominant-baseline="middle">
                {money(tick.value)}
              </text>
            </g>
          ))}
          {plot.dates
            .filter((_, index) => large || index === 0 || index === plot.dates.length - 1)
            .map((mark) => (
              <text class="chart-tick" key={mark.iso} x={mark.x} y={height - 8} text-anchor={mark.anchor}>
                {longDate(mark.iso)}
              </text>
            ))}
          {promoSpans(line, basis, plot).map((span) => (
            <line class="history-promo" key={`${span.from}`} x1={span.from} x2={span.to} y1={span.y} y2={span.y} />
          ))}
          <path class={`chart-line${line.isHiPointe ? ' is-us' : ''}`} d={listPath(line, basis, plot)} />
          {line.points
            .filter((point, index) => index > 0 && point.list.price !== line.points[index - 1]!.list.price)
            .map((point) => (
              <circle class="chart-point" key={point.onDate} cx={plot.x(point.onDate)} cy={plot.y(point.list[basis])} r="4" />
            ))}
          {at !== null && <line class="chart-crosshair" x1={plot.x(at)} x2={plot.x(at)} y1={plot.top} y2={plot.bottom} />}
        </svg>
      )}
      {plot !== null && at !== null && shown !== null && (
        <div class={`chart-tip${plot.x(at) > width / 2 ? ' is-left' : ''}`} style={{ left: `${plot.x(at)}px` }}>
          <span class="chart-tip-value">{money(shown.list[basis])}</span>
          <span class="chart-tip-label">
            {' '}
            list price{shown.promo === null ? '' : `, ${money(shown.promo[basis])} on promotion`}, {longDate(at)}
          </span>
        </div>
      )}
    </div>
  );
}

const nameOf = (row: TrackedListing): string => productTitle(row.brand, row.productName);

function Detail({ path }: { path: string }) {
  const chosen = useChosenListing()!;
  const [basis, setBasis] = useState<HistoryBasis>('price');
  const [history, setHistory] = useState<PriceHistory | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    setHistory(null);
    setFailed(false);
    void api<PriceHistory>('GET', `/api/price-history/product?${new URLSearchParams({ store: String(chosen.storeId), product: chosen.listingKey })}`).then((result) => {
      if (!current) return;
      if (result.ok && result.data !== null) setHistory(result.data);
      else setFailed(true);
    });
    return () => {
      current = false;
    };
  }, [chosen.storeId, chosen.listingKey]);

  const back = (
    <button data-hint="Goes back to the list of products" class="button button-small" type="button" onClick={() => chooseListing(null)}>
      All products
    </button>
  );
  if (failed)
    return (
      <div class="history">
        {back}
        <p class="empty">No price is recorded for this product yet. Prices are recorded from each day’s menu.</p>
      </div>
    );
  if (history === null) return <p class="empty">Loading the prices.</p>;
  const line = history.chosen;
  const scale = [line, ...history.beside];
  const words = finding(line, basis);
  return (
    <div class="history">
      <div class="history-top">
        {back}
        <div class="history-basis">
          <Choices label="Price shown" id="history-basis" choices={BASES} chosen={basis} onChoose={setBasis} />
        </div>
      </div>
      <section class="plate history-plate">
        <header class="section-plate-head">
          <div>
            <h2>{nameOf(line)}</h2>
            <p class="basis">
              {line.store}. {line.category}, {line.formWeight}.
            </p>
          </div>
          <PinButton item={{ itemKey: `price-history:${line.storeId}:${line.listingKey}`.slice(0, 200), title: `${nameOf(line)}, price at ${line.store}`.slice(0, 200), detail: words.slice(0, 1000), path }} />
        </header>
        <p class="history-finding">{words}</p>
        <PriceLine line={line} scale={[line]} basis={basis} large />
        <p class="history-key">
          <span class="history-key-list">List price</span>
          <span class="history-key-promo">Promotional price, on the days there was one</span>
        </p>
        <Exportable title={`${nameOf(line)} at ${line.store}: every price change`} note={`${BASES.find((each) => each.id === basis)!.label}. List prices and promotional prices are kept apart.`}>
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">From</th>
                <th scope="col">List price</th>
                <th scope="col">Change in list price</th>
                <th scope="col">Promotional price</th>
              </tr>
            </thead>
            <tbody>
              {changesOf(line, basis)
                .reverse()
                .map((change) => (
                  <tr key={change.onDate}>
                    <th scope="row">{longDate(change.onDate)}</th>
                    <td data-label="List price" data-key="">
                      {money(change.now)}
                    </td>
                    <td data-label="Change in list price">
                      {change.before === null ? 'First recorded price' : change.before === change.now ? 'None' : `${money(Math.abs(change.now - change.before))} ${change.now < change.before ? 'lower' : 'higher'}`}
                    </td>
                    <td data-label="Promotional price">{change.promo === null ? 'None' : money(change.promo)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Exportable>
      </section>
      <section class="plate history-plate">
        <h2>The same brand, form and weight at the other stores</h2>
        <p class="basis">
          {line.brand === '' ? 'The brand' : line.brand}, {line.formWeight}. Every chart uses the same price scale and the same days.
        </p>
        {history.beside.length === 0 ? (
          <p class="empty">No other store on this site has had this brand in this form and weight since prices were first recorded.</p>
        ) : (
          <ul class="history-beside">
            {history.beside.map((other) => (
              <li key={`${other.storeId}:${other.listingKey}`}>
                <button data-hint="Opens the price history of this product" class="history-open" type="button" onClick={() => chooseListing({ storeId: other.storeId, listingKey: other.listingKey })}>
                  <span class="history-store">{other.store}</span>
                  <span class="history-name">{nameOf(other)}</span>
                </button>
                <span class="history-now">
                  {money(other.points.at(-1)!.list[basis])}
                  <span>{other.goneOn === null ? 'list price now' : `until ${longDate(other.goneOn)}`}</span>
                </span>
                <PriceLine line={other} scale={scale} basis={basis} large={false} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

const changedText = (row: TrackedListing): string => (row.changes === 0 ? 'No change yet' : row.changes === 1 ? '1 list or promotional price change' : `${row.changes} list or promotional price changes`);

function Finder({ stores }: { stores: StoreSummary[] }) {
  const [store, setStore] = useState(() => stores.find((each) => each.isHiPointe)?.id ?? stores[0]!.id);
  const [category, setCategory] = useState('');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<PriceHistorySearch | null>(null);
  const [failed, setFailed] = useState(false);
  const [most, setMost] = useState(STEP);
  const moves = useSaleMoves();
  const holds = saleHolds(stores, moves ?? []);
  const compared = holds.length > 0;
  const chosen = stores.find((each) => each.id === store)!;
  const answer = holdAnswer(holds);

  useEffect(() => {
    let current = true;
    void api<PriceHistorySearch>('GET', `/api/price-history?${new URLSearchParams({ store: String(store), category, search })}`).then((result) => {
      if (!current) return;
      setFailed(!result.ok);
      setMost(STEP);
      setFound(result.data);
    });
    return () => {
      current = false;
    };
  }, [store, category, search]);

  return (
    <section class="plate history-plate answer-plate">
      {moves === null ? (
        <p class="empty">Loading the prices.</p>
      ) : (
        <>
          <header class="section-plate-head">
            <AnswerTitle text={answer.text} />
            {compared && <PinButton item={{ itemKey: 'price-history:holds', title: answer.text, detail: answer.proof, path: HISTORY_PATH }} />}
          </header>
          <p class="voices-proof">{answer.proof}</p>
        </>
      )}
      <h3 class="voices-where">{compared ? 'Sale prices that have not changed. Choose a store to see its products' : 'Choose a store to see its products'}</h3>
      <ul class="voices-rows share-rows hold-rows">
        {stores.map((each) => {
          const row = holds.find((hold) => hold.storeId === each.id);
          return (
            <li key={each.id} class={each.isHiPointe ? 'is-us' : undefined}>
              <button type="button" class="voices-row" aria-pressed={store === each.id} onClick={() => setStore(each.id)}>
                <span class="voices-store">{each.name}</span>
                {compared && (
                  <span class="share-bar" aria-hidden="true">
                    <span style={{ width: `${row !== undefined ? (row.held / row.onSale) * 100 : 0}%` }} />
                  </span>
                )}
                <span class="voices-share">{row !== undefined ? `${count(row.held)} of ${count(row.onSale)}` : each.menuCapturedOn === null ? 'No menu yet' : compared ? 'None to compare' : ''}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <h3 class="voices-where">Prices at {chosen.name}</h3>
      <CategoryChips label="Category" categories={chosen.categories.map((row) => row.category)} selected={category} includeAll onSelect={setCategory} />
      <form
        class="search-row"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(typed.trim());
        }}
      >
        <label class="visually-hidden" for="history-search">
          Search by brand or product name
        </label>
        <input id="history-search" type="search" maxLength={LIMITS.searchText} placeholder="Brand or product name" value={typed} onInput={(event) => setTyped(event.currentTarget.value)} />
        <button data-hint="Finds products by brand or name" class="button" type="submit">
          Search
        </button>
      </form>
      {failed && <p class="notice">The products did not load. Try again.</p>}
      {found !== null && found.total === 0 && (
        <p class="empty">{search === '' && category === '' ? 'No prices are recorded for this store yet. They start with its first daily menu.' : 'No product matches.'}</p>
      )}
      {found !== null && found.total > 0 && (
        <>
          <p class="basis">
            {found.total === 1 ? '1 product' : `${count(found.total)} products`}
            , the most changed first.
          </p>
          <ul class="history-list">
            {found.listings.slice(0, most).map((row) => (
              <li key={row.listingKey}>
                <button data-hint="Opens the price history of this product" class="history-row" type="button" onClick={() => chooseListing({ storeId: row.storeId, listingKey: row.listingKey })}>
                  <span class="history-name">{nameOf(row)}</span>
                  <span class="history-form">
                    {row.category}, {row.formWeight}
                  </span>
                  <span class="history-now">
                    {money(row.listPrice)}
                    <span>{row.goneOn === null ? 'list price' : `off the menu ${longDate(row.goneOn)}`}</span>
                  </span>
                  <span class={`history-times${row.changes > 0 ? ' has-changes' : ''}`}>{changedText(row)}</span>
                </button>
              </li>
            ))}
          </ul>
          {found.listings.length > most && (
            <button data-hint="Lists more of these products" type="button" class="button change-more" onClick={() => setMost(most + STEP)}>
              Show more
            </button>
          )}
          {found.total > found.listings.length && most >= found.listings.length && <p class="basis">Search to find any of the others.</p>}
        </>
      )}
    </section>
  );
}

export function PriceHistoryPage({ path }: { path: string }) {
  const stores = useStores();
  const chosen = useChosenListing();
  if (stores === null) return <p class="empty">Loading the stores.</p>;
  return chosen === null ? <Finder stores={stores} /> : <Detail path={path === '' ? HISTORY_PATH : path} />;
}

