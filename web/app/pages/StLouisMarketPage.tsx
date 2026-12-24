import { useState } from 'preact/hooks';
import type { MarketDispensary, StLouisMarket } from '../../../src/shared/api';
import { useMenuFit, useStLouisMarket } from '../competitors-store';
import { longDate } from '../dates';
import { count, money } from '../format';
import {
  MEASURES,
  barShare,
  brandAnswer,
  discountRange,
  flowerAnswer,
  flowerRanges,
  hiPointeStanding,
  measureText,
  measureValue,
  missingLines,
  placeOf,
  ranked,
  standingOf,
  type MarketMeasure,
} from '../market/st-louis';
import { rivalsOf } from '../menu-fit';
import { AnswerTitle } from '../parts/AnswerTitle';
import { Exportable } from '../parts/Exportable';
import { PinButton } from '../parts/PinButton';
import { Link } from '../router';
import { storePath } from '../sections';
import { useStores } from '../stores-store';

function pageOf(dispensary: MarketDispensary): string | null {
  return dispensary.isHiPointe || dispensary.nearest ? storePath(dispensary.name) : null;
}

function Ranking({ market, path }: { market: StLouisMarket; path: string }) {
  const [measure, setMeasure] = useState<MarketMeasure>('promotion');
  const [nearestOnly, setNearestOnly] = useState(true);
  const all = market.dispensaries;
  const shown = ranked(all, measure, nearestOnly);
  const most = Math.max(...all.map((dispensary) => measureValue(dispensary, measure)));
  const column = MEASURES.find((candidate) => candidate.id === measure)!.column;
  const home = all.find((dispensary) => dispensary.isHiPointe);
  const asOf = longDate(market.capturedOn);

  return (
    <section class="plate market-rank" aria-labelledby="market-rank-title">
      <header class="section-plate-head">
        <div>
          <h2 id="market-rank-title">{home === undefined ? `The ${all.length} dispensaries, ranked` : `Hi-Pointe: ${standingOf(all, home, measure)}.`}</h2>
        </div>
        <PinButton
          item={{
            itemKey: 'st-louis-market:ranking',
            title: `St. Louis market: Hi-Pointe among ${all.length} dispensaries`,
            detail: `${hiPointeStanding(all)}. Menus as of ${asOf}.`,
            path,
          }}
        />
      </header>
      <div class="segmented market-rank-measures" role="group" aria-label="Figure to rank by">
        {MEASURES.map((candidate) => (
          <button key={candidate.id} type="button" class="segment" aria-pressed={measure === candidate.id} onClick={() => setMeasure(candidate.id)}>
            {candidate.label}
          </button>
        ))}
      </div>
      <div class="views market-rank-scope" role="group" aria-label="Dispensaries to show">
        <button type="button" class="view-link" aria-pressed={nearestOnly} onClick={() => setNearestOnly(true)}>
          Hi-Pointe and its nearest
        </button>
        <button type="button" class="view-link" aria-pressed={!nearestOnly} onClick={() => setNearestOnly(false)}>
          All {all.length}
        </button>
      </div>
      <ol class="rank-list" aria-label={`${column}, highest first`}>
        {shown.map((dispensary) => {
          const page = pageOf(dispensary);
          return (
            <li key={dispensary.name} class={`rank-row${dispensary.isHiPointe ? ' is-home' : ''}`}>
              <span class="rank-place">{placeOf(all, dispensary, measure)}</span>
              <span class="rank-name">
                {dispensary.isHiPointe && <span class="district-home" aria-hidden="true" />}
                {page === null ? dispensary.name : <Link href={page}>{dispensary.name}</Link>}
                {dispensary.nearest && !nearestOnly && <span class="rank-tag">One of the nearest</span>}
                {dispensary.capturedOn !== market.capturedOn && <span class="rank-tag">As of {longDate(dispensary.capturedOn)}</span>}
              </span>
              <span class="rank-track" aria-hidden="true">
                <span class="rank-fill" style={{ width: `${barShare(measureValue(dispensary, measure), most)}%` }} />
              </span>
              <span class="rank-value">{measureText(dispensary, measure)}</span>
            </li>
          );
        })}
      </ol>
      <Exportable
        title={`St. Louis market: ${all.length} dispensaries, menus as of ${asOf}`}
        note="Distinct flower strains count each strain once, however many weights it is sold in. Products listed counts every weight."
        rows={async () => ({
          headers: ['Dispensary', 'Store name', 'Ownership group', 'Share of the menu with a sale price', 'Discounts where there is a sale price', 'Distinct flower strains', 'Products listed'],
          rows: ranked(all, measure, false).map((dispensary) => [
            dispensary.name,
            dispensary.storeName,
            dispensary.ownershipGroup ?? 'Not in the ownership records',
            `${dispensary.promotionPercent}%`,
            discountRange(dispensary),
            String(dispensary.flowerStrains),
            String(dispensary.listings),
          ]),
        })}
      >
        <details class="company-more">
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            Show every figure as a table
          </summary>
          <table class="data-table market-rank-table">
            <thead>
              <tr>
                <th scope="col">Dispensary</th>
                <th scope="col">Share of the menu with a sale price</th>
                <th scope="col">Discounts where there is a sale price</th>
                <th scope="col">Distinct flower strains</th>
                <th scope="col">Products listed</th>
              </tr>
            </thead>
            <tbody>
              {ranked(all, measure, false).map((dispensary) => (
                <tr key={dispensary.name} class={dispensary.isHiPointe ? 'is-home' : undefined}>
                  <th scope="row">{dispensary.name}</th>
                  <td data-label="Share of the menu with a sale price">{dispensary.promotionPercent}%</td>
                  <td data-label="Discounts where there is a sale price">{discountRange(dispensary)}</td>
                  <td data-label="Distinct flower strains">{dispensary.flowerStrains}</td>
                  <td data-label="Products listed">{count(dispensary.listings)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </Exportable>
      <p class="basis">
        Distinct flower strains count each strain once, however many weights it is sold in. Products listed counts every weight, so a large menu can hold few
        strains.
      </p>
    </section>
  );
}

function Brands({ market, path }: { market: StLouisMarket; path: string }) {
  const fit = useMenuFit();
  const answer = brandAnswer(market);
  const lines = missingLines(market, fit);
  const missing = new Set(market.commonBrandsNotHere);
  const nearby = fit === null ? 0 : rivalsOf(fit).length;
  return (
    <section class="plate answer-plate" aria-labelledby="market-brands-title">
      <header class="section-plate-head">
        <AnswerTitle id="market-brands-title" text={answer} />
        <PinButton
          item={{
            itemKey: 'st-louis-market:brands',
            title: answer,
            detail: lines.map((row) => `${row.brand} ${row.category}: at ${row.stores} of ${nearby} nearby stores, from ${money(row.lowest)}`).join('. '),
            path,
          }}
        />
      </header>
      {lines.length > 0 && (
        <ul class="fit-lines">
          {lines.map((row) => (
            <li key={`${row.brand}:${row.category}`}>
              <span class="fit-what">{row.brand}</span>
              <span class="fit-here">{row.category}</span>
              <span class="fit-there">
                At {row.stores} of {nearby} nearby stores, from {money(row.lowest)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <h3 class="voices-where">
        Brands at {market.commonBrandDispensaries} or more of the {market.dispensariesRead} dispensaries
      </h3>
      <ul class="market-brands">
        {market.commonBrands.map((brand) => (
          <li key={brand} class={missing.has(brand) ? 'is-missing' : undefined}>
            {brand}
            {missing.has(brand) && <span>Not at Hi-Pointe</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function FlowerPrices({ market, path }: { market: StLouisMarket; path: string }) {
  const ranges = flowerRanges(market);
  const { text, widest } = flowerAnswer(ranges);
  const proof = widest === null ? '' : `The widest gap is at ${widest.weight}: ${money(widest.here!.from)} here, ${money(widest.low.price)} at ${widest.low.soldAt}.`;
  return (
    <section class="plate answer-plate" aria-labelledby="market-flower-title">
      <header class="section-plate-head">
        <AnswerTitle id="market-flower-title" text={text} />
        <PinButton item={{ itemKey: 'st-louis-market:flower-prices', title: text, detail: proof, path }} />
      </header>
      {proof !== '' && <p class="voices-proof">{proof}</p>}
      <Exportable title={`St. Louis market: lowest and highest regular flower prices, ${longDate(market.capturedOn)}`}>
        <table class="range-rows">
          <thead>
            <tr>
              <th scope="col">Flower</th>
              <th scope="col">Lowest in the area</th>
              <th scope="col">
                <span class="range-key">Hi-Pointe’s prices</span>
              </th>
              <th scope="col">Highest in the area</th>
            </tr>
          </thead>
          <tbody>
            {ranges.map((row) => (
              <tr key={row.weight}>
                <th scope="row">{row.weight}</th>
                <td class="range-low" data-name="Lowest in the area">
                  <strong>{money(row.low.price)}</strong>
                  <span>
                    {row.low.product}, {row.low.soldAt}
                  </span>
                </td>
                <td class="range-here" data-name="Hi-Pointe’s prices">
                  <span class="range-track" aria-hidden="true">
                    {row.here !== null && <span style={{ left: `${row.here.left}%`, width: `${row.here.width}%` }} />}
                  </span>
                  <span>{row.here === null ? 'None listed' : `${money(row.here.from)} to ${money(row.here.to)}`}</span>
                </td>
                <td class="range-high" data-name="Highest in the area">
                  <strong>{money(row.high.price)}</strong>
                  <span>
                    {row.high.product}, {row.high.soldAt}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Exportable>
      <p class="basis">Regular prices before tax, with promotional prices left out. Hi-Pointe’s ounce discount is not taken off here.</p>
    </section>
  );
}

export function StLouisMarketPage({ path }: { path: string }) {
  const market = useStLouisMarket();
  const stores = useStores();
  if (market === null) return <p class="empty">Loading the St. Louis market figures.</p>;
  const older = market.dispensaries.filter((dispensary) => dispensary.capturedOn !== market.capturedOn).length;
  const siteDate = stores?.find((store) => store.isHiPointe)?.menuCapturedOn ?? null;

  return (
    <div class="st-louis-market">
      <Brands market={market} path={path} />
      <FlowerPrices market={market} path={path} />
      <Ranking market={market} path={path} />
      <p class="basis">
        {market.dispensaries.length} St. Louis-area dispensaries. Menus as of {longDate(market.capturedOn)}.
        {older > 0 && ` The totals cover the ${count(market.dispensariesRead)} dispensaries with a menu that day. The other ${older} show their last figures, with the date.`}
        {siteDate !== null && siteDate !== market.capturedOn && ` Home, Hi-Pointe and the competitor pages use the menus of ${longDate(siteDate)}, so a figure for the same store can differ between the two.`}
      </p>
    </div>
  );
}
