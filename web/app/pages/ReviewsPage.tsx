import type { ReviewHistory, StoreVoice } from '../../../src/shared/api';
import { useCustomerReviews, useReviews } from '../competitors-store';
import { voiceOf } from '../customer-reviews';
import { monthYear } from '../dates';
import { CHART_TALL, CHART_WIDE, reviewChartSvg } from '../export/review-chart-svg';
import { count } from '../format';
import { CustomerVoices, StoreVoicePanel } from '../parts/CustomerVoices';
import { Exportable } from '../parts/Exportable';
import { PinButton } from '../parts/PinButton';
import { ReviewChart } from '../parts/ReviewChart';
import { Screen, Screens } from '../parts/Screens';
import { usePhone } from '../phone';
import { slugOf } from '../trail';

function StoreReviews({ store, voice, path }: { store: ReviewHistory; voice: StoreVoice | undefined; path: string }) {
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
      {voice === undefined ? store.months.length === 0 && <p class="basis">The reviews of this store have not been read. Its Google rating and number of reviews are below.</p> : <StoreVoicePanel voice={voice} />}
      <h3 class="review-over-time">Rating and number of reviews</h3>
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
        <details class="company-more review-history">
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            Reviews to date, by the month each was posted: {monthYear(first.month)} to {monthYear(last.month)}
          </summary>
          <Exportable
            title={`${store.name}: Google reviews to date, by the month each was posted, ${monthYear(first.month)} to ${monthYear(last.month)}`}
            note={`${count(last.reviewsToDate)} reviews read with their dates, averaging ${last.ratingToDate.toFixed(2)} stars.`}
            picture={() => ({
              title: `${store.name} Google reviews to date, ${monthYear(first.month)} to ${monthYear(last.month)}`,
              svg: reviewChartSvg(
                `${store.name}: Google reviews to date`,
                `By the month each review was posted, ${monthYear(first.month)} to ${monthYear(last.month)}. ${count(last.reviewsToDate)} reviews read, averaging ${last.ratingToDate.toFixed(2)} stars.`,
                store.months,
              ),
              width: CHART_WIDE,
              height: CHART_TALL,
            })}
          >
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
          </Exportable>
        </details>
      )}
    </section>
  );
}

export function ReviewsPage({ path }: { path: string }) {
  const reviews = useReviews();
  const voices = useCustomerReviews();
  const phone = usePhone();
  if (reviews === null) return <p class="empty">Loading the reviews.</p>;
  if (reviews.length === 0) return <p class="empty">No review data has been loaded yet.</p>;
  if (phone) {
    return (
      <div class="reviews">
        <Screens label="Customer reviews">
          {voices !== null && (
            <Screen id="every-store" title="Every store together" figure={count(voices.reviewsRead)} detail="Reviews read, and what they say">
              <CustomerVoices report={voices} path={path} />
            </Screen>
          )}
          {reviews.map((store) => {
            const voice = voices === null ? undefined : voiceOf(voices.stores, store.storeId);
            return (
              <Screen key={store.storeId} id={slugOf(store.name)} title={store.name} figure={store.googleRating === null ? '' : String(store.googleRating)} detail={voice === undefined ? `${count(store.googleReviewCount ?? 0)} Google reviews` : voice.lead}>
                <StoreReviews store={store} voice={voice} path={path} />
              </Screen>
            );
          })}
        </Screens>
      </div>
    );
  }
  return (
    <div class="reviews">
      {voices !== null && <CustomerVoices report={voices} path={path} />}
      <p class="basis">
        Each store below, Hi-Pointe first, then nearest first: what its reviewers praise and complain about, then its Google rating and number of
        reviews. The rating and count today are Google's own totals. The charts count the reviews that were read with their dates, so a chart can end
        above or below today's total. Each chart is drawn to its own scale.
      </p>
      <div class="review-grid">
        {reviews.map((store) => (
          <StoreReviews key={store.storeId} store={store} voice={voices === null ? undefined : voiceOf(voices.stores, store.storeId)} path={path} />
        ))}
      </div>
    </div>
  );
}
