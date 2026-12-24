import { LIMITS, SERVICE_ANSWERS, type AreaBrand, type AreaDispensary, type Company, type CompanyDetail, type CompanyDirectory, type CultivationLicense, type DispensaryDetailsInput, type MarketCategory, type MarketDispensary, type MarketFlowerPrice, type MarketReviewCount, type ServiceAnswer, type StLouisMarket } from '../shared/api';
import { centralDay } from '../shared/dates';
import { WEEK, spanOf } from '../shared/store-hours';
import { json, readJsonObject } from './http';
import { badRequest, notFound, text } from './input';
import { answersChanged } from './saved-answers';
import type { Session } from './sessions';

interface SnapshotRow {
  capturedOn: string;
  listings: number;
  brands: number;
  commonBrandCount: number;
  commonBrandDispensaries: number;
  dispensariesRead: number;
}

type DispensaryRow = Omit<MarketDispensary, 'isHiPointe' | 'nearest'> & { isHiPointe: number | null };

const listOf = (text: string): string[] =>
  text
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part !== '');

export async function readStLouisMarket(db: D1Database): Promise<Response> {
  const [snapshot, dispensaries, categories, brands, prices, ours, reviews] = await db.batch([
    db.prepare(
      `SELECT captured_on AS capturedOn, listings, brands, common_brands AS commonBrandCount, common_brand_dispensaries AS commonBrandDispensaries,
         dispensaries_read AS dispensariesRead
       FROM stl_market ORDER BY captured_on DESC LIMIT 1`,
    ),
    db.prepare(
      `SELECT stl_dispensaries.name AS name, store_name AS storeName, ownership_group AS ownershipGroup, stores.is_hi_pointe AS isHiPointe,
         promotion_percent AS promotionPercent, discount_low_percent AS discountLowPercent, discount_high_percent AS discountHighPercent,
         flower_strains AS flowerStrains, listings, captured_on AS capturedOn
       FROM stl_dispensaries LEFT JOIN stores ON stores.id = stl_dispensaries.store_id WHERE is_read = 1 ORDER BY position`,
    ),
    db.prepare('SELECT category, percent, listings FROM stl_categories ORDER BY category_order'),
    db.prepare('SELECT brand FROM stl_common_brands ORDER BY position'),
    db.prepare('SELECT weight, cents, product, sold_at AS soldAt, standing FROM stl_flower_prices ORDER BY position'),
    db.prepare(
      `SELECT LOWER(brand) AS brand, CASE WHEN category = 'Flower' AND flower_grade IN ('Whole flower', 'Small buds') AND is_single = 1 AND weight_agrees = 1 THEN weight_or_size END AS weight, MIN(list_cents) AS low, MAX(list_cents) AS high
       FROM products WHERE store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) GROUP BY 1, 2`,
    ),
    db.prepare('SELECT name, reviews, rounded FROM stl_review_counts ORDER BY position'),
  ]);
  const row = (snapshot?.results ?? [])[0] as SnapshotRow | undefined;
  if (row === undefined) return json(null);
  const ownRows = (ours?.results ?? []) as Array<{ brand: string; weight: string | null; low: number; high: number }>;
  const market: StLouisMarket = {
    ...row,
    commonBrands: ((brands?.results ?? []) as Array<{ brand: string }>).map((brand) => brand.brand),
    commonBrandsNotHere: ((brands?.results ?? []) as Array<{ brand: string }>).map((brand) => brand.brand).filter((brand) => !ownRows.some((own) => own.brand === brand.toLowerCase())),
    dispensaries: ((dispensaries?.results ?? []) as unknown as DispensaryRow[]).map(({ isHiPointe, ...rest }) => ({
      ...rest,
      isHiPointe: isHiPointe === 1,
      nearest: isHiPointe === 0,
    })),
    categories: (categories?.results ?? []) as unknown as MarketCategory[],
    flowerPrices: ((prices?.results ?? []) as Array<Omit<MarketFlowerPrice, 'price'> & { cents: number }>).map(({ cents, ...rest }) => ({ ...rest, price: cents / 100 })),
    hiPointeFlower: [...new Set(ownRows.flatMap((own) => own.weight ?? []))].map((weight) => {
      const same = ownRows.filter((own) => own.weight === weight);
      return { weight, lowest: Math.min(...same.map((own) => own.low)) / 100, highest: Math.max(...same.map((own) => own.high)) / 100 };
    }),
    reviewCounts: ((reviews?.results ?? []) as Array<Omit<MarketReviewCount, 'rounded'> & { rounded: number }>).map((review) => ({ ...review, rounded: review.rounded === 1 })),
  };
  return json(market);
}

