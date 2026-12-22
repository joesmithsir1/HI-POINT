export const FEED = { address: 'https://menus.example', key: 'test-key' };

export type FeedProduct = Record<string, unknown>;

export interface FeedMenu {
  store_id: string;
  menu_date: string;
  product_count: number;
  products: FeedProduct[];
}

interface Row {
  id: number;
  category: string;
  form: string;
  weight: string;
  tier: string;
  grade: string;
  brand: string;
  name: string;
  strainType: string;
  thc: number | null;
  thcUnit: string;
  single: number;
  packCount: number | null;
  list: number;
  promo: number | null;
}

const LABELS: Record<string, (row: Row) => string> = {
  Flower: (row) => `${row.grade}, ${row.weight}`,
  Vape: (row) => `${row.form.replace(' (including pods)', '')}, ${plainTier(row.tier)}, ${row.weight}`,
  'Pre-Rolls': (row) => `${row.form}, ${row.weight}, ${infused(row) ? 'infused' : 'not infused'}`,
  Concentrates: (row) => `${row.tier}, Not stated, ${row.weight}`,
  Edibles: (row) => `${row.form === '' ? 'Edible' : row.form}, ${row.weight}`,
};

const plainTier = (tier: string): string => (tier === 'Liquid diamond' ? 'Cured resin' : tier);
const infused = (row: Row): boolean => /infus|rosin|hash|diamond/i.test(row.name);

export async function menuFrom(db: D1Database, key: string, date: string): Promise<FeedMenu> {
  const { results } = await db
    .prepare(
      `SELECT products.id AS id, category, form, weight_or_size AS weight, extract_tier AS tier, flower_grade AS grade, brand, product_name AS name, strain_type AS strainType, thc, thc_unit AS thcUnit,
         is_single AS single, pack_count AS packCount, list_cents AS list, promo_cents AS promo
       FROM products JOIN stores ON stores.id = products.store_id WHERE feed_key = ?1 ORDER BY products.id`,
    )
    .bind(key)
    .all<Row>();
  const products = results.map((row) => ({
    listing_id: `listing-${row.id}`,
    category: row.category,
    form: row.form,
    form_weight: LABELS[row.category]?.(row) ?? '',
    weight_or_size: row.weight,
    extract_tier: plainTier(row.tier),
    flower_grade: row.grade,
    infused: row.category === 'Pre-Rolls' ? infused(row) : null,
    oil_type: row.tier === '' ? null : row.tier,
    brand: row.brand,
    product_name: row.name,
    strain: row.category === 'Flower' ? `Strain ${row.id}` : null,
    strain_type: row.strainType,
    thc: row.thc,
    thc_unit: row.thcUnit,
    single: row.single === 1,
    pack_count: row.packCount,
    list_price: row.list / 100,
    sale_price: row.promo === null ? null : row.promo / 100,
    on_promotion_flag: row.promo !== null,
  }));
  return { store_id: key, menu_date: date, product_count: products.length, products };
}

export function serving(answers: Record<string, unknown>) {
  const asked: Array<{ url: string; authorization: string }> = [];
  return {
    asked,
    fetch: async (url: string, init: RequestInit): Promise<Response> => {
      asked.push({ url, authorization: new Headers(init.headers).get('Authorization') ?? '' });
      const found = Object.entries(answers).find(([part]) => url.endsWith(part));
      if (found === undefined) return new Response('', { status: 404 });
      return typeof found[1] === 'function' ? (found[1] as () => Response)() : new Response(typeof found[1] === 'string' ? found[1] : JSON.stringify(found[1]));
    },
  };
}
