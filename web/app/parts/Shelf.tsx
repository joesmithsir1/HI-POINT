import type { StoreSummary } from '../../../src/shared/api';
import { money } from '../format';
import { PRICE_BASES, priceOn, type PriceBasis, type ShelfProduct, type ShelfSize } from '../shelf';
import { Choices } from './Choices';

const picked: { basis: PriceBasis } = { basis: 'list' };

export const chosenBasis = (): PriceBasis => picked.basis;

export function BasisChoice({ basis, onChoose }: { basis: PriceBasis; onChoose: (basis: PriceBasis) => void }) {
  return (
    <Choices
      label="Prices shown"
      id="shelf-basis"
      choices={PRICE_BASES}
      chosen={basis}
      onChoose={(id) => {
        picked.basis = id;
        onChoose(id);
      }}
    />
  );
}

function Price({ size, basis, store }: { size: ShelfSize; basis: PriceBasis; store: StoreSummary }) {
  return (
    <>
      {size.size !== '' && <span class="shelf-size">{size.size}</span>}
      {size.sale !== null && <s>{money(priceOn(basis, size.list, store))}</s>}
      <strong>{money(priceOn(basis, size.sale ?? size.list, store))}</strong>
      {size.percent !== null && size.percent > 0 && <small>{size.percent}% off</small>}
    </>
  );
}

export function Shelf({ products, basis, store, onHistory }: { products: ShelfProduct[]; basis: PriceBasis; store: StoreSummary; onHistory?: (listingKey: string) => void }) {
  return (
    <ul class="shelf">
      {products.map((product, index) => (
        <li key={product.key} class="shelf-row">
          {product.category !== products[index - 1]?.category && <h3 class="shelf-category">{product.category}</h3>}
          <div class="shelf-product">
            <p class="shelf-name">{product.name}</p>
            <p class="shelf-detail">{product.detail}</p>
          </div>
          <ul class="shelf-sizes" aria-label={`Sizes and prices: ${product.name}`}>
            {product.sizes.map((size, place) => (
              <li key={place} class={size.sale === null ? undefined : 'is-sale'}>
                {onHistory !== undefined && size.listingKey !== '' ? (
                  <button type="button" data-hint="Shows every price this has had here, and the same brand, form and weight at the other stores" aria-label={`Price history: ${product.name}, ${size.size}`} onClick={() => onHistory(size.listingKey)}>
                    <Price size={size} basis={basis} store={store} />
                  </button>
                ) : (
                  <span>
                    <Price size={size} basis={basis} store={store} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