const HI_POINTE_LICENSE = 'DIS000210';
const DETAILS_PATH = /^\/api\/companies\/dispensaries\/([1-9][0-9]{0,9})$/;
const MAX_BODY_CHARACTERS = 4096;
const HOURS_TEXT = 40;

interface AreaDispensaryRow extends Omit<AreaDispensary, 'milesFromHiPointe' | 'details'> {
  latitude: number | null;
  longitude: number | null;
  hours: string | null;
  hoursConfirmed: number | null;
  driveThrough: ServiceAnswer | null;
  delivery: ServiceAnswer | null;
  deliveryArea: string | null;
  onlinePickup: ServiceAnswer | null;
  asOf: string | null;
  updatedAt: number | null;
  updatedBy: string | null;
}

function milesBetween(fromLatitude: number, fromLongitude: number, toLatitude: number, toLongitude: number): number {
  const radians = (degrees: number): number => (degrees * Math.PI) / 180;
  const across = Math.sin(radians(toLatitude - fromLatitude) / 2) ** 2 + Math.cos(radians(fromLatitude)) * Math.cos(radians(toLatitude)) * Math.sin(radians(toLongitude - fromLongitude) / 2) ** 2;
  return Math.round(2 * 3958.8 * Math.asin(Math.sqrt(across)) * 100) / 100;
}

function hoursOf(stored: string): string[] | null {
  if (stored === '') return null;
  const parsed = JSON.parse(stored) as unknown;
  return Array.isArray(parsed) && parsed.length === 7 && parsed.every((day) => typeof day === 'string') ? (parsed as string[]) : null;
}

function dispensaryOf(row: AreaDispensaryRow, home: AreaDispensaryRow | undefined): AreaDispensary {
  const { latitude, longitude, hours, hoursConfirmed, driveThrough, delivery, deliveryArea, onlinePickup, asOf, updatedAt, updatedBy, ...rest } = row;
  const placed = home !== undefined && home.latitude !== null && home.longitude !== null && latitude !== null && longitude !== null && home.id !== row.id;
  return {
    ...rest,
    milesFromHiPointe: placed ? milesBetween(home.latitude!, home.longitude!, latitude, longitude) : null,
    details:
      hours === null
        ? null
        : {
            hours: hoursOf(hours),
            hoursConfirmed: hoursConfirmed === 1,
            driveThrough: driveThrough!,
            delivery: delivery!,
            deliveryArea: deliveryArea!,
            onlinePickup: onlinePickup!,
            asOf: asOf!,
            updatedAt,
            updatedBy: updatedBy!,
          },
  };
}

