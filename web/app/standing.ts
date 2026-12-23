import type { StoreStanding } from '../../src/shared/api';
import { whole } from './customer-groups';
import { count } from './format';
import { hoursAWeek } from './open-hours';

export interface StandingFactor {
  factor: string;
  title: string;
  finding: string;
}

export function standingFindings(standing: StoreStanding[]): StandingFactor[] {
  const ours = standing.find((store) => store.isHiPointe);
  const others = standing.filter((store) => !store.isHiPointe);
  if (ours === undefined || others.length === 0) return [];
  const sum = (read: (store: StoreStanding) => number): number => others.reduce((total, store) => total + read(store), 0);
  const share = (store: StoreStanding): number => (store.flowers === 0 ? 0 : store.flowersAt25 / store.flowers);
  const place = (read: (store: StoreStanding) => number): string => {
    const rank = 1 + others.filter((store) => read(store) > read(ours)).length;
    return rank === 1 ? `the most of the ${standing.length} stores` : rank === standing.length ? `the fewest of the ${standing.length} stores` : `number ${rank} of the ${standing.length} stores`;
  };
  return [
    {
      factor: 'Price',
      title: 'List prices on identical products',
      finding: `Across ${count(sum((store) => store.shared))} comparisons with the ${others.length} competitors, Hi-Pointe lists for less on ${count(sum((store) => store.hiPointeLower))}, the same on ${count(sum((store) => store.samePrice))}, and a competitor lists for less on ${count(sum((store) => store.competitorLower))}.`,
    },
    {
      factor: 'THC potency',
      title: 'Whole flower at 25% THC or more',
      finding: `${count(ours.flowersAt25)} of Hi-Pointe’s ${count(ours.flowers)} whole flowers, ${whole(share(ours))}. The competitors run from ${whole(Math.min(...others.map(share)))} to ${whole(Math.max(...others.map(share)))}.`,
    },
    ...(ours.hours === null
      ? []
      : [
          {
            factor: 'Convenience',
            title: 'Hours open in a week',
            finding: `Hi-Pointe is open ${hoursAWeek(ours.hours)} hours a week, ${place((store) => (store.hours === null ? 0 : hoursAWeek(store.hours)))}.`,
          },
        ]),
    { factor: 'Strain', title: 'Different flower strains on the menu', finding: `Hi-Pointe lists ${count(ours.strains)} strains, ${place((store) => store.strains)}.` },
  ];
}
