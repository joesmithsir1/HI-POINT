import type { BestTargetsData, PriceLine, RivalHours, ScheduledOffer, TargetFinding } from '../shared/api';
import { json } from './http';
import { buyingRows, localBuying, priceComplaint, priceComplaintRow } from './local-buying';

const NEARBY_DEGREES_NORTH = 0.2;
const NEARBY_DEGREES_EAST = 0.26;

interface Spending {
  patient: number | null;
  adultUse: number | null;
}

interface Month {
  month: string;
  share: number;
}

interface Tax {
  adultUseTax: number;
  patientTax: number;
}

function patientFigures([spent]: Spending[], months: Month[], [tax]: Tax[]): BestTargetsData['patients'] {
  const [now] = months;
  const before = now === undefined ? undefined : months.find(({ month }) => month === `${Number(now.month.slice(0, 4)) - 1}${now.month.slice(4)}`);
  if (spent?.patient == null || spent.adultUse === null || now === undefined || before === undefined || tax === undefined || tax.patientTax === 0) return null;
  return { patient: spent.patient, adultUse: spent.adultUse, month: now.month, share: now.share, monthBefore: before.month, shareBefore: before.share, ...tax };
}

export async function readBestTargets(db: D1Database): Promise<Response> {
  const [findings, lines, products, hours, offers, buying, complaint, onlyHere, spending, months, tax] = await db.batch([
    db.prepare('SELECT topic, sex, age_from AS ageFrom, age_to AS ageTo, finding, source_id AS sourceId FROM target_findings ORDER BY position, id'),
    db.prepare(
      `SELECT lines.category AS category, lines.brand AS brand, lines.form_weight AS formWeight, lines.hi_pointe_list_cents AS listPrice, lines.competitor_list_cents AS lowestPrice,
         GROUP_CONCAT(stores.name, '; ') AS lowestAt,
         (SELECT COUNT(*) FROM products WHERE products.store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) AND products.category_order = lines.category_order AND products.category = lines.category AND LOWER(products.brand) = LOWER(lines.brand)
            AND products.list_cents = lines.hi_pointe_list_cents AND INSTR(lines.form_weight, RTRIM(CASE WHEN INSTR(products.form, ' (') > 0 THEN SUBSTR(products.form, 1, INSTR(products.form, ' (') - 1) ELSE products.form END, 's')) = 1) AS products
       FROM lower_priced_products AS lines JOIN stores ON stores.id = lines.store_id
       WHERE lines.competitor_list_cents = (SELECT MIN(other.competitor_list_cents) FROM lower_priced_products AS other WHERE other.category = lines.category AND other.brand = lines.brand AND other.form_weight = lines.form_weight AND other.hi_pointe_list_cents = lines.hi_pointe_list_cents)
       GROUP BY lines.category_order, lines.category, lines.brand, lines.form_weight, lines.hi_pointe_list_cents
       ORDER BY lines.category_order, (lines.hi_pointe_list_cents - lines.competitor_list_cents) * 1.0 / lines.hi_pointe_list_cents DESC, lines.brand, lines.form_weight`,
    ),
    db.prepare('SELECT category, COUNT(*) AS products FROM products WHERE store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) GROUP BY category'),
    db
      .prepare(
        `SELECT area_dispensaries.latitude AS latitude, area_dispensaries.longitude AS longitude, dispensary_details.hours AS hours
         FROM area_dispensaries JOIN dispensary_details ON dispensary_details.dispensary_id = area_dispensaries.id
         LEFT JOIN dispensaries ON dispensaries.license = area_dispensaries.license LEFT JOIN stores ON stores.id = dispensaries.store_id
         WHERE COALESCE(stores.is_hi_pointe, 0) = 0 AND area_dispensaries.off_state_map_on IS NULL AND dispensary_details.hours <> '' AND area_dispensaries.latitude IS NOT NULL
           AND ABS(area_dispensaries.latitude - (SELECT latitude FROM stores WHERE is_hi_pointe = 1)) < ?1 AND ABS(area_dispensaries.longitude - (SELECT longitude FROM stores WHERE is_hi_pointe = 1)) < ?2`,
      )
      .bind(NEARBY_DEGREES_NORTH, NEARBY_DEGREES_EAST),
    db.prepare("SELECT name, gives, days, starts_at AS startsAt, ends_at AS endsAt FROM house_promotions WHERE removed_at IS NULL AND kind = 'schedule' AND starts_at <> '' AND ends_at <> '' ORDER BY position"),
    buyingRows(db),
    priceComplaintRow(db),
    db.prepare(
      `SELECT COUNT(*) AS strains FROM (SELECT 1 FROM flower_strains GROUP BY LOWER(strain) HAVING MAX(store_id <> (SELECT id FROM stores WHERE is_hi_pointe = 1)) = 0)`,
    ),
    db.prepare('SELECT SUM(patients) AS patient, SUM(adult_use) AS adultUse FROM consumer_spending WHERE patients IS NOT NULL AND adult_use IS NOT NULL'),
    db.prepare('SELECT month, medical_millions / total_millions AS share FROM market_months ORDER BY month DESC'),
    db.prepare('SELECT adult_use_tax_rate AS adultUseTax, medical_tax_rate AS patientTax FROM stores WHERE is_hi_pointe = 1'),
  ]);
  const data: BestTargetsData = {
    findings: findings!.results as unknown as TargetFinding[],
    lines: (lines!.results as unknown as PriceLine[]).map((line) => ({ ...line, listPrice: line.listPrice / 100, lowestPrice: line.lowestPrice / 100 })),
    ownProducts: Object.fromEntries((products!.results as Array<{ category: string; products: number }>).map((row) => [row.category, row.products])),
    rivalHours: (hours!.results as Array<Omit<RivalHours, 'hours'> & { hours: string }>).map((row) => ({ ...row, hours: JSON.parse(row.hours) as string[] })),
    offers: offers!.results as unknown as ScheduledOffer[],
    buying: localBuying(buying!.results),
    priceComplaint: priceComplaint(complaint!.results),
    onlyHere: (onlyHere!.results as Array<{ strains: number }>)[0]?.strains ?? 0,
    patients: patientFigures(spending!.results as Spending[], months!.results as Month[], tax!.results as Tax[]),
  };
  return json(data);
}
