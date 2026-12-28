import { useState } from 'preact/hooks';
import type { HeadToHead, PricePair, StoreSummary } from '../../../src/shared/api';
import { useHeadToHead } from '../competitors-store';
import { longDate } from '../dates';
import { piecesNote } from '../edible-value';
import { count, money, percentOf, rate } from '../format';
import { starsText } from '../google-rating';
import { CompareTable } from './CompareTable';
import { EdiblesBeside } from './EdiblesBeside';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';
import { PriceSplit } from './PriceSplit';
import { useStores } from '../stores-store';

const EDIBLES_NOTE = 'Edibles are compared at the same THC, cannabinoids and extract, whatever the number of pieces.';

function storeRows(home: StoreSummary, store: StoreSummary, match: HeadToHead): Array<[string, string, string]> {
  const yes = (has: boolean): string => (has ? 'Yes' : 'No');
  const rows: Array<[string, string, string]> = [
    ['Products listed', count(home.productsListed), count(store.productsListed)],
    ['Distinct flower strains', count(match.strains.hiPointe), count(match.strains.competitor)],
    ['Share of the menu on promotion today', percentOf(home.productsOnPromotion, home.productsListed), percentOf(store.productsOnPromotion, store.productsListed)],
    ['Google rating', starsText(home), starsText(store)],
    ['Pickup', yes(home.hasPickup), yes(store.hasPickup)],
    ['Delivery', yes(home.hasDelivery), yes(store.hasDelivery)],
    ['Tax on adult-use sales', rate(home.adultUseTaxRate), rate(store.adultUseTaxRate)],
    ['Tax on medical sales', rate(home.medicalTaxRate), rate(store.medicalTaxRate)],
  ];
  return rows.filter(([, ours, theirs]) => ours !== theirs);
}

export type SidePart = 'products' | 'lower' | 'strains';

type Basis = 'list' | 'outTheDoorAdultUse' | 'outTheDoorMedical';

const BASES: Array<[Basis, string]> = [
  ['list', 'List price'],
  ['outTheDoorAdultUse', 'Out the door, adult-use'],
  ['outTheDoorMedical', 'Out the door, medical'],
];

function StrainList({ title, strains }: { title: string; strains: string[] }) {
  return (
    <details class="company-more strain-group">
      <summary>
        <span class="company-more-mark" aria-hidden="true" />
        {title}: {count(strains.length)}
      </summary>
      {strains.length === 0 ? <p class="empty">None.</p> : (
        <ul class="strain-columns">
          {strains.map((strain) => (
            <li key={strain}>{strain}</li>
          ))}
        </ul>
      )}
    </details>
  );
}

