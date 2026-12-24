import type { CustomerReviews, MenuFit, StoreVoice } from '../../src/shared/api';
import { rivalsOf, storesText } from './menu-fit';
import { money } from './target-moves';

const ANSWERS: Array<[RegExp, string]> = [
  [/boot|tow/i, 'Hi-Pointe’s lot is free. Say so in the listing and in every ad.'],
  [/self-service/i, 'Put a person first. It is what Hi-Pointe is praised for most.'],
  [/order|online/i, 'Place a test order every week, then put “order ahead” first everywhere.'],
  [/weight|accuracy/i, 'Weigh deli flower in front of the customer.'],
  [/price/i, 'Match the products both stores sell, then say so.'],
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
  const gap = price && fit !== null ? [...fit.gaps].sort((a, b) => b.price - b.lowest - (a.price - a.lowest))[0] : undefined;
  if (gap === undefined || fit === null) return { text: `${price ? 'Price' : top.subject} is the complaint to fix.`, proof: top.detail };
  const size = gap.formWeight.split(', ').at(-1)!;
  return {
    text: 'Price is the complaint to fix, and the menus back it up.',
    proof: `${gap.brand}, ${size}: ${money(gap.price)} here and ${money(gap.lowest)} at ${storesText(gap.lowestAt, rivalsOf(fit).map((store) => store.name))}. ${top.detail}`,
  };
}

export const weakSpot = (voice: StoreVoice | undefined): string => voice?.complaints[0]?.subject ?? '';
