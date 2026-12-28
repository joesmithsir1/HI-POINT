import { useEffect, useState } from 'preact/hooks';
import { LIMITS, type PromotionPage, type StoreSummary } from '../../../src/shared/api';
import { api } from '../api';
import { longDate } from '../dates';
import { DEAL_HEADERS, dealRow, everyPage } from '../export/rows';
import { usePhone } from '../phone';
import { promotionShelf } from '../shelf';
import { CategoryChips } from './CategoryChips';
import { Exportable } from './Exportable';
import { Pager } from './Pager';
import { BasisChoice, chosenBasis, Shelf } from './Shelf';

export function PromotionList({ store }: { store: StoreSummary }) {
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [basis, setBasis] = useState(chosenBasis);
  const phone = usePhone();
  const [result, setResult] = useState<PromotionPage | null>(null);

  useEffect(() => {
    let current = true;
    const query = new URLSearchParams({ by: 'product', category, page: String(page), ...(phone ? { size: String(LIMITS.phonePageSize) } : {}) });
    void api<PromotionPage>('GET', `/api/stores/${store.id}/promotions?${query}`).then((response) => {
      if (current) setResult(response.data);
    });
    return () => {
      current = false;
    };
  }, [store.id, category, page, phone]);

  return (
    <div class="promotion-list">
      <p class="basis">Largest discount first in each category. Each product is listed once, with every size on sale.</p>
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
      <BasisChoice basis={basis} onChoose={setBasis} />
      {result !== null && (
        <>
          {!phone && <Pager page={result.page} pageSize={result.pageSize} total={result.total} noun="products" onPage={setPage} />}
          {result.promotions.length > 0 && (
            <Exportable
              title={`${store.name} promotions today${category === '' ? '' : `, ${category}`}${store.menuCapturedOn === null ? '' : `, as of ${longDate(store.menuCapturedOn)}`}`}
              note={`Every size of all ${result.total} discounted products, every page, largest discount first within each category.`}
              rows={async (report) => {
                const promotions = await everyPage(
                  async (number) => (await api<PromotionPage>('GET', `/api/stores/${store.id}/promotions?${new URLSearchParams({ category, page: String(number), size: String(LIMITS.exportPageSize) })}`)).data,
                  (found) => found.promotions,
                  report,
                );
                return promotions === null ? null : { headers: [...DEAL_HEADERS, 'Marked as a promotion'], rows: promotions.map((row) => [...dealRow(row), row.onPromotion ? 'Yes' : 'No']) };
              }}
            >
              <Shelf products={promotionShelf(result.promotions)} basis={basis} store={store} />
            </Exportable>
          )}
          {(phone || result.total > result.pageSize) && <Pager page={result.page} pageSize={result.pageSize} total={result.total} noun="products" onPage={setPage} />}
        </>
      )}
    </div>
  );
}
