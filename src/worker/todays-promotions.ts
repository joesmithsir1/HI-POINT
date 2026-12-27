import type { PromotedProduct, TodaysPromotions } from '../shared/api';
import { json } from './http';
import { dollars } from './stores';

export async function readTodaysPromotions(db: D1Database): Promise<Response> {
  const [stores, products] = await db.batch([
    db.prepare('SELECT id, name, is_hi_pointe AS isHiPointe, menu_captured_on AS menuAsOf FROM stores ORDER BY is_hi_pointe DESC, miles_from_hi_pointe, id'),
    db.prepare(
      `SELECT store_id AS storeId, category, brand, product_name AS name, form_weight AS size, list_cents AS list, promo_cents AS promo, percent_off AS percent
       FROM promotions WHERE on_promotion = 1 AND list_cents > promo_cents ORDER BY store_id, percent_off DESC, category_order, brand COLLATE NOCASE, product_name COLLATE NOCASE, list_cents`,
    ),
  ]);
  const answer: TodaysPromotions = {
    stores: (stores!.results as Array<{ id: number; name: string; isHiPointe: number; menuAsOf: string | null }>).map((store) => ({ ...store, isHiPointe: store.isHiPointe === 1 })),
    products: (products!.results as unknown as PromotedProduct[]).map((product) => ({ ...product, list: dollars(product.list), promo: dollars(product.promo) })),
  };
  return json(answer);
}
