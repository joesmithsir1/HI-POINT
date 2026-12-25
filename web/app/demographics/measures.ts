import type { AreaMeasures, MeasureKey, ZipArea } from '../../../src/shared/api';
import { AGE_BANDS, ROUTES } from '../../../src/shared/consumers';
import { count } from '../format';
import { ROUTE_FACTS } from './consumers';

export type MeasureKind = 'count' | 'money' | 'share' | 'estimated-count' | 'estimated-money';

export interface Measure {
  key: MeasureKey;
  group: string;
  label: string;
  short: string;
  kind: MeasureKind;
  basis: string;
}

export const SURVEY_BASIS =
  'Shares are from the Centers for Disease Control and Prevention’s 2022 Behavioral Risk Factor Surveillance System, 22 states, Missouri not among them. Only the age mix of the area is applied. A consumer can count under more than one product.';

const CENSUS = 'American Community Survey, 2020 to 2024 five-year estimates.';
const census = (key: MeasureKey, group: string, label: string, short: string, kind: MeasureKind): Measure => ({ key, group, label, short, kind, basis: CENSUS });

export const MEASURES: Measure[] = [
  {
    key: 'estimatedConsumers',
    group: 'Cannabis estimates',
    label: 'Estimated adults who consume cannabis in a month',
    short: 'Estimated monthly consumers',
    kind: 'estimated-count',
    basis: 'Residents aged 21 to 24 × 32.62% plus residents 25 and older × 21.59%. Those are Missouri’s rates of past-month use in the 2023 to 2024 National Survey on Drug Use and Health, applied to the residents counted here.',
  },
  {
    key: 'estimatedSpendSalesPerAdult',
    group: 'Cannabis estimates',
    label: 'Estimated yearly spending at licensed dispensaries, by sales per adult',
    short: 'Estimated yearly spending, by sales per adult',
    kind: 'estimated-money',
    basis: 'Adults 21 and older × $331. That is Missouri’s 2025 dispensary sales of $1.51 billion divided by its 4,566,968 adults 21 and older. It is spending by the people who live here, wherever they shop.',
  },
  {
    key: 'estimatedSpendSurvey',
    group: 'Cannabis estimates',
    label: 'Estimated yearly spending at licensed dispensaries, by survey spending per consumer',
    short: 'Estimated yearly spending, by survey spending per consumer',
    kind: 'estimated-money',
    basis: 'Estimated monthly consumers × $149.95 a month × 12. $149.95 is the licensed-store spending per past-month consumer in the state’s Phase 1 Cannabis Market Study. Applied statewide this method gives more than actual sales, so it is the upper figure.',
  },
  ...ROUTES.map(
    (route): Measure => ({
      key: ROUTE_FACTS[route].key,
      group: 'Consumers by product',
      label: `Estimated monthly consumers of ${ROUTE_FACTS[route].noun}, counted as consumers who ${ROUTE_FACTS[route].verb}`,
      short: `${ROUTE_FACTS[route].products} consumers`,
      kind: 'estimated-count',
      basis: `Estimated monthly consumers in each age group × the share of consumers that age who ${ROUTE_FACTS[route].verb}. ${SURVEY_BASIS}`,
    }),
  ),
  {
    key: 'consumersDaily',
    group: 'Consumers by product',
    label: 'Estimated consumers who use cannabis on 20 or more days a month',
    short: 'Daily or near-daily consumers',
    kind: 'estimated-count',
    basis: `Estimated monthly consumers in each age group × the share of consumers that age who used on 20 or more of the past 30 days. ${SURVEY_BASIS}`,
  },
  ...AGE_BANDS.map(
    (band): Measure => ({
      key: band.key,
      group: 'Consumers by age',
      label: `Estimated monthly consumers aged ${band.label}`,
      short: `Consumers aged ${band.label}`,
      kind: 'estimated-count',
      basis: `Estimated monthly consumers, split across the four age groups in proportion to adults that age × the share of adults that age who used in the past month. ${SURVEY_BASIS}`,
    }),
  ),
  census('population', 'People', 'Residents', 'Residents', 'count'),
  census('adults21Plus', 'People', 'Adults 21 and older', 'Adults 21 and older', 'count'),
  census('households', 'People', 'Households', 'Households', 'count'),
  census('shareAdults2134', 'People', 'Adults aged 21 to 34, share of adults 21 and older', 'Aged 21 to 34', 'share'),
  census('shareAdults3554', 'People', 'Adults aged 35 to 54, share of adults 21 and older', 'Aged 35 to 54', 'share'),
  census('shareAdults5564', 'People', 'Adults aged 55 to 64, share of adults 21 and older', 'Aged 55 to 64', 'share'),
  census('shareAdults65Plus', 'People', 'Adults aged 65 and older, share of adults 21 and older', 'Aged 65 and older', 'share'),
  census('medianHouseholdIncome', 'Income', 'Median household income', 'Median household income', 'money'),
  census('perCapitaIncome', 'Income', 'Income per resident', 'Income per resident', 'money'),
  census('shareHouseholdsIncome150kPlus', 'Income', 'Households with income of $150,000 or more, share of households', 'Households at $150,000 or more', 'share'),
  census('shareBelowPoverty', 'Income', 'Residents below the poverty line, share of residents', 'Below the poverty line', 'share'),
  census('shareBachelorsOrHigher', 'Education', 'Adults 25 and older with a bachelor’s degree or higher, share of adults 25 and older', 'Bachelor’s degree or higher', 'share'),
  census('shareRenterHouseholds', 'Housing', 'Households that rent, share of households', 'Households that rent', 'share'),
  census('medianGrossRent', 'Housing', 'Median monthly rent', 'Median monthly rent', 'money'),
  census('medianHomeValue', 'Housing', 'Median home value', 'Median home value', 'money'),
  census('shareHouseholdsNoVehicle', 'Getting around', 'Households with no vehicle, share of households', 'Households with no vehicle', 'share'),
  census('shareCommuteWalk', 'Getting around', 'Workers who walk to work, share of workers', 'Walk to work', 'share'),
  census('shareCommuteTransit', 'Getting around', 'Workers who take public transit to work, share of workers', 'Take transit to work', 'share'),
  census('shareWorkFromHome', 'Getting around', 'Workers who work from home, share of workers', 'Work from home', 'share'),
  census('shareWhite', 'Race and ethnicity', 'White, not Hispanic, share of residents', 'White, not Hispanic', 'share'),
  census('shareBlack', 'Race and ethnicity', 'Black, not Hispanic, share of residents', 'Black, not Hispanic', 'share'),
  census('shareAsian', 'Race and ethnicity', 'Asian, not Hispanic, share of residents', 'Asian, not Hispanic', 'share'),
  census('shareHispanic', 'Race and ethnicity', 'Hispanic or Latino, share of residents', 'Hispanic or Latino', 'share'),
];

