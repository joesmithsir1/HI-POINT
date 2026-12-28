import { useEffect, useState } from 'preact/hooks';
import { LIMITS, type MenuPage, type StoreSummary } from '../../../src/shared/api';
import { api } from '../api';
import { usePhone } from '../phone';
import { menuShelf } from '../shelf';
import { openHistory } from '../price-history-store';
import { longDate } from '../dates';
import { everyPage, MENU_HEADERS, menuRow } from '../export/rows';
import { CategoryChips } from './CategoryChips';
import { Exportable } from './Exportable';
import { Pager } from './Pager';
import { BasisChoice, chosenBasis, Shelf } from './Shelf';

export function MenuBrowser({ store }: { store: StoreSummary }) {
  const [category, setCategory] = useState('');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [basis, setBasis] = useState(chosenBasis);
  const phone = usePhone();
  const [result, setResult] = useState<MenuPage | null>(null);

  useEffect(() => {
    let current = true;
    const query = new URLSearchParams({ by: 'product', category, search, page: String(page), ...(phone ? { size: String(LIMITS.phonePageSize) } : {}) });
    void api<MenuPage>('GET', `/api/stores/${store.id}/menu?${query}`).then((response) => {
      if (current) setResult(response.data);
    });
    return () => {
      current = false;
    };
  }, [store.id, category, search, page, phone]);

  function choose(next: string): void {
    setCategory(next);
    setPage(1);
  }

  function submit(event: Event): void {
    event.preventDefault();
    setSearch(typed.trim());
    setPage(1);
  }

  function clear(): void {
    setTyped('');
    setSearch('');
    setPage(1);
  }

  return (
    <div class="menu-browser">
      <CategoryChips label="Category" categories={store.categories.map((row) => row.category)} selected={category} includeAll onSelect={choose} />
      <form class="search-row" role="search" onSubmit={submit}>
        <label class="visually-hidden" for={`menu-search-${store.id}`}>
          Search this menu by brand or product name
        </label>
        <input
          id={`menu-search-${store.id}`}
          type="search"
          maxLength={LIMITS.searchText}
          placeholder="Brand or product name"
          value={typed}
          onInput={(event) => setTyped(event.currentTarget.value)}
        />
        <button data-hint="Finds products on this menu by brand or name" class="button" type="submit">
          Search
        </button>
        {search !== '' && (
          <button data-hint="Clears the search and shows the whole menu" class="button" type="button" onClick={clear}>
            Clear
          </button>
        )}
      </form>
      <BasisChoice basis={basis} onChoose={setBasis} />
      {result !== null && (
        <>
          {!phone && <Pager page={result.page} pageSize={result.pageSize} total={result.total} noun="products" onPage={setPage} />}
          {result.products.length > 0 && (
            <Exportable
              title={`${store.name} menu${category === '' ? '' : `, ${category}`}${search === '' ? '' : `, matching ${search}`}${store.menuCapturedOn === null ? '' : `, as of ${longDate(store.menuCapturedOn)}`}`}
              note={`Every size of all ${result.total} products, every page. List prices and promotional prices are kept apart.`}
              rows={async (report) => {
                const products = await everyPage(
                  async (number) => (await api<MenuPage>('GET', `/api/stores/${store.id}/menu?${new URLSearchParams({ category, search, page: String(number), size: String(LIMITS.exportPageSize) })}`)).data,
                  (found) => found.products,
                  report,
                );
                return products === null ? null : { headers: MENU_HEADERS, rows: products.map(menuRow) };
              }}
            >
              <Shelf products={menuShelf(result.products)} basis={basis} store={store} onHistory={(listingKey) => openHistory({ storeId: store.id, listingKey })} />
            </Exportable>
          )}
          {(phone || result.total > result.pageSize) && <Pager page={result.page} pageSize={result.pageSize} total={result.total} noun="products" onPage={setPage} />}
        </>
      )}
    </div>
  );
}
