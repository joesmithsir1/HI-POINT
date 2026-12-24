import type { HousePromotion, Traffic, TrafficCount } from '../../src/shared/api';
import { count } from './format';
import { hourly, hourName, peaks } from './traffic-hours';

function weekdayPeaks(traffic: Traffic): { morning: number; afternoon: number } | null {
  if (traffic.counter === null) return null;
  const [east, west] = [hourly(traffic.counter.rows, 'Eastbound', 'weekdays'), hourly(traffic.counter.rows, 'Westbound', 'weekdays')];
  return east === null || west === null ? null : peaks(east.hours.map((value, hour) => value + west.hours[hour]!));
}

export function busiestText(traffic: Traffic, highway: TrafficCount | undefined): string {
  const found = weekdayPeaks(traffic);
  const cars = highway === undefined ? 'Traffic past the store' : `${count(highway.vehiclesPerDay)} vehicles a day pass on Highway 40.`;
  if (found === null) return cars;
  return highway === undefined ? `${cars} is busiest at ${hourName(found.morning)} and ${hourName(found.afternoon)}.` : `${cars} The busiest hours are ${hourName(found.morning)} and ${hourName(found.afternoon)}.`;
}

const hourOf = (time: string): number => Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60;
const clock = (time: string): string => {
  const hour = Number(time.slice(0, 2));
  return `${hour % 12 === 0 ? 12 : hour % 12}:${time.slice(3, 5)} ${hour < 12 ? 'AM' : 'PM'}`;
};

export function offerText(traffic: Traffic, promotions: Array<Pick<HousePromotion, 'name' | 'startsAt' | 'endsAt'>>): string {
  const found = weekdayPeaks(traffic);
  const offer = promotions.find((each) => /^\d\d:\d\d$/.test(each.startsAt) && /^\d\d:\d\d$/.test(each.endsAt) && found !== null && hourOf(each.startsAt) >= found.morning + 1 && hourOf(each.endsAt) <= found.afternoon);
  return offer === undefined ? '' : `${offer.name} runs from ${clock(offer.startsAt)} to ${clock(offer.endsAt)}, after the morning rush and before the afternoon one.`;
}