function Match({ home, store, match, part, path }: { home: StoreSummary; store: StoreSummary; match: HeadToHead; part: SidePart; path: string }) {
  const [basis, setBasis] = useState<Basis>('list');
  const basisLabel = BASES.find(([value]) => value === basis)![1];
  const taxNote =
    basis === 'list'
      ? 'List prices are before tax.'
      : basis === 'outTheDoorAdultUse'
        ? `Adult-use tax: Hi-Pointe ${rate(home.adultUseTaxRate)} in ${home.taxArea}, ${store.name} ${rate(store.adultUseTaxRate)} in ${store.taxArea}.`
        : `Medical tax: Hi-Pointe ${rate(home.medicalTaxRate)} in ${home.taxArea}, ${store.name} ${rate(store.medicalTaxRate)} in ${store.taxArea}.`;

  const basisSwitch = (
    <div class="segmented basis-switch" role="group" aria-label="Price shown">
      {BASES.map(([value, label]) => (
        <button key={value} type="button" class="segment" aria-pressed={basis === value} onClick={() => setBasis(value)}>
          {label}
        </button>
      ))}
    </div>
  );

  if (part === 'lower') {
    return (
      <div class="match">
        <section class="plate match-plate">
          <h2>
            The {match.lowerPriced.length} products {store.name} lists for less
          </h2>
          <p class="basis">Largest list-price gap first within each category. Choose the price to compare. {taxNote}</p>
          {basisSwitch}
          {match.lowerPriced.length === 0 ? (
            <p class="empty">None.</p>
          ) : (
            <Exportable
              title={`Products ${store.name} lists for less than Hi-Pointe Cannabis, ${basisLabel.toLowerCase()}, menus as of ${longDate(match.capturedOn)}`}
              note={`Largest list-price gap first within each category. ${taxNote}`}
            >
              <table class="data-table">
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Hi-Pointe, {basisLabel.toLowerCase()}</th>
                    <th scope="col">
                      {store.name}, {basisLabel.toLowerCase()}
                    </th>
                    <th scope="col">{store.name} is lower by</th>
                  </tr>
                </thead>
                <tbody>
                  {match.lowerPriced.map((product) => {
                    const pair: PricePair = product[basis];
                    return (
                      <tr key={product.id}>
                        <th scope="row">
                          <span class="deal-category">{product.category}</span>
                          <span class="deal-product">{product.brand}</span>
                          <span class="deal-form">{product.formWeight}{piecesNote(product)}</span>
                        </th>
                        <td data-label={`Hi-Pointe, ${basisLabel.toLowerCase()}`}>{money(pair.hiPointe)}</td>
                        <td data-label={`${store.name}, ${basisLabel.toLowerCase()}`}>{money(pair.competitor)}</td>
                        <td data-label={`${store.name} is lower by`} data-key="">{money(pair.hiPointe - pair.competitor)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Exportable>
          )}
        </section>
      </div>
    );
  }
  if (part === 'strains') {
    return (
      <div class="match">
        <section class="plate match-plate">
          <h2>Flower strains</h2>
          <p class="basis">
            Hi-Pointe lists {count(match.strains.hiPointe)} distinct flower strains and {store.name} lists {count(match.strains.competitor)}. Strain names
            are read from product names, with grade and line words removed, so a count can be off by a few.
          </p>
          <StrainList title="Carried by both stores" strains={match.strains.shared} />
          <StrainList title="Only at Hi-Pointe" strains={match.strains.onlyHiPointe} />
          <StrainList title={`Only at ${store.name}`} strains={match.strains.onlyCompetitor} />
        </section>
      </div>
    );
  }
  return (
    <div class="match">
        <section class="plate match-plate">
          <header class="section-plate-head">
            <div>
              <h2>List prices on identical products</h2>
            </div>
            <PinButton
              item={{
                itemKey: `head-to-head:${store.id}`,
                title: `Head to head: Hi-Pointe and ${store.name}`,
                detail: `${match.sharedProducts} identical products: Hi-Pointe lists ${match.hiPointeLower} for less, ${match.samePrice} the same, ${store.name} lists ${match.competitorLower} for less`,
                path,
              }}
            />
          </header>
          <p class="basis">
            The {match.sharedProducts} products both stores carry with the same brand, category, form and weight. Single items. List price against list
            price. Prices within $1 count as the same. {EDIBLES_NOTE}
          </p>
          <PriceSplit hiPointeLower={match.hiPointeLower} samePrice={match.samePrice} competitorLower={match.competitorLower} competitor={store.name} capturedOn={match.capturedOn} />
          <Exportable
            title={`Hi-Pointe Cannabis and ${store.name}: list prices on identical products by category, menus as of ${longDate(match.capturedOn)}`}
            note="Same brand, category, form and weight. Single items. List price against list price. Prices within $1 count as the same. Edibles are compared at the same THC, whatever the number of pieces."
          >
            <table class="data-table match-categories">
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Identical products</th>
                  <th scope="col">Hi-Pointe lists for less</th>
                  <th scope="col">Same list price</th>
                  <th scope="col">{store.name} lists for less</th>
                </tr>
              </thead>
              <tbody>
                {match.categories.map((category) => (
                  <tr key={category.category}>
                    <th scope="row">{category.category}</th>
                    <td data-label="Identical products">{category.sharedProducts}</td>
                    <td data-label="Hi-Pointe lists for less">{category.hiPointeLower}</td>
                    <td data-label="Same list price">{category.samePrice}</td>
                    <td data-label={`${store.name} lists for less`}>{category.competitorLower}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Exportable>
        </section>
        <section class="plate match-plate">
          <h2>Edibles with the same THC</h2>
          <p class="basis">The lowest list price each store has at each amount of THC, any brand, whatever the number of pieces. Prices within $1 count as the same. {taxNote}</p>
          {basisSwitch}
          <EdiblesBeside competitor={store.name} basis={basis === 'list' ? 'price' : basis} basisLabel={basisLabel} capturedOn={match.capturedOn} />
        </section>
      <details class="company-more plate match-plate">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          Where the two stores differ
        </summary>
        <Exportable title={`Hi-Pointe Cannabis and ${store.name}: the two stores, menus as of ${longDate(match.capturedOn)}`}>
            <CompareTable
              competitor={store.name}
              rows={storeRows(home, store, match)}
            />
          </Exportable>
      </details>
    </div>
  );
}

export function SideBySide({ store, part, path }: { store: StoreSummary; part: SidePart; path: string }) {
  const stores = useStores();
  const report = useHeadToHead();
  if (stores === null || report === null) return <p class="empty">Comparing the two stores.</p>;
  const home = stores.find((each) => each.isHiPointe);
  const match = report.find((each) => each.storeId === store.id);
  if (home === undefined || match === undefined) return <p class="empty">This shows after the first menu of {store.name} is read.</p>;
  return <Match home={home} store={store} match={match} part={part} path={path} />;
}
