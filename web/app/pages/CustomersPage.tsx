import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { demandByZip } from '../best-targets';
import { bestPlan, leadersText } from '../target-moves';
import { useBestTargets } from '../best-targets-store';
import { useMenuFit } from '../competitors-store';
import { useCustomerGroups } from '../customer-groups-store';
import { count } from '../format';
import { marketAnswer } from '../market/answer';
import { useMarket } from '../market-store';
import { NavIcon } from '../parts/NavIcon';
import { verdicts } from '../menu-fit';
import { Link } from '../router';
import { CUSTOMER_SECTIONS } from '../sections';
import { useDemographics } from '../demographics-store';
import { useTraffic } from '../traffic-store';
import { useMonthlySales } from '../store-sales-store';

const ASKS: Record<string, string> = {
  'best-targets': 'Who should Hi-Pointe go after?',
  'customer-groups': 'What does each age buy, and why?',
  'local-demographics': 'Who lives and drives near the store?',
  map: 'Where is everyone on the map?',
  'missouri-market-data': 'What is selling in Missouri?',
};

function useAnswers(): Record<string, string> {
  const { data } = useDemographics();
  const { groups } = useCustomerGroups();
  const { market } = useMarket();
  const { found } = useBestTargets();
  const { traffic, failed } = useTraffic();
  const fit = useMenuFit();
  const monthlySales = useMonthlySales();
  const leaders = useMemo(() => {
    if (data === null || groups === null || market === null || found === null || (traffic === null && !failed)) return '';
    const zips = demandByZip(data, groups, market, monthlySales);
    return zips.length === 0 ? '' : `${leadersText(bestPlan({ zips, groups, found, traffic }))} move sales the most.`;
  }, [data, groups, market, monthlySales, found, traffic, failed]);
  return {
    'best-targets': leaders,
    'customer-groups': 'Choose women or men and an age to see what they buy, where they live and what to offer them.',
    'local-demographics': data === null ? '' : `${count(data.zips.length)} ZIP codes by age, income and what people use, and the traffic past the store.`,
    map: 'St. Louis in three dimensions, with the roads, every dispensary and a figure for each ZIP code.',
    'missouri-market-data': market === null ? '' : (marketAnswer(market, fit === null ? [] : verdicts(fit))?.text ?? ''),
  };
}

export function CustomersPage() {
  const answers = useAnswers();
  return (
    <ul class="customer-doors">
      {CUSTOMER_SECTIONS.map((section): ComponentChildren => (
        <li key={section.id}>
          <Link class="plate customer-door" href={section.path}>
            <NavIcon id={section.id} />
            <span class="customer-door-ask">{ASKS[section.id]}</span>
            <span class="customer-door-answer">{answers[section.id]}</span>
            <span class="customer-door-name">{section.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