export async function readCompanyDirectory(db: D1Database, status = 200): Promise<Response> {
  const [source, companies, dispensaries, licenses, brands, details] = await db.batch([
    db.prepare('SELECT state_map_updated_on AS updatedOn FROM company_directory ORDER BY state_map_updated_on DESC LIMIT 1'),
    db.prepare(
      `SELECT id, company, trades_as AS tradesAs, ownership_group AS ownershipGroup, home_base AS homeBase, brands, cultivation,
         cultivation_location AS cultivationLocation, basis
       FROM companies ORDER BY id`,
    ),
    db.prepare(
      `SELECT id, license, name_on_state_record AS nameOnStateRecord, trades_as AS tradesAs, ownership_group AS ownershipGroup, operator,
         grows_own_flower AS growsOwnFlower, address, city, county, phone, latitude, longitude,
         dispensary_details.hours AS hours, hours_confirmed AS hoursConfirmed, drive_through AS driveThrough, delivery, delivery_area AS deliveryArea,
         online_pickup AS onlinePickup, as_of AS asOf, updated_at AS updatedAt, updated_by AS updatedBy
       FROM area_dispensaries LEFT JOIN dispensary_details ON dispensary_details.dispensary_id = area_dispensaries.id
       WHERE off_state_map_on IS NULL
       ORDER BY trades_as COLLATE NOCASE, city COLLATE NOCASE, id`,
    ),
    db.prepare('SELECT id, original_licensee AS originalLicensee, address, operator_today AS operatorToday, brand_grown AS brandGrown FROM cultivation_licenses ORDER BY id'),
    db.prepare('SELECT id, brand, maker, ownership_group AS ownershipGroup, maker_grows_in_missouri AS makerGrowsInMissouri FROM area_brands ORDER BY brand COLLATE NOCASE, id'),
    db.prepare('SELECT id, company_id AS companyId, kind, what, detail, as_of AS asOf FROM company_details ORDER BY company_id, id'),
  ]);
  const rows = (dispensaries?.results ?? []) as unknown as AreaDispensaryRow[];
  const home = rows.find((row) => row.license === HI_POINTE_LICENSE);
  const directory: CompanyDirectory = {
    stateMapUpdatedOn: ((source?.results ?? [])[0] as { updatedOn: string } | undefined)?.updatedOn ?? null,
    companies: ((companies?.results ?? []) as Array<Omit<Company, 'tradesAs' | 'brands'> & { tradesAs: string; brands: string }>).map((company) => ({
      ...company,
      tradesAs: listOf(company.tradesAs),
      brands: listOf(company.brands),
    })),
    dispensaries: rows.map((row) => dispensaryOf(row, home)),
    licenses: (licenses?.results ?? []) as unknown as CultivationLicense[],
    brands: (brands?.results ?? []) as unknown as AreaBrand[],
    details: (details?.results ?? []) as unknown as CompanyDetail[],
  };
  return json(directory, status);
}

function answerOf(value: unknown): ServiceAnswer | null {
  return SERVICE_ANSWERS.find((answer) => answer === value) ?? null;
}

export function readDetailsInput(body: Record<string, unknown>): DispensaryDetailsInput | null {
  let hours: string[] | null = null;
  if (body.hours !== null) {
    if (!Array.isArray(body.hours) || body.hours.length !== WEEK.length) return null;
    const days = body.hours.map((day) => text(day, HOURS_TEXT));
    if (days.some((day) => day === null || spanOf(day) === null)) return null;
    hours = days as string[];
  }
  const driveThrough = answerOf(body.driveThrough);
  const delivery = answerOf(body.delivery);
  const onlinePickup = answerOf(body.onlinePickup);
  const deliveryArea = text(body.deliveryArea, LIMITS.listText, 0);
  if (driveThrough === null || delivery === null || onlinePickup === null || deliveryArea === null) return null;
  return { hours, driveThrough, delivery, deliveryArea: delivery === 'yes' ? deliveryArea : '', onlinePickup };
}

export async function writeDispensaryDetails(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = DETAILS_PATH.exec(path);
  if (match === null) return notFound();
  if (request.method !== 'PATCH') return json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH' });
  const id = Number(match[1]);
  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  const input = body === null ? null : readDetailsInput(body);
  if (input === null) return badRequest();
  const dispensary = await db.prepare('SELECT id FROM area_dispensaries WHERE id = ?1').bind(id).first<{ id: number }>();
  if (dispensary === null) return notFound();
  const before = await db.prepare('SELECT * FROM dispensary_details WHERE dispensary_id = ?1').bind(id).first();
  await db.batch([
    db
      .prepare('INSERT INTO dispensary_detail_changes (changed_at, changed_by, account_id, dispensary_id, before) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(now, session.displayName, session.accountId, id, JSON.stringify(before ?? {})),
    db
      .prepare(
        `INSERT INTO dispensary_details (dispensary_id, hours, hours_confirmed, drive_through, delivery, delivery_area, online_pickup, as_of, record_source, updated_at, updated_by)
         VALUES (?1, ?2, 1, ?3, ?4, ?5, ?6, ?7, 'Edited on the site', ?8, ?9)
         ON CONFLICT (dispensary_id) DO UPDATE SET hours = excluded.hours, hours_confirmed = 1, drive_through = excluded.drive_through, delivery = excluded.delivery,
           delivery_area = excluded.delivery_area, online_pickup = excluded.online_pickup, as_of = excluded.as_of, record_source = excluded.record_source,
           updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      )
      .bind(id, input.hours === null ? '' : JSON.stringify(input.hours), input.driveThrough, input.delivery, input.deliveryArea, input.onlinePickup, centralDay(now), now, session.displayName),
    answersChanged(db),
  ]);
  return readCompanyDirectory(db);
}
