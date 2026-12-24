import { useState } from 'preact/hooks';
import type { ReviewHistory, StoreVoice } from '../../../src/shared/api';
import { useCustomerReviews, useMenuFit, useReviews } from '../competitors-store';
import { voiceOf } from '../customer-reviews';
import { monthYear } from '../dates';
import { CHART_TALL, CHART_WIDE, reviewChartSvg } from '../export/review-chart-svg';
import { count } from '../format';
import { CustomerVoices, StoreVoicePanel } from '../parts/CustomerVoices';
import { Exportable } from '../parts/Exportable';
import { PinButton } from '../parts/PinButton';
import { ReviewChart } from '../parts/ReviewChart';
import { Screen, Screens } from '../parts/Screens';
import { asOf, ratingText, starsText } from '../google-rating';
import { usePhone } from '../phone';
import { reviewAnswer } from '../review-answer';
import { slugOf } from '../trail';

export function StoreReviews({ store, voice, path }: { store: ReviewHistory; voice: StoreVoice | undefined; path: string }) {
  const first = store.months[0];
  const last = store.months.at(-1);
  const current = starsText(store);
  return (
    <section class="plate review-plate">
      <header class="section-plate-head">
        <h2>{store.name}</h2>
        <PinButton
          item={{
            itemKey: `reviews:${store.storeId}`,
            title: `Google reviews: ${store.name}`,
            detail: ratingText(store),
            path,
          }}
        />
      </header>
      {voice === undefined ? store.months.length === 0 && <p class="basis">The reviews of this store have not been read. Its Google rating is below.</p> : <StoreVoicePanel voice={voice} />}
            <p class="review-now">
        {current} from {count(store.googleReviewCount ?? 0)} Google reviews{asOf(store)}.
      </p>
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
  const fit = useMenuFit();
  const [chosen, setChosen] = useState(0);
  const phone = usePhone();
  if (reviews === null) return <p class="empty">Loading the reviews.</p>;
  if (reviews.length === 0) return <p class="empty">No review data has been loaded yet.</p>;
  if (phone) {
    return (
      <div class="reviews">
        <Screens label="Customer reviews">
          {voices !== null && (
            <Screen id="every-store" title="What to fix, and where to win" detail={reviewAnswer(voices, fit)?.text ?? ''}>
              <CustomerVoices report={voices} path={path} />
            </Screen>
          )}
          {reviews.map((store) => {
            const voice = voices === null ? undefined : voiceOf(voices.stores, store.storeId);
            return (
              <Screen key={store.storeId} id={slugOf(store.name)} title={store.name} figure={store.googleRating === null ? '' : store.googleRating.toFixed(1)} detail={voice === undefined ? `${count(store.googleReviewCount ?? 0)} Google reviews` : voice.lead}>
                <StoreReviews store={store} voice={voice} path={path} />
              </Screen>
            );
          })}
        </Screens>
      </div>
    );
  }
  const shown = reviews.find((store) => store.storeId === chosen) ?? reviews[0]!;
  return (
    <div class="reviews">
      {voices !== null && <CustomerVoices report={voices} path={path} />}
      <div class="segmented review-stores" role="group" aria-label="Store">
        {reviews.map((store) => (
          <button key={store.storeId} type="button" class="segment" aria-pressed={store.storeId === shown.storeId} onClick={() => setChosen(store.storeId)}>
            {store.name}
          </button>
        ))}
      </div>
      <StoreReviews key={shown.storeId} store={shown} voice={voices === null ? undefined : voiceOf(voices.stores, shown.storeId)} path={path} />
    </div>
  );
}
