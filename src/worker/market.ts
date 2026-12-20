import type { ConsumerSpending, District, DistrictCategory, DistrictYear, Market, MarketMonth, MarketYear, PurchaseFactor, SurveyAnswer } from '../shared/api';
import { json } from './http';

type DistrictRow = Omit<District, 'holdsHiPointe' | 'zipsOnMap' | 'years' | 'categories' | 'factors'> & { holdsHiPointe: number };

export async function readMarket(db: D1Database): Promise<Response> {
  const [districts, zips, years, categories, districtFactors, factors, marketYears, months, spending, survey] = await db.batch([
    db.prepare(
      `SELECT districts.district AS district, area, holds_hi_pointe AS holdsHiPointe, direct_jobs AS directJobs, supplier_jobs AS supplierJobs,
         household_spending_jobs AS householdSpendingJobs, all_jobs AS allJobs, tax_2023_millions AS tax2023Millions, tax_2024_millions AS tax2024Millions,
         tax_2025_millions AS tax2025Millions
       FROM districts JOIN district_economy ON district_economy.district = districts.district ORDER BY districts.district`,
    ),
    db.prepare('SELECT zip, district FROM zip_districts ORDER BY zip'),
    db.prepare('SELECT district, year, sales, dispensaries, sales_per_dispensary AS salesPerDispensary, concentration FROM district_years ORDER BY district, year'),
    db.prepare('SELECT district, year, category, sales_millions AS salesMillions, share FROM district_category_sales ORDER BY district, year, category_order'),
    db.prepare('SELECT district, factor, share FROM district_purchase_factors'),
    db.prepare('SELECT factor, share, most_important AS mostImportant FROM purchase_factors ORDER BY position'),
    db.prepare(
      `SELECT year, dispensaries, dispensary_sales AS dispensarySales, sales_per_dispensary AS salesPerDispensary, cultivation_grams AS cultivationGrams,
         cultivation_licenses AS cultivationLicenses, manufacturing_sales AS manufacturingSales, manufacturing_licenses AS manufacturingLicenses,
         delivery_sales AS deliverySales, delivery_licenses AS deliveryLicenses
       FROM market_years ORDER BY year`,
    ),
    db.prepare('SELECT month, total_millions AS totalMillions, adult_use_millions AS adultUseMillions, medical_millions AS medicalMillions, basis FROM market_months ORDER BY month'),
    db.prepare('SELECT category, all_consumers AS allConsumers, adult_use AS adultUse, patients FROM consumer_spending ORDER BY category_order'),
    db.prepare('SELECT question, answers FROM dispensary_survey ORDER BY position'),
  ]);
  const of = <T extends { district: number }>(rows: unknown[], district: number): Array<Omit<T, 'district'>> =>
    (rows as T[]).filter((row) => row.district === district).map(({ district: _, ...rest }) => rest);
  const market: Market = {
    districts: (districts!.results as DistrictRow[]).map((row) => ({
      ...row,
      holdsHiPointe: row.holdsHiPointe === 1,
      zipsOnMap: of<{ district: number; zip: string }>(zips!.results, row.district).map((entry) => entry.zip),
      years: of<DistrictYear & { district: number }>(years!.results, row.district),
      categories: of<DistrictCategory & { district: number }>(categories!.results, row.district),
      factors: Object.fromEntries(of<{ district: number; factor: string; share: number }>(districtFactors!.results, row.district).map((entry) => [entry.factor, entry.share])),
    })),
    factors: factors!.results as unknown as PurchaseFactor[],
    years: marketYears!.results as unknown as MarketYear[],
    months: months!.results as unknown as MarketMonth[],
    spending: spending!.results as unknown as ConsumerSpending[],
    survey: survey!.results as unknown as SurveyAnswer[],
  };
  return json(market);
}
