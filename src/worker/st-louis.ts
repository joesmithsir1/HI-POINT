import type { AreaBrand, AreaDispensary, Company, CompanyDirectory, CultivationLicense, MarketCategory, MarketDispensary, MarketFlowerPrice, MarketReviewCount, StLouisMarket } from '../shared/api';
import { json } from './http';

interface SnapshotRow {
  capturedOn: string;
  listings: number;
  brands: number;
  commonBrandCount: number;
  commonBrandDispensaries: number;
  ratingLow: number;
  ratingHigh: number;
}

type DispensaryRow = Omit<MarketDispensary, 'isHiPointe' | 'nearest'> & { isHiPointe: number | null };

const listOf = (text: string): string[] =>
  text
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part !== '');

export async function readStLouisMarket(db: D1Database): Promise<Response> {
  const [snapshot, dispensaries, categories, brands, prices, reviews] = await db.batch([
    db.prepare(
      `SELECT captured_on AS capturedOn, listings, brands, common_brands AS commonBrandCount, common_brand_dispensaries AS commonBrandDispensaries,
         rating_low AS ratingLow, rating_high AS ratingHigh
       FROM stl_market ORDER BY captured_on DESC LIMIT 1`,
    ),
    db.prepare(
      `SELECT stl_dispensaries.name AS name, store_name AS storeName, ownership_group AS ownershipGroup, stores.is_hi_pointe AS isHiPointe,
         promotion_percent AS promotionPercent, discount_low_percent AS discountLowPercent, discount_high_percent AS discountHighPercent,
         flower_strains AS flowerStrains, listings
       FROM stl_dispensaries LEFT JOIN stores ON stores.id = stl_dispensaries.store_id ORDER BY position`,
    ),
    db.prepare('SELECT category, percent, listings FROM stl_categories ORDER BY category_order'),
    db.prepare('SELECT brand FROM stl_common_brands ORDER BY position'),
    db.prepare('SELECT weight, cents, product, sold_at AS soldAt, standing FROM stl_flower_prices ORDER BY position'),
    db.prepare('SELECT name, reviews, rounded FROM stl_review_counts ORDER BY position'),
  ]);
  const row = (snapshot?.results ?? [])[0] as SnapshotRow | undefined;
  if (row === undefined) return json(null);
  const market: StLouisMarket = {
    ...row,
    commonBrands: ((brands?.results ?? []) as Array<{ brand: string }>).map((brand) => brand.brand),
    dispensaries: ((dispensaries?.results ?? []) as unknown as DispensaryRow[]).map(({ isHiPointe, ...rest }) => ({
      ...rest,
      isHiPointe: isHiPointe === 1,
      nearest: isHiPointe === 0,
    })),
    categories: (categories?.results ?? []) as unknown as MarketCategory[],
    flowerPrices: ((prices?.results ?? []) as Array<Omit<MarketFlowerPrice, 'price'> & { cents: number }>).map(({ cents, ...rest }) => ({ ...rest, price: cents / 100 })),
    reviewCounts: ((reviews?.results ?? []) as Array<Omit<MarketReviewCount, 'rounded'> & { rounded: number }>).map((review) => ({ ...review, rounded: review.rounded === 1 })),
  };
  return json(market);
}

export async function readCompanyDirectory(db: D1Database): Promise<Response> {
  const [source, companies, dispensaries, licenses, brands] = await db.batch([
    db.prepare('SELECT state_map_updated_on AS updatedOn FROM company_directory ORDER BY state_map_updated_on DESC LIMIT 1'),
    db.prepare(
      `SELECT id, company, trades_as AS tradesAs, ownership_group AS ownershipGroup, home_base AS homeBase, brands, cultivation,
         cultivation_location AS cultivationLocation, basis
       FROM companies ORDER BY id`,
    ),
    db.prepare(
      `SELECT id, license, name_on_state_record AS nameOnStateRecord, trades_as AS tradesAs, ownership_group AS ownershipGroup, operator,
         grows_own_flower AS growsOwnFlower, address, city, county, phone
       FROM area_dispensaries ORDER BY trades_as COLLATE NOCASE, city COLLATE NOCASE, id`,
    ),
    db.prepare('SELECT id, original_licensee AS originalLicensee, address, operator_today AS operatorToday, brand_grown AS brandGrown FROM cultivation_licenses ORDER BY id'),
    db.prepare('SELECT id, brand, maker, ownership_group AS ownershipGroup, maker_grows_in_missouri AS makerGrowsInMissouri FROM area_brands ORDER BY brand COLLATE NOCASE, id'),
  ]);
  const directory: CompanyDirectory = {
    stateMapUpdatedOn: ((source?.results ?? [])[0] as { updatedOn: string } | undefined)?.updatedOn ?? null,
    companies: ((companies?.results ?? []) as Array<Omit<Company, 'tradesAs' | 'brands'> & { tradesAs: string; brands: string }>).map((company) => ({
      ...company,
      tradesAs: listOf(company.tradesAs),
      brands: listOf(company.brands),
    })),
    dispensaries: (dispensaries?.results ?? []) as unknown as AreaDispensary[],
    licenses: (licenses?.results ?? []) as unknown as CultivationLicense[],
    brands: (brands?.results ?? []) as unknown as AreaBrand[],
  };
  return json(directory);
}
