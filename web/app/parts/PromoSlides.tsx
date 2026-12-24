import { useEffect, useState } from 'preact/hooks';
import { nextIndex, previousIndex } from '../cycle';
import { useDeals } from '../deals-store';
import { money, productTitle } from '../format';
import { Link } from '../router';

const SECONDS_PER_SLIDE = 8;

export function PromoSlides() {
  const report = useDeals();
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const slides = report?.largest ?? [];

  useEffect(() => {
    if (held || slides.length < 2) return;
    const timer = setTimeout(() => setIndex((current) => nextIndex(current, slides.length)), SECONDS_PER_SLIDE * 1000);
    return () => clearTimeout(timer);
  }, [held, index, slides.length]);

  const deal = slides[Math.min(index, slides.length - 1)];
  if (deal === undefined) return null;

  return (
    <aside
      class="plate promo-slides rail-late"
      aria-labelledby="promo-slides-title"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocusIn={() => setHeld(true)}
      onFocusOut={() => setHeld(false)}
    >
      <div class="promo-slides-head">
        <h2 id="promo-slides-title">Competitor promotions</h2>
        <span class="promo-slides-count">
          {index + 1} of {slides.length}
        </span>
      </div>
      <p class="promo-slide-off">{deal.percentOff}% off</p>
      <p class="promo-slide-store">{deal.store}</p>
      <p class="promo-slide-product">{productTitle(deal.brand, deal.productName)}</p>
      <p class="promo-slide-price">
        {deal.formWeight}. List price {money(deal.listPrice)}, promotional price {money(deal.promoPrice)}.
      </p>
      <div class="promo-slides-actions">
        <button data-hint="Shows the promotion before" class="button button-small" type="button" onClick={() => setIndex(previousIndex(index, slides.length))}>
          Previous
        </button>
        <button data-hint="Shows the promotion after" class="button button-small" type="button" onClick={() => setIndex(nextIndex(index, slides.length))}>
          Next
        </button>
        <Link class="promo-slides-all" href="/competitors/promotions">
          All promotions
        </Link>
      </div>
    </aside>
  );
}
