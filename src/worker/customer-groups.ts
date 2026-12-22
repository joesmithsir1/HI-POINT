import type { AdultsByAge, CustomerGroups, GenerationSpending, GroupOffer, GroupSource, MenuForm } from '../shared/api';
import { json } from './http';

export async function readCustomerGroups(db: D1Database): Promise<Response> {
  const [sources, generations, adults, reasons, offers, menu, captured] = await db.batch([
    db.prepare('SELECT id, name, covers, url FROM group_sources ORDER BY position'),
    db.prepare(
      `SELECT name, born, age_from AS ageFrom, age_to AS ageTo, spending_share AS spendingShare, flower, vape, pre_rolls AS preRolls, concentrates, edibles,
         same_brand_again AS sameBrandAgain, visit_dollars AS visitDollars, visit_items AS visitItems
       FROM generation_spending ORDER BY position`,
    ),
    db.prepare('SELECT age_group AS ageGroup, thousands FROM adults_by_age ORDER BY position'),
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
  ]);
  const groups: CustomerGroups = {
    sources: sources!.results as unknown as GroupSource[],
    generations: generations!.results as unknown as GenerationSpending[],
    adults: adults!.results as unknown as AdultsByAge[],
    reasons: reasons!.results as unknown as CustomerGroups['reasons'],
    offers: offers!.results as unknown as GroupOffer[],
    menu: menu!.results as unknown as MenuForm[],
    menuAsOf: (captured!.results[0] as { menuAsOf: string | null } | undefined)?.menuAsOf ?? null,
  };
  return json(groups);
}
