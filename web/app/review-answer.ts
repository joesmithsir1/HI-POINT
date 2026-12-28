import type { CustomerReviews, MenuFit, StoreVoice } from '../../src/shared/api';
import { count } from './format';
import { ounceOff, storeOunces } from './ounces';
import { money } from './target-moves';

const ANSWERS: Array<[RegExp, string]> = [
  [/boot|tow/i, 'Hi-Pointe’s lot is free. Say so in the listing and in every ad.'],
  [/self-service/i, 'Put a person first. It is what Hi-Pointe is praised for most.'],
  [/order|online/i, 'Place a test order every week, then put “order ahead” first everywhere.'],
  [/weight|accuracy/i, 'Weigh deli flower in front of the customer.'],
  [/price/i, 'Show Hi-Pointe’s price after its discount.'],
  [/reception|service/i, 'Greet the ones who are only looking.'],
];

export const answerTo = (subject: string): string => ANSWERS.find(([test]) => test.test(subject))?.[1] ?? '';

export interface ReviewAnswer {
  text: string;
  proof: string;
}

export function reviewAnswer(report: CustomerReviews, fit: MenuFit | null): ReviewAnswer | null {
  const top = report.stores.find((store) => store.isHiPointe)?.complaints[0];
  if (top === undefined) return null;
  const price = /price/i.test(top.subject);
  const ounces = price && fit !== null ? storeOunces(fit) : [];
  const own = ounces.find((row) => row.store.isHiPointe);
  if (own === undefined) return { text: `${price ? 'Price' : top.subject} is the top complaint.`, proof: top.detail };
  const leads = ounces[0] === own && ounces.length > 1;
  return {
    text: leads ? 'Price is the top complaint, but Hi-Pointe has the most low-price ounces nearby' : 'Price is the top complaint',
    proof: `${top.detail} ${count(own.bands[0])} of its ${count(own.all)} ounces are $150 or less, from ${money(own.lowest)}, after its ${Math.round(ounceOff(fit!) * 100)}% off.`,
  };
}

export const weakSpot = (voice: StoreVoice | undefined): string => voice?.complaints[0]?.subject ?? '';
