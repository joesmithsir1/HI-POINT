import type { CarriedDeal, DealsReport } from '../../src/shared/api';

export function menuShare(onPromotion: number, listed: number): number {
  return listed === 0 ? 0 : Math.round((onPromotion / listed) * 100);
}

export function priceList(prices: number[], money: (amount: number) => string, none: string): string {
  if (prices.length === 0) return none;
  if (prices.length <= 3) return prices.map(money).join(', ');
  return `${money(prices[0]!)} to ${money(prices.at(-1)!)}, ${prices.length} prices`;
}

const ANSWER_FIRST = 3;

export interface SaleShare {
  store: string;
  isHiPointe: boolean;
  onSale: number;
  share: number;
}

export function saleShares(report: DealsReport): SaleShare[] {
  const row = (store: string, isHiPointe: boolean, menu: { productsOnPromotion: number; productsOnOtherSale: number | null; productsListed: number }): SaleShare => {
    const onSale = menu.productsOnPromotion + (menu.productsOnOtherSale ?? 0);
    return { store, isHiPointe, onSale, share: menuShare(onSale, menu.productsListed) };
  };
  return [...(report.hiPointe === null ? [] : [row('Hi-Pointe Cannabis', true, report.hiPointe)]), ...report.stores.map((store) => row(store.store, false, store))].sort((a, b) => b.share - a.share || a.store.localeCompare(b.store));
}

export interface PromotionAnswer {
  text: string;
  proof: string;
  first: CarriedDeal[];
}

export function promotionAnswer(report: DealsReport): PromotionAnswer {
  const total = (value: (store: DealsReport['stores'][number]) => number): number => report.stores.reduce((sum, store) => sum + value(store), 0);
  const [none, lower] = [total((store) => store.noSaleAtHiPointe), total((store) => store.lowerThanHiPointeSale)];
  const seen = new Set<string>();
  const first = report.carried
    .filter((deal) => deal.hiPointePromoPrices.length === 0)
    .filter((deal) => !seen.has(`${deal.brand}|${deal.category}`) && seen.add(`${deal.brand}|${deal.category}`))
    .slice(0, ANSWER_FIRST);
  const both = lower === 0 ? '' : ` On ${lower} others, both stores have a sale price and the competitor’s is lower.`;
  if (report.carriedTotal === 0) return { text: 'No competitor promotion is on a product Hi-Pointe sells.', proof: '', first };
  if (none === 0) return { text: 'Hi-Pointe has a sale price on every product it shares with a competitor promotion.', proof: lower === 0 ? '' : `On ${lower} of them the competitor’s sale price is lower.`, first };
  return { text: `${none} competitor ${none === 1 ? 'promotion is' : 'promotions are'} on products Hi-Pointe sells with no sale price.`, proof: `That is out of ${report.carriedTotal} on products Hi-Pointe sells.${both}`, first };
}
