import type { AdultsByAge, CustomerGroups, GenerationSpending, GroupAnswer, GroupOffer, GroupSource, MenuForm, RivalCategory, StoreStanding } from '../shared/api';
import { json } from './http';

export const MAIN_CATEGORIES = 5;

export async function readCustomerGroups(db: D1Database): Promise<Response> {
  const [sources, generations, adults, reasons, offers, menu, captured, answers, figures, rivals, firstVisit, standing, flowers, tickets] = await db.batch([
    db.prepare('SELECT id, name, covers, url FROM group_sources ORDER BY position'),
    db.prepare(
      `SELECT name, born, age_from AS ageFrom, age_to AS ageTo, spending_share AS spendingShare, flower, vape, pre_rolls AS preRolls, concentrates, edibles, women_share AS womenShare,
         same_brand_again AS sameBrandAgain, visit_dollars AS visitDollars, visit_items AS visitItems
       FROM generation_spending ORDER BY position`,
    ),
    db.prepare('SELECT age_group AS ageGroup, thousands, women, men FROM adults_by_age ORDER BY position'),
    db.prepare('SELECT reason, share FROM older_adult_reasons ORDER BY position'),
    db.prepare(
      `SELECT group_offers.matches AS matches, group_offers.value AS value, house_promotions.name AS name, house_promotions.gives AS gives, house_promotions.who AS who
       FROM group_offers JOIN house_promotions ON house_promotions.id = group_offers.promotion_id
       WHERE house_promotions.removed_at IS NULL ORDER BY house_promotions.position`,
    ),
    db.prepare(
      `SELECT category, form, COUNT(*) AS products FROM products
       WHERE store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) GROUP BY category_order, category, form ORDER BY category_order, products DESC, form`,
    ),
    db.prepare('SELECT MAX(captured_on) AS menuAsOf FROM products WHERE store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1)'),
    db.prepare('SELECT who, topic, answer, share, compared, source_id AS sourceId FROM group_answers ORDER BY who, topic, position'),
    db.prepare('SELECT key, value FROM group_figures ORDER BY key'),
    db
      .prepare(
        `SELECT stores.name AS store, stores.miles_from_hi_pointe AS milesFromHiPointe, stores.menu_captured_on AS menuAsOf, products.category AS category, COUNT(*) AS products,
           SUM(products.on_promotion) AS onPromotion,
           COALESCE(MAX(CASE WHEN products.on_promotion = 1 AND (products.is_single = 1 OR products.category = 'Edibles') AND products.list_cents > products.promo_cents THEN CAST(ROUND((products.list_cents - products.promo_cents) * 100.0 / products.list_cents) AS INTEGER) END), 0) AS deepest
         FROM products JOIN stores ON stores.id = products.store_id
         WHERE stores.is_hi_pointe = 0 AND products.category_order < ?1
         GROUP BY stores.id, products.category ORDER BY stores.miles_from_hi_pointe, stores.id, products.category_order`,
      )
      .bind(MAIN_CATEGORIES),
    db.prepare(
      `SELECT 'first visit' AS matches, '' AS value, house_promotions.name AS name, house_promotions.gives AS gives, house_promotions.who AS who
       FROM first_visit_offers JOIN house_promotions ON house_promotions.id = first_visit_offers.promotion_id
       WHERE house_promotions.removed_at IS NULL ORDER BY house_promotions.position`,
    ),
    db.prepare(
      `SELECT stores.id AS storeId, stores.name AS store, stores.is_hi_pointe AS isHiPointe,
         (SELECT dispensary_details.hours FROM dispensaries JOIN area_dispensaries ON area_dispensaries.license = dispensaries.license
            JOIN dispensary_details ON dispensary_details.dispensary_id = area_dispensaries.id WHERE dispensaries.store_id = stores.id) AS hours,
         (SELECT COUNT(*) FROM flower_strains WHERE flower_strains.store_id = stores.id) AS strains,
         TOTAL(head_to_head_categories.shared_products) AS shared, TOTAL(head_to_head_categories.hi_pointe_lower) AS hiPointeLower,
         TOTAL(head_to_head_categories.same_price) AS samePrice, TOTAL(head_to_head_categories.competitor_lower) AS competitorLower
       FROM stores LEFT JOIN head_to_head_categories ON head_to_head_categories.store_id = stores.id
       WHERE stores.menu_captured_on IS NOT NULL GROUP BY stores.id ORDER BY stores.is_hi_pointe DESC, stores.miles_from_hi_pointe, stores.id`,
    ),
    db.prepare(
      `SELECT store_id AS storeId, COUNT(*) AS flowers, SUM(highest >= 25) AS flowersAt25, SUM(highest >= 30) AS flowersAt30
       FROM (SELECT store_id, MAX(thc) AS highest FROM products
             WHERE category = 'Flower' AND form = 'Whole flower' AND thc IS NOT NULL AND thc_unit = '%'
             GROUP BY store_id, LOWER(brand), LOWER(product_name))
       GROUP BY store_id`,
    ),
    db.prepare(
      `SELECT 'ticket' AS matches, '' AS value, house_promotions.name AS name, house_promotions.gives AS gives, house_promotions.who AS who
       FROM ticket_offers JOIN house_promotions ON house_promotions.id = ticket_offers.promotion_id
       WHERE house_promotions.removed_at IS NULL ORDER BY house_promotions.position`,
    ),
  ]);
  const flowerOf = new Map((flowers!.results as Array<{ storeId: number; flowers: number; flowersAt25: number; flowersAt30: number }>).map((row) => [row.storeId, row]));
  const groups: CustomerGroups = {
    sources: sources!.results as unknown as GroupSource[],
    generations: generations!.results as unknown as GenerationSpending[],
    adults: adults!.results as unknown as AdultsByAge[],
    reasons: reasons!.results as unknown as CustomerGroups['reasons'],
    offers: offers!.results as unknown as GroupOffer[],
    menu: menu!.results as unknown as MenuForm[],
    menuAsOf: (captured!.results[0] as { menuAsOf: string | null } | undefined)?.menuAsOf ?? null,
    answers: answers!.results as unknown as GroupAnswer[],
    figures: Object.fromEntries((figures!.results as Array<{ key: string; value: number }>).map((row) => [row.key, row.value])),
    firstVisitOffers: firstVisit!.results as unknown as GroupOffer[],
    ticketOffers: tickets!.results as unknown as GroupOffer[],
    rivals: rivals!.results as unknown as RivalCategory[],
    standing: (standing!.results as unknown as Array<Omit<StoreStanding, 'isHiPointe' | 'hours' | 'flowers' | 'flowersAt25' | 'flowersAt30'> & { storeId: number; isHiPointe: number; hours: string | null }>).map(({ storeId, isHiPointe, hours, ...row }) => ({
      ...row,
      isHiPointe: isHiPointe === 1,
      hours: hours === null || hours === '' ? null : (JSON.parse(hours) as string[]),
      flowers: flowerOf.get(storeId)?.flowers ?? 0,
      flowersAt25: flowerOf.get(storeId)?.flowersAt25 ?? 0,
      flowersAt30: flowerOf.get(storeId)?.flowersAt30 ?? 0,
    })),
  };
  return json(groups);
}
