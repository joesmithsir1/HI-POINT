import type { DemographicArea, Demographics, MapDispensary, MapStore, UseRate, UseRateSource, ZipArea } from '../shared/api';
import { consumerFields, type ConsumerFields } from '../shared/consumers';
import { json } from './http';

const MEASURES = `population, adults_21_plus AS adults21Plus, households, median_household_income AS medianHouseholdIncome, per_capita_income AS perCapitaIncome, median_gross_rent AS medianGrossRent, median_home_value AS medianHomeValue, share_adults_21_34 AS shareAdults2134, share_adults_35_54 AS shareAdults3554, share_adults_55_64 AS shareAdults5564, share_adults_65_plus AS shareAdults65Plus, share_bachelors_or_higher AS shareBachelorsOrHigher, share_households_income_150k_plus AS shareHouseholdsIncome150kPlus, share_below_poverty AS shareBelowPoverty, share_renter_households AS shareRenterHouseholds, share_households_no_vehicle AS shareHouseholdsNoVehicle, share_commute_walk AS shareCommuteWalk, share_commute_transit AS shareCommuteTransit, share_work_from_home AS shareWorkFromHome, share_white AS shareWhite, share_black AS shareBlack, share_asian AS shareAsian, share_hispanic AS shareHispanic, estimated_consumers AS estimatedConsumers, estimated_spend_sales_per_adult AS estimatedSpendSalesPerAdult, estimated_spend_survey AS estimatedSpendSurvey`;
const NEARBY_DEGREES_NORTH = 0.2;
const NEARBY_DEGREES_EAST = 0.26;

export async function readDemographics(db: D1Database): Promise<Response> {
  const [zips, areas, stores, dispensaries, listed, rateRows, source] = await db.batch([
    db.prepare(`SELECT zip, miles_from_hi_pointe AS milesFromHiPointe, label_latitude AS labelLatitude, label_longitude AS labelLongitude, ${MEASURES} FROM zip_areas ORDER BY zip`),
    db.prepare(`SELECT name, kind, estimated_consumers_low AS estimatedConsumersLow, estimated_consumers_high AS estimatedConsumersHigh, ${MEASURES} FROM demographic_areas ORDER BY position`),
    db.prepare('SELECT id, name, is_hi_pointe AS isHiPointe, latitude, longitude, miles_from_hi_pointe AS miles FROM stores ORDER BY is_hi_pointe DESC, miles_from_hi_pointe, id'),
    db.prepare(
      `SELECT license, name, address, city, zip, latitude, longitude FROM dispensaries
       WHERE store_id IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL
         AND ABS(latitude - (SELECT latitude FROM stores WHERE is_hi_pointe = 1)) < ?1
         AND ABS(longitude - (SELECT longitude FROM stores WHERE is_hi_pointe = 1)) < ?2
       ORDER BY license`,
    ).bind(NEARBY_DEGREES_NORTH, NEARBY_DEGREES_EAST),
    db.prepare('SELECT COUNT(*) AS total FROM dispensaries'),
    db.prepare('SELECT kind, label, current_use AS currentUse, daily_use AS dailyUse, smoke, eat, vape, dab FROM use_rates ORDER BY position'),
    db.prepare('SELECT name, survey_year AS surveyYear, published_on AS publishedOn, covers, url FROM use_rate_source WHERE id = 1'),
  ]);
  const useRates = rateRows!.results as unknown as UseRate[];
  const withConsumers = <T extends Omit<ZipArea, keyof ConsumerFields | 'zip' | 'milesFromHiPointe' | 'labelLatitude' | 'labelLongitude'>>(area: T): T & ConsumerFields => ({ ...area, ...consumerFields(area, useRates) });
  const result: Demographics = {
    zips: (zips!.results as unknown as Array<Omit<ZipArea, keyof ConsumerFields>>).map(withConsumers),
    areas: (areas!.results as unknown as Array<Omit<DemographicArea, keyof ConsumerFields>>).map(withConsumers),
    stores: (stores!.results as Array<Omit<MapStore, 'isHiPointe'> & { isHiPointe: number }>).map((store) => ({ ...store, isHiPointe: store.isHiPointe === 1 })),
    dispensaries: dispensaries!.results as unknown as MapDispensary[],
    dispensariesOnStateList: (listed!.results[0] as { total: number }).total,
    useRates,
    useSource: (source!.results[0] as UseRateSource | undefined) ?? null,
  };
  return json(result);
}
