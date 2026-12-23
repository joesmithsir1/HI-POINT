import { useState } from 'preact/hooks';
import type { MarketDispensary, StLouisMarket } from '../../../src/shared/api';
import { useStLouisMarket } from '../competitors-store';
import { longDate } from '../dates';
import { count, money } from '../format';
import {
  MEASURES,
  barShare,
  discountRange,
  hiPointeStanding,
  measureText,
  measureValue,
  ownershipGroups,
  placeOf,
  ranked,
  standingOf,
  storeNames,
  type MarketMeasure,
} from '../market/st-louis';
import { Exportable } from '../parts/Exportable';
import { PinButton } from '../parts/PinButton';
import { Link } from '../router';
import { storePath } from '../sections';
import { useStores } from '../stores-store';
import { ratingRange, type RatingRange } from '../google-rating';
import { Screen, Screens, WhenClosed } from '../parts/Screens';

const weightsOf = (market: StLouisMarket): string[] => [...new Set(market.flowerPrices.map((price) => price.weight))];
const STANDING = { lowest: 'Lowest', between: '', highest: 'Highest' };

function pageOf(dispensary: MarketDispensary): string | null {
  return dispensary.isHiPointe || dispensary.nearest ? storePath(dispensary.name) : null;
}

function Ranking({ market, path }: { market: StLouisMarket; path: string }) {
  const [measure, setMeasure] = useState<MarketMeasure>('promotion');
  const [nearestOnly, setNearestOnly] = useState(false);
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
          <h2 id="market-rank-title">The {all.length} dispensaries, ranked</h2>
          {home !== undefined && (
            <p class="market-rank-home">
              <span class="district-home" aria-hidden="true" />
              Hi-Pointe Cannabis: {standingOf(all, home, measure)}.
            </p>
          )}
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
        <button type="button" class="view-link" aria-pressed={!nearestOnly} onClick={() => setNearestOnly(false)}>
          All {all.length}
        </button>
        <button type="button" class="view-link" aria-pressed={nearestOnly} onClick={() => setNearestOnly(true)}>
          Hi-Pointe and its nearest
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
                {dispensary.nearest && <span class="rank-tag">One of the nearest</span>}
                {dispensary.capturedOn !== market.capturedOn && <span class="rank-tag">As of {longDate(dispensary.capturedOn)}</span>}
              </span>
              <span class="rank-track" aria-hidden="true">
                <span class="rank-fill" style={{ width: `${barShare(measureValue(dispensary, measure), most)}%` }} />
              </span>
              <span class="rank-value">{measureText(dispensary, measure)}</span>
              {measure === 'promotion' && dispensary.discountHighPercent !== null && <span class="rank-note">Discounts where there is a sale price: {discountRange(dispensary).toLowerCase()}</span>}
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

function Owners({ market, path }: { market: StLouisMarket; path: string }) {
  const names = storeNames(market.dispensaries);
  const groups = ownershipGroups(market.dispensaries);
  const total = market.dispensaries.length;
  const chains = names.filter((name) => name.dispensaries > 1);
  const inChains = chains.reduce((sum, name) => sum + name.dispensaries, 0);
  const most = names[0]?.dispensaries ?? 0;
  const mostInGroup = Math.max(...groups.map((group) => group.dispensaries));
  const lead = `${chains.length} store names hold ${inChains} of the ${total} dispensaries. The other ${total - inChains} are single stores.`;
  return (
    <section class="plate market-owners" aria-labelledby="market-owners-title">
      <header class="section-plate-head">
        <div>
          <h2 id="market-owners-title">Store names and who owns them</h2>
          <p class="market-rank-home">{lead}</p>
        </div>
        <PinButton item={{ itemKey: 'st-louis-market:owners', title: 'St. Louis market: store names and ownership', detail: lead, path }} />
      </header>
      <div class="market-owner-columns">
        <div>
          <h3>Dispensaries under each store name</h3>
          <Exportable title={`St. Louis market: dispensaries under each store name, ${longDate(market.capturedOn)}`}>
            <table class="bar-table market-bars">
              <thead class="visually-hidden">
                <tr>
                  <th scope="col">Store name</th>
                  <th scope="col">Ownership group</th>
                  <th scope="col">Dispensaries</th>
                </tr>
              </thead>
              <tbody>
                {names.map((name) => (
                  <tr key={name.storeName}>
                    <th scope="row">{name.storeName}</th>
                    <td class="visually-hidden">{name.ownershipGroup ?? 'Not in the ownership records'}</td>
                    <td>
                      <span class="bar" aria-hidden="true">
                        <span style={{ width: `${barShare(name.dispensaries, most)}%` }} />
                      </span>
                      <span class="bar-value">{name.dispensaries}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Exportable>
        </div>
        <div>
          <h3>Dispensaries by ownership group</h3>
          <Exportable title={`St. Louis market: dispensaries by ownership group, ${longDate(market.capturedOn)}`}>
            <table class="bar-table market-bars">
              <thead class="visually-hidden">
                <tr>
                  <th scope="col">Ownership group</th>
                  <th scope="col">Dispensaries</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => (
                  <tr key={group.group}>
                    <th scope="row">{group.group}</th>
                    <td>
                      <span class="bar" aria-hidden="true">
                        <span style={{ width: `${barShare(group.dispensaries, mostInGroup)}%` }} />
                      </span>
                      <span class="bar-value">{group.dispensaries}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Exportable>
          <p class="basis">The owner of each store name, and the basis for it, is under St. Louis cannabis companies in Reference.</p>
        </div>
      </div>
    </section>
  );
}

function Shelves({ market, path }: { market: StLouisMarket; path: string }) {
  const most = Math.max(...market.categories.map((category) => category.percent));
  const brands = `${market.commonBrandCount} brands are carried by at least ${market.commonBrandDispensaries} of the ${market.dispensaries.length} dispensaries`;
  const named = market.commonBrands.length < market.commonBrandCount ? `${market.commonBrands.length} of them` : 'They are';
  return (
    <section class="plate market-shelves" aria-labelledby="market-shelves-title">
      <header class="section-plate-head">
        <h2 id="market-shelves-title">What is on the shelves</h2>
        <PinButton
          item={{
            itemKey: 'st-louis-market:shelves',
            title: 'St. Louis market: categories and shared brands',
            detail: `${count(market.brands)} brands across ${count(market.listings)} products listed. ${brands}. ${named}: ${market.commonBrands.join(', ')}.`,
            path,
          }}
        />
      </header>
      <div class="market-owner-columns">
        <div>
          <h3>Share of the {count(market.listings)} products listed, by category</h3>
          <Exportable title={`St. Louis market: share of products listed by category, ${longDate(market.capturedOn)}`}>
            <table class="bar-table market-bars">
              <thead class="visually-hidden">
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Share of products listed</th>
                </tr>
              </thead>
              <tbody>
                {market.categories.map((category) => (
                  <tr key={category.category}>
                    <th scope="row">{category.category}</th>
                    <td>
                      <span class="bar" aria-hidden="true">
                        <span style={{ width: `${barShare(category.percent, most)}%` }} />
                      </span>
                      <span class="bar-value">{category.percent}%</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Exportable>
        </div>
        <div>
          <h3>
            {count(market.brands)} brands. {brands}. {named}:
          </h3>
          <ul class="market-brands">
            {market.commonBrands.map((brand) => (
              <li key={brand}>{brand}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function FlowerPrices({ market, path }: { market: StLouisMarket; path: string }) {
  return (
    <section class="plate market-flower" aria-labelledby="market-flower-title">
      <header class="section-plate-head">
        <div>
          <h2 id="market-flower-title">Flower: the lowest and highest regular prices listed</h2>
          <p class="basis">Regular prices, with promotional prices left out.</p>
        </div>
        <PinButton
          item={{
            itemKey: 'st-louis-market:flower-prices',
            title: 'St. Louis market: lowest and highest regular flower prices',
            detail: market.flowerPrices
              .filter((price) => price.standing !== 'between')
              .map((price) => `${price.weight} ${STANDING[price.standing].toLowerCase()}: ${money(price.price)}, ${price.product}, ${price.soldAt}`)
              .join('. '),
            path,
          }}
        />
      </header>
      <div class="market-owner-columns">
        {weightsOf(market).map((weight) => (
          <div key={weight}>
            <h3>Flower, {weight}</h3>
            <Exportable title={`St. Louis market: regular flower prices, ${weight}, ${longDate(market.capturedOn)}`}>
              <table class="data-table market-price-table">
                <thead>
                  <tr>
                    <th scope="col">Regular price</th>
                    <th scope="col">Product</th>
                    <th scope="col">Sold at</th>
                  </tr>
                </thead>
                <tbody>
                  {market.flowerPrices
                    .filter((price) => price.weight === weight)
                    .map((price) => (
                      <tr key={`${price.price}:${price.product}:${price.soldAt}`}>
                        <th scope="row">
                          {money(price.price)}
                          {price.standing !== 'between' && <span class="rank-tag">{STANDING[price.standing]}</span>}
                        </th>
                        <td data-label="Product">{price.product}</td>
                        <td data-label="Sold at">{price.soldAt}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </Exportable>
          </div>
        ))}
      </div>
    </section>
  );
}

function Reviews({ market, ratings, path }: { market: StLouisMarket; ratings: RatingRange | null; path: string }) {
  const lead = ratings === null ? 'No star ratings are loaded.' : `Hi-Pointe and its ${ratings.stores - 1} closest competitors are rated ${ratings.text} on Google, as of ${longDate(ratings.asOf)}.`;
  const most = Math.max(...market.reviewCounts.map((review) => review.reviews));
  return (
    <section class="plate market-reviews" aria-labelledby="market-reviews-title">
      <header class="section-plate-head">
        <div>
          <h2 id="market-reviews-title">Google reviews</h2>
          <p class="market-rank-home">{lead}</p>
        </div>
        <PinButton item={{ itemKey: 'st-louis-market:reviews', title: 'St. Louis market: Google reviews', detail: lead, path }} />
      </header>
      <h3>The most Google reviews</h3>
      <p class="basis">Google figures are read less often than menus.</p>
      <Exportable title={`St. Louis market: the most Google reviews, ${longDate(market.capturedOn)}`}>
        <table class="bar-table market-bars">
          <thead class="visually-hidden">
            <tr>
              <th scope="col">Dispensary</th>
              <th scope="col">Google reviews</th>
            </tr>
          </thead>
          <tbody>
            {market.reviewCounts.map((review) => (
              <tr key={review.name}>
                <th scope="row">{review.name}</th>
                <td>
                  <span class="bar" aria-hidden="true">
                    <span style={{ width: `${barShare(review.reviews, most)}%` }} />
                  </span>
                  <span class="bar-value">
                    {review.rounded ? 'About ' : ''}
                    {count(review.reviews)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Exportable>
    </section>
  );
}

export function StLouisMarketPage({ path }: { path: string }) {
  const market = useStLouisMarket();
  const stores = useStores();
  if (market === null) return <p class="empty">Loading the St. Louis market figures.</p>;
  const names = storeNames(market.dispensaries);
  const older = market.dispensaries.filter((dispensary) => dispensary.capturedOn !== market.capturedOn).length;
  const ratings = ratingRange(stores ?? []);
  const siteDate = stores?.find((store) => store.isHiPointe)?.menuCapturedOn ?? null;

  return (
    <div class="st-louis-market">
      <WhenClosed>
        <p class="basis">
          {market.dispensaries.length} St. Louis-area dispensaries under {names.length} store names. Menus as of {longDate(market.capturedOn)}.
          {older > 0 && ` The totals cover the ${count(market.dispensariesRead)} dispensaries with a menu that day. The other ${older} show their last figures, with the date.`}
          {siteDate !== null && siteDate !== market.capturedOn && ` Home, Hi-Pointe and the competitor pages use the menus of ${longDate(siteDate)}, so a figure for the same store can differ between the two.`}
        </p>
        <dl class="fact-tiles">
          <div>
            <dt>Dispensaries</dt>
            <dd>{market.dispensaries.length}</dd>
          </div>
          <div>
            <dt>Store names</dt>
            <dd>{names.length}</dd>
          </div>
          <div>
            <dt>Products listed</dt>
            <dd>{count(market.listings)}</dd>
          </div>
          <div>
            <dt>Brands</dt>
            <dd>{count(market.brands)}</dd>
          </div>
          <div>
            <dt>Menus as of</dt>
            <dd>{longDate(market.capturedOn)}</dd>
          </div>
        </dl>
      </WhenClosed>
      <Screens label="St. Louis market">
        <Screen id="ranking" title="The dispensaries, ranked" figure={String(market.dispensaries.length)} detail="By sale prices, strains or menu size">
          <Ranking market={market} path={path} />
        </Screen>
        <Screen id="owners" title="Store names and who owns them" figure={String(names.length)} detail="Store names">
          <Owners market={market} path={path} />
        </Screen>
        <Screen id="shelves" title="What is on the shelves" figure={count(market.brands)} detail="Brands">
          <Shelves market={market} path={path} />
        </Screen>
        <Screen id="flower-prices" title="Flower prices" detail="The lowest and highest regular prices listed">
          <FlowerPrices market={market} path={path} />
        </Screen>
        <Screen id="google-reviews" title="Google reviews" figure={ratings?.text.replace(' stars', '') ?? ''} detail="Star ratings of Hi-Pointe and the closest competitors">
          <Reviews market={market} ratings={ratings} path={path} />
        </Screen>
      </Screens>
    </div>
  );
}