export const MEASURE_GROUPS = [...new Set(MEASURES.map((measure) => measure.group))];

const TOP_CODES: Partial<Record<MeasureKey, number>> = { medianHouseholdIncome: 250001, medianHomeValue: 2000001, medianGrossRent: 3501 };

export function measureText(measure: Measure, value: number | null): string {
  if (value === null) return 'Not published';
  if (measure.kind === 'share') return `${(value * 100).toFixed(1)}%`;
  if (measure.kind === 'count') return count(Math.round(value));
  if (measure.kind === 'estimated-count') return count(Math.round(value / 10) * 10);
  if (measure.kind === 'estimated-money') return `$${count(Math.round(value / 1000) * 1000)}`;
  const top = TOP_CODES[measure.key];
  return top !== undefined && value >= top ? `$${count(top - 1)} or more` : `$${count(Math.round(value))}`;
}

export function classBreaks(values: number[], classes: number): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const breaks: number[] = [];
  for (let step = 1; step < classes; step += 1) {
    const value = sorted[Math.min(sorted.length - 1, Math.floor((sorted.length * step) / classes))]!;
    if (value > sorted[0]! && breaks.at(-1) !== value) breaks.push(value);
  }
  return breaks;
}

export function classOf(value: number, breaks: number[]): number {
  return breaks.filter((edge) => value >= edge).length;
}

export interface LegendStep {
  step: number;
  from: string;
  to: string;
  areas: number;
}

export function legendSteps(measure: Measure, values: number[], breaks: number[], textOf: (value: number) => string = (value) => measureText(measure, value)): LegendStep[] {
  const steps: LegendStep[] = [];
  for (let step = 0; step <= breaks.length; step += 1) {
    const members = values.filter((value) => classOf(value, breaks) === step);
    steps.push({ step, from: textOf(Math.min(...members)), to: textOf(Math.max(...members)), areas: members.length });
  }
  return steps;
}

export function shadeOf(step: number, steps: number, shades: number): number {
  return steps <= 1 ? shades - 1 : Math.round((step * (shades - 1)) / (steps - 1));
}

export function measureValue(area: AreaMeasures, measure: Measure): number | null {
  return area[measure.key];
}

export function measureAnswer(zips: ZipArea[], measure: Measure): string {
  const known = zips.filter((zip) => zip[measure.key] !== null).sort((a, b) => (b[measure.key] as number) - (a[measure.key] as number));
  const [first, last] = [known[0], known.at(-1)];
  if (first === undefined || last === undefined || first === last) return measure.label;
  return `${measure.label}: ${measureText(measure, first[measure.key])} in ${first.zip}, ${measureText(measure, last[measure.key])} in ${last.zip}`;
}
