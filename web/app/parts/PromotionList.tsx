import { useEffect, useState } from 'preact/hooks';
import { LIMITS, type PromotionPage, type StoreSummary } from '../../../src/shared/api';
import { api } from '../api';
import { longDate } from '../dates';
import { DEAL_HEADERS, dealRow, everyPage } from '../export/rows';
import { money } from '../format';
import { usePhone } from '../phone';
import { CategoryChips } from './CategoryChips';
import { Exportable } from './Exportable';
import { Pager } from './Pager';

const NOT_MARKED = 'Sale price, not marked as a promotion';

export function PromotionList({ store }: { store: StoreSummary }) {
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const phone = usePhone();
  const [result, setResult] = useState<PromotionPage | null>(null);

  useEffect(() => {
    let current = true;
    const query = new URLSearchParams({ category, page: String(page), ...(phone ? { size: String(LIMITS.phonePageSize) } : {}) });
    void api<PromotionPage>('GET', `/api/stores/${store.id}/promotions?${query}`).then((response) => {
      if (current) setResult(response.data);
    });
    return () => {
      current = false;
    };
  }, [store.id, category, page, phone]);

  return (
    <div class="promotion-list">
      <p class="basis">
        Every product listed below its list price, largest discount first within each category. A sale price the store does not mark as a promotion is labeled. List and sale prices are shown side by side for the same
        product only. Packs and bundles are marked.
      </p>
      <CategoryChips
        label="Category"
        categories={store.categories.map((row) => row.category)}
        selected={category}
        includeAll
        onSelect={(next) => {
          setCategory(next);
          setPage(1);
        }}
      />
      {result !== null && (
        <>
          {!phone && <Pager page={result.page} pageSize={result.pageSize} total={result.total} noun="promotions" onPage={setPage} />}
          {result.promotions.length > 0 && (
            <Exportable
              title={`${store.name} promotions today${category === '' ? '' : `, ${category}`}${store.menuCapturedOn === null ? '' : `, as of ${longDate(store.menuCapturedOn)}`}`}
              note={`All ${result.total} discounted products, every page, largest discount first within each category.`}
              rows={async (report) => {
                const promotions = await everyPage(
                  async (number) => (await api<PromotionPage>('GET', `/api/stores/${store.id}/promotions?${new URLSearchParams({ category, page: String(number), size: String(LIMITS.exportPageSize) })}`)).data,
                  (found) => found.promotions,
                  report,
                );
                return promotions === null ? null : { headers: [...DEAL_HEADERS, 'Marked as a promotion'], rows: promotions.map((row) => [...dealRow(row), row.onPromotion ? 'Yes' : 'No']) };
              }}
            >
              <table class="data-table">
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Brand</th>
                    <th scope="col">List price</th>
                    <th scope="col">Sale price</th>
                    <th scope="col">Out the door, adult-use</th>
                    <th scope="col">Out the door, medical</th>
                    <th scope="col">Tax gap, adult-use over medical</th>
                  </tr>
                </thead>
                <tbody>
                  {result.promotions.map((row) => (
                    <tr key={row.id}>
                      <th scope="row">
                        <span class="deal-category">{row.category}</span>
                        <span class="deal-product">{row.productName}</span>
                        <span class="deal-form">{[row.formWeight, row.isSingle ? '' : 'Pack or bundle', row.onPromotion ? '' : NOT_MARKED].filter((part) => part !== '').join(', ')}</span>
                      </th>
                      <td data-label="Brand">{row.brand === '' ? 'Not stated' : row.brand}</td>
                      <td data-label="List price">{money(row.listPrice)}</td>
                      <td data-label="Sale price" data-key="">
                        <span>
                          {money(row.promoPrice)}
                          <span class="deal-off">{row.percentOff}% off</span>
                        </span>
                      </td>
                      <td data-label="Out the door, adult-use">{money(row.outTheDoorAdultUse)}</td>
                      <td data-label="Out the door, medical">{money(row.outTheDoorMedical)}</td>
                      <td data-label="Tax gap, adult-use over medical">{money(row.outTheDoorAdultUse - row.outTheDoorMedical)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Exportable>
          )}
          {(phone || result.total > result.pageSize) && <Pager page={result.page} pageSize={result.pageSize} total={result.total} noun="promotions" onPage={setPage} />}
        </>
      )}
    </div>
  );
}
