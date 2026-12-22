import type { CustomerReviews, ReviewExample, ReviewPoint, ReviewTone, StoreVoice } from '../../../src/shared/api';
import { barWidth, largestShare, mentionsText, negativeShare, negativeText } from '../customer-reviews';
import { longDate } from '../dates';
import { count } from '../format';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';
import { Screen, Screens } from './Screens';

function Points({ title, tone, points, examples }: { title: string; tone: ReviewTone; points: ReviewPoint[]; examples: ReviewExample[] }) {
  return (
    <div class="voice-side" data-tone={tone}>
      <h3>{title}</h3>
      <ul class="voice-points">
        {points.map((point) => (
          <li key={point.subject}>
            <p class="voice-subject">
              {point.subject}
              {point.mentions !== null && <span class="voice-mentions">{mentionsText(point, tone)}</span>}
            </p>
            <p class="voice-detail">{point.detail}</p>
          </li>
        ))}
      </ul>
      {examples.length > 0 && (
        <details class="company-more">
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            Examples from the reviews
          </summary>
          <ul class="voice-examples">
            {examples.map((example) => (
              <li key={example.summary}>
                {example.excerpt !== '' && <q>{example.excerpt}</q>}
                <span>{example.summary}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export function StoreVoicePanel({ voice }: { voice: StoreVoice }) {
  return (
    <div class="voice">
      <p class="voice-lead">{voice.lead}</p>
      <dl class="fact-tiles review-tiles">
        <div>
          <dt>Reviews with written text</dt>
          <dd>{count(voice.reviewsRead)}</dd>
        </div>
        <div>
          <dt>Positive, 4 or 5 stars</dt>
          <dd>{count(voice.positive)}</dd>
        </div>
        <div>
          <dt>Negative, 1 to 3 stars</dt>
          <dd>{negativeText(voice)}</dd>
        </div>
        <div>
          <dt>Reviews that name a staff member</dt>
          <dd>{count(voice.namingStaff)}</dd>
        </div>
      </dl>
      <div class="voice-sides">
        <Points title="Praised for" tone="praise" points={voice.praise} examples={voice.praiseExamples} />
        <Points title="Complained about" tone="complaint" points={voice.complaints} examples={voice.complaintExamples} />
      </div>
    </div>
  );
}

export function CustomerVoices({ report, path }: { report: CustomerReviews; path: string }) {
  if (report.stores.length === 0 || report.throughOn === null) return null;
  const largest = largestShare(report.stores);
  const through = longDate(report.throughOn);
  const title = `What customers say in reviews, by store, through ${through}`;
  return (
    <Screens label="Every store together">
      <Screen id="store-by-store" title="What customers say, store by store" detail="Negative share, praise and complaints">
        <section class="plate plate-marked review-plate voices" aria-labelledby="voices-title">
          <header class="section-plate-head">
            <div>
              <h2 id="voices-title">What customers say, store by store</h2>
              <p class="basis">
                {count(report.reviewsRead)} reviews with written text across the {report.stores.length} stores, through {through}. Positive is 4 or 5 stars. Negative is
                1 to 3 stars. The stores have very different numbers of reviews, so read the smaller ones as a direction, not a precise figure.
              </p>
            </div>
            <PinButton item={{ itemKey: 'reviews:voices', title, detail: `${count(report.reviewsRead)} reviews with written text`, path }} />
          </header>
          <Exportable title={title} note="Positive is 4 or 5 stars. Negative is 1 to 3 stars.">
            <table class="data-table voices-table">
              <thead>
                <tr>
                  <th scope="col">Store</th>
                  <th scope="col">Reviews with written text</th>
                  <th scope="col">Negative reviews, and their share of the reviews with text</th>
                  <th scope="col">Praised most for</th>
                  <th scope="col">Complained about most</th>
                </tr>
              </thead>
              <tbody>
                {report.stores.map((store) => (
                  <tr key={store.storeId} class={store.isHiPointe ? 'is-home' : undefined}>
                    <th scope="row">{store.name}</th>
                    <td data-label="Reviews with written text">{count(store.reviewsRead)}</td>
                    <td data-label="Negative reviews">
                      <span class="voices-bar" aria-hidden="true">
                        <span style={{ width: `${barWidth(negativeShare(store), largest)}%` }} />
                      </span>
                      <span class="voices-share">{negativeText(store)}</span>
                    </td>
                    <td data-label="Praised most for">{store.praisedMost}</td>
                    <td data-label="Complained about most">{store.complainedMost}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Exportable>
        </section>
      </Screen>
      <Screen id="at-every-store" title="At every store" figure={String(report.atEveryStore.length)} detail="Findings true of all of them">
        <section class="plate review-plate" aria-labelledby="voices-every-title">
          <h2 id="voices-every-title">At every store</h2>
          <ul class="voice-findings">
            {report.atEveryStore.map((finding) => (
              <li key={finding.title}>
                <h3>{finding.title}</h3>
                <p>{finding.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      </Screen>
      <Screen id="where-they-differ" title="Where the stores differ" figure={String(report.storeToStore.length)} detail="Findings that set stores apart">
        <section class="plate review-plate" aria-labelledby="voices-differ-title">
          <h2 id="voices-differ-title">Where the stores differ</h2>
          <dl class="voice-differs">
            {report.storeToStore.map((finding) => (
              <div key={finding.title}>
                <dt>{finding.title}</dt>
                <dd>{finding.detail}</dd>
              </div>
            ))}
          </dl>
        </section>
      </Screen>
    </Screens>
  );
}
