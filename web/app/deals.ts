import type { DealsReport, StoreDeals } from '../../src/shared/api';

export interface Leader {
  measure: string;
  store: string;
  figure: string;
}

export function menuShare(onPromotion: number, listed: number): number {
  return listed === 0 ? 0 : Math.round((onPromotion / listed) * 100);
}

function first(stores: StoreDeals[], value: (store: StoreDeals) => number): StoreDeals | null {
  let best: StoreDeals | null = null;
  for (const store of stores) if (best === null || value(store) > value(best)) best = store;
  return best !== null && value(best) > 0 ? best : null;
}

export function leaders(report: DealsReport): Leader[] {
  const most = first(report.stores, (store) => store.productsOnPromotion);
  const share = first(report.stores, (store) => (store.productsListed === 0 ? 0 : store.productsOnPromotion / store.productsListed));
  const carried = first(report.stores, (store) => store.alsoAtHiPointe);
  const found: Leader[] = [];
  if (most !== null) found.push({ measure: 'Most products on promotion', store: most.store, figure: `${most.productsOnPromotion} products` });
  if (share !== null)
    found.push({ measure: 'Largest share of its menu on promotion', store: share.store, figure: `${menuShare(share.productsOnPromotion, share.productsListed)}% of its menu` });
  if (carried !== null)
    found.push({ measure: 'Most promoted items Hi-Pointe also carries', store: carried.store, figure: `${carried.alsoAtHiPointe} single items` });
  return found;
}

export function leads(report: DealsReport, store: StoreDeals, value: (store: StoreDeals) => number): boolean {
  return value(store) > 0 && report.stores.every((other) => value(other) <= value(store));
}

export function priceList(prices: number[], money: (amount: number) => string, none: string): string {
  if (prices.length === 0) return none;
  if (prices.length <= 3) return prices.map(money).join(', ');
  return `${money(prices[0]!)} to ${money(prices.at(-1)!)}, ${prices.length} prices`;
}
