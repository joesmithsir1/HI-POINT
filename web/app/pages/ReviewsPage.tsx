import type { ReviewHistory } from '../../../src/shared/api';
import { useReviews } from '../competitors-store';
import { monthYear } from '../dates';
import { count } from '../format';
import { PinButton } from '../parts/PinButton';
import { ReviewChart } from '../parts/ReviewChart';

function StoreReviews({ store, path }: { store: ReviewHistory; path: string }) {
  const first = store.months[0];
  const last = store.months.at(-1);
  const current = store.googleRating === null ? 'Not stated' : `${store.googleRating} stars`;
  return (
    <section class="plate review-plate">
      <header class="section-plate-head">
        <h2>{store.name}</h2>
        <PinButton
          item={{
            itemKey: `reviews:${store.storeId}`,
            title: `Google reviews: ${store.name}`,
            detail: `${current} from ${count(store.googleReviewCount ?? 0)} reviews`,
            path,
          }}
        />
      </header>
      <dl class="fact-tiles review-tiles">
        <div>
          <dt>Google rating today</dt>
          <dd>{current}</dd>
        </div>
        <div>
          <dt>Google reviews today</dt>
          <dd>{count(store.googleReviewCount ?? 0)}</dd>
        </div>
        {last !== undefined && (
          <div>
            <dt>Reviews read, with their dates</dt>
            <dd>
              {count(last.reviewsToDate)}, averaging {last.ratingToDate.toFixed(2)} stars
            </dd>
          </div>
        )}
      </dl>
      {first !== undefined && last !== undefined && (
        <>
          <h3>
            Reviews to date, by the month each was posted: {monthYear(first.month)} to {monthYear(last.month)}
          </h3>
          <ReviewChart months={store.months} label={`Line chart of ${store.name} reviews to date, ${monthYear(first.month)} to ${monthYear(last.month)}.`} />
          <details class="company-more">
            <summary>
              <span class="company-more-mark" aria-hidden="true" />
              Show the months as a table
            </summary>
            <table class="data-table review-table">
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">Reviews to date</th>
                  <th scope="col">Average rating to date</th>
                </tr>
              </thead>
              <tbody>
                {store.months.map((month) => (
                  <tr key={month.month}>
                    <th scope="row">{monthYear(month.month)}</th>
                    <td data-label="Reviews to date">{count(month.reviewsToDate)}</td>
                    <td data-label="Average rating to date">{month.ratingToDate.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}

export function ReviewsPage({ path }: { path: string }) {
  const reviews = useReviews();
  if (reviews === null) return <p class="empty">Loading the reviews.</p>;
  if (reviews.length === 0) return <p class="empty">No review data has been loaded yet.</p>;
  return (
    <div class="reviews">
      <p class="basis">
        Google reviews for Hi-Pointe and its five nearest competitors, Hi-Pointe first, then nearest first. The rating and count today are Google's
        own totals. The charts count the reviews that were read with their dates, so a chart can end above or below today's total. Each chart is drawn
        to its own scale.
      </p>
      <div class="review-grid">
        {reviews.map((store) => (
          <StoreReviews key={store.storeId} store={store} path={path} />
        ))}
      </div>
    </div>
  );
}
