import type { ComponentChildren } from 'preact';
import { count } from '../format';
import { marketAnswer } from '../market/answer';
import { useMarket } from '../market-store';
import { NavIcon } from '../parts/NavIcon';
import { Link } from '../router';
import { CUSTOMER_SECTIONS } from '../sections';
import { useDemographics } from '../demographics-store';

const ASKS: Record<string, string> = {
  'best-targets': 'Who should Hi-Pointe go after?',
  'customer-groups': 'What does each age buy, and why?',
  'local-demographics': 'Who lives and drives near the store?',
  map: 'Where is everyone on the map?',
  'missouri-market-data': 'What is selling in Missouri?',
};

function useAnswers(): Record<string, string> {
  const { data } = useDemographics();
  const { market } = useMarket();
  return {
    'best-targets': 'Pick a sales goal. See who could get you there, how many it takes and which store they go to now.',
    'customer-groups': 'Choose women or men and an age to see what they buy, where they live and what to offer them.',
    'local-demographics': data === null ? '' : `${count(data.zips.length)} ZIP codes by age and income, and the traffic past the store.`,
    map: 'St. Louis in three dimensions, with the roads, every dispensary and a figure for each ZIP code.',
    'missouri-market-data': market === null ? '' : (marketAnswer(market)?.text ?? ''),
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
