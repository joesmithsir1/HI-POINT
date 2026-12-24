import { useState } from 'preact/hooks';
import type { CustomerReviews, ReviewExample, ReviewFinding, ReviewPoint, ReviewTone, StoreVoice } from '../../../src/shared/api';
import { useMenuFit } from '../competitors-store';
import { barWidth, largestShare, mentionsText, negativeShare, negativeText, shareText } from '../customer-reviews';
import { longDate } from '../dates';
import { count } from '../format';
import { answerTo, reviewAnswer, weakSpot } from '../review-answer';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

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
      <div class="voice-sides">
        <Points title="Complained about" tone="complaint" points={voice.complaints} examples={voice.complaintExamples} />
        <Points title="Praised for" tone="praise" points={voice.praise} examples={voice.praiseExamples} />
      </div>
      <p class="basis">
        {negativeText(voice)} of the reviews with written text are negative. {count(voice.namingStaff)} name a staff member.
      </p>
    </div>
  );
}

function Findings({ title, findings }: { title: string; findings: ReviewFinding[] }) {
  return (
    <details class="company-more voice-more">
      <summary>
        <span class="company-more-mark" aria-hidden="true" />
        {title}
      </summary>
      <dl class="voice-differs">
        {findings.map((finding) => (
          <div key={finding.title}>
            <dt>{finding.title}</dt>
            <dd>{finding.detail}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export function CustomerVoices({ report, path }: { report: CustomerReviews; path: string }) {
  const fit = useMenuFit();
  const [open, setOpen] = useState<number | null>(null);
  if (report.stores.length === 0 || report.throughOn === null) return null;
  const largest = largestShare(report.stores);
  const through = longDate(report.throughOn);
  const answer = reviewAnswer(report, fit);
  const rivals = report.stores.filter((store) => !store.isHiPointe);
  return (
    <section class="plate plate-marked review-plate voices" aria-labelledby="voices-title">
      <header class="section-plate-head">
        <h2 id="voices-title">{answer?.text ?? 'What customers say'}</h2>
        <PinButton item={{ itemKey: 'reviews:voices', title: answer?.text ?? 'What customers say', detail: answer?.proof ?? '', path }} />
      </header>
      {answer !== null && <p class="voices-proof">{answer.proof}</p>}
      <h3 class="voices-where">Where each competitor is open to losing people</h3>
      <Exportable
        title={`What customers complain about, by store, through ${through}`}
        note="Positive is 4 or 5 stars. Negative is 1 to 3 stars."
        rows={() =>
          Promise.resolve({
            headers: ['Store', 'Complained about first', 'Negative reviews, and their share of the reviews with text', 'What Hi-Pointe can do'],
            rows: report.stores.map((store) => [store.name, weakSpot(store), negativeText(store), store.isHiPointe ? '' : answerTo(weakSpot(store))]),
          })
        }
      >
        <ul class="voices-rows">
          {rivals.map((store) => (
            <li key={store.storeId}>
              <button type="button" class="voices-row" aria-expanded={open === store.storeId} onClick={() => setOpen(open === store.storeId ? null : store.storeId)}>
                <span class="voices-store">{store.name}</span>
                <strong class="voices-weak">{weakSpot(store)}</strong>
                <span class="voices-bar" aria-hidden="true">
                  <span style={{ width: `${barWidth(negativeShare(store), largest)}%` }} />
                </span>
                <span class="voices-share">{shareText(negativeShare(store))} negative</span>
              </button>
              {open === store.storeId && (
                <div class="voices-open">
                  <p>{store.complaints[0]?.detail}</p>
                  {answerTo(weakSpot(store)) !== '' && (
                    <p>
                      <b>{answerTo(weakSpot(store))}</b>
                    </p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </Exportable>
      <Findings title="True at every store" findings={report.atEveryStore} />
      <Findings title="Where the stores differ" findings={report.storeToStore} />
      <p class="basis">
        {count(report.reviewsRead)} reviews with written text, through {through}. Positive is 4 or 5 stars. Negative is 1 to 3 stars. Some stores have few reviews, so read those as a direction.
      </p>
    </section>
  );
}
