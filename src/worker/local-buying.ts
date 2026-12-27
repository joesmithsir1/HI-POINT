import type { BuyingFactor, LocalBuying } from '../shared/api';

const FACTORS = { price: 'Price', thc: 'THC potency', strain: 'Strain' } as const;

interface Row {
  district: number;
  factor: string;
  share: number;
  state: number;
  home: number;
}

export const buyingRows = (db: D1Database): D1PreparedStatement =>
  db.prepare(
    `SELECT local.district AS district, local.factor AS factor, local.share AS share, purchase_factors.share AS state, districts.holds_hi_pointe AS home
     FROM district_purchase_factors AS local JOIN districts ON districts.district = local.district JOIN purchase_factors ON purchase_factors.factor = local.factor
     WHERE local.factor IN ('Price', 'THC potency', 'Strain')`,
  );

export function localBuying(found: unknown[]): LocalBuying | null {
  const rows = found as Row[];
  const factor = (name: string): BuyingFactor | null => {
    const all = rows.filter((row) => row.factor === name);
    const own = all.find((row) => row.home === 1);
    return own === undefined ? null : { share: own.share, state: own.state, place: 1 + all.filter((row) => row.share < own.share).length };
  };
  const [price, thc, strain] = [factor(FACTORS.price), factor(FACTORS.thc), factor(FACTORS.strain)];
  if (price === null || thc === null || strain === null) return null;
  return { district: rows.find((row) => row.home === 1)!.district, districts: new Set(rows.map((row) => row.district)).size, price, thc, strain };
}

export const priceComplaintRow = (db: D1Database): D1PreparedStatement =>
  db.prepare("SELECT detail FROM review_points WHERE store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) AND tone = 'complaint' AND subject LIKE 'Price%' ORDER BY position LIMIT 1");

export const priceComplaint = (found: unknown[]): string => (found as Array<{ detail: string }>)[0]?.detail ?? '';
