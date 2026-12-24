import { useEffect, useState } from 'preact/hooks';
import { LIMITS, type MenuPage, type MenuProduct, type StoreSummary } from '../../../src/shared/api';
import { api } from '../api';
import { money } from '../format';
import { usePhone } from '../phone';
import { openHistory } from '../price-history-store';
import { longDate } from '../dates';
import { everyPage, MENU_HEADERS, menuRow } from '../export/rows';
import { CategoryChips } from './CategoryChips';
import { Exportable } from './Exportable';
import { Pager } from './Pager';

function details(product: MenuProduct): string {
  const tier = product.extractTier !== '' && product.extractTier !== product.form ? product.extractTier : '';
  const size = product.weightOrSize === 'unit' || product.weightOrSize === 'pack' ? '' : product.weightOrSize;
  const pack = product.isSingle ? '' : product.packCount === null ? 'Pack or bundle' : `Pack of ${product.packCount}`;
  return [product.form, tier, size, product.strainType, pack].filter((part) => part !== '').join(', ');
}

export function MenuBrowser({ store }: { store: StoreSummary }) {
  const [category, setCategory] = useState('');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const phone = usePhone();
  const [result, setResult] = useState<MenuPage | null>(null);

  useEffect(() => {
    let current = true;
    const query = new URLSearchParams({ category, search, page: String(page), ...(phone ? { size: String(LIMITS.phonePageSize) } : {}) });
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
      {result !== null && (
        <>
          {!phone && <Pager page={result.page} pageSize={result.pageSize} total={result.total} noun="products" onPage={setPage} />}
          {result.products.length > 0 && (
            <Exportable
              title={`${store.name} menu${category === '' ? '' : `, ${category}`}${search === '' ? '' : `, matching ${search}`}${store.menuCapturedOn === null ? '' : `, as of ${longDate(store.menuCapturedOn)}`}`}
              note={`All ${result.total} products, every page. List prices and promotional prices are kept apart.`}
              rows={async (report) => {
                const products = await everyPage(
                  async (number) => (await api<MenuPage>('GET', `/api/stores/${store.id}/menu?${new URLSearchParams({ category, search, page: String(number), size: String(LIMITS.exportPageSize) })}`)).data,
                  (found) => found.products,
                  report,
                );
                return products === null ? null : { headers: MENU_HEADERS, rows: products.map(menuRow) };
              }}
            >
              <table class="data-table">
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Brand</th>
                    <th scope="col">THC</th>
                    <th scope="col">List price</th>
                    <th scope="col">Out the door, adult-use</th>
                    <th scope="col">Out the door, medical</th>
                    <th scope="col">Tax gap, adult-use over medical</th>
                    <th scope="col">Promotional price today</th>
                  </tr>
                </thead>
                <tbody>
                  {result.products.map((product) => (
                    <tr key={product.id}>
                      <th scope="row">
                        <span class="deal-category">{product.category}</span>
                        <span class="deal-product">{product.productName}</span>
                        <span class="deal-form">{details(product)}</span>
                        {product.listingKey !== '' && (
                          <button data-hint="Shows every price this product has had here, and the same brand, form and weight at the other stores" class="history-link" type="button" aria-label={`Price history: ${product.productName}`} onClick={() => openHistory({ storeId: store.id, listingKey: product.listingKey })}>
                            Price history
                          </button>
                        )}
                      </th>
                      <td data-label="Brand">{product.brand === '' ? 'Not stated' : product.brand}</td>
                      <td data-label="THC">{product.thc === null ? 'Not stated' : `${product.thc}${product.thcUnit === '%' ? '%' : ' mg'}`}</td>
                      <td data-label="List price" data-key="">{money(product.listPrice)}</td>
                      <td data-label="Out the door, adult-use">{money(product.listOutTheDoorAdultUse)}</td>
                      <td data-label="Out the door, medical">{money(product.listOutTheDoorMedical)}</td>
                      <td data-label="Tax gap, adult-use over medical">{money(product.listOutTheDoorAdultUse - product.listOutTheDoorMedical)}</td>
                      <td data-label="Promotional price today">{product.promoPrice === null ? 'None' : money(product.promoPrice)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Exportable>
          )}
          {(phone || result.total > result.pageSize) && <Pager page={result.page} pageSize={result.pageSize} total={result.total} noun="products" onPage={setPage} />}
        </>
      )}
    </div>
  );
}
