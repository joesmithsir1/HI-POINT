import type { AreaEvent, HousePromotion, StoreStanding, Team, TrafficHourRow } from '../../src/shared/api';
import { minutesOf, spanOf, WEEK } from '../../src/shared/store-hours';
import { clockLabel, longDate, weekdayName } from './dates';
import { gameTitle, upcoming } from './teams';

export const FIRST_HOUR = 6;
export const LAST_HOUR = 24;
const DAY = 24 * 60;

export function carsOn(rows: TrafficHourRow[], day: number): number[] {
  const picked = rows.filter((row) => row.weekday === day + 1 && row.days > 0);
  return Array.from({ length: 24 }, (_, hour) => Math.round(picked.reduce((sum, row) => sum + row.vehicleSums[hour]! / row.days, 0)));
}

export function carsBetween(cars: number[], from: number, to: number): number {
  let total = 0;
  for (let hour = 0; hour < 24; hour += 1) {
    const part = Math.min(to, (hour + 1) * 60) - Math.max(from, hour * 60);
    if (part > 0) total += (cars[hour]! * part) / 60;
  }
  return Math.round(total);
}

export function busiest(cars: number[], hours: number): number {
  let best = FIRST_HOUR;
  for (let start = FIRST_HOUR; start + hours <= LAST_HOUR; start += 1) if (carsBetween(cars, start * 60, (start + hours) * 60) > carsBetween(cars, best * 60, (best + hours) * 60)) best = start;
  return best;
}

export interface OpenRow {
  store: string;
  isHiPointe: boolean;
  opens: number;
  closes: number;
}

export function openRows(standing: StoreStanding[], day: number): OpenRow[] {
  return standing.flatMap((store) => {
    const span = store.hours === null ? null : spanOf(store.hours[day] ?? '');
    return span === null || span === 'closed' ? [] : [{ store: store.store, isHiPointe: store.isHiPointe, opens: span.opens, closes: Math.min(span.closes, DAY) }];
  });
}

export function hoursAWeek(hours: string[]): number {
  return hours.reduce((sum, day) => {
    const span = spanOf(day);
    return span === null || span === 'closed' ? sum : sum + (span.closes - span.opens) / 60;
  }, 0);
}

export function timeOf(minute: number): string {
  if (minute % DAY === 0) return 'midnight';
  if (minute === 12 * 60) return 'noon';
  const hour = Math.floor(minute / 60) % 24;
  const past = minute % 60;
  return `${hour % 12 === 0 ? 12 : hour % 12}${past === 0 ? '' : `:${String(past).padStart(2, '0')}`} ${hour < 12 ? 'AM' : 'PM'}`;
}

export interface OfferTime {
  name: string;
  gives: string;
  from: number;
  to: number;
}

function clockMinute(time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (match === null) return minutesOf(time);
  const minute = Number(match[1]) * 60 + Number(match[2]);
  return minute % 60 === 59 ? minute + 1 : minute;
}

export function offersOn(promotions: HousePromotion[], day: number): OfferTime[] {
  const letter = String((day + 1) % 7);
  return promotions.flatMap((promotion) => {
    const from = clockMinute(promotion.startsAt);
    const to = clockMinute(promotion.endsAt);
    return promotion.kind !== 'schedule' || !promotion.days.includes(letter) || from === null || to === null ? [] : [{ name: promotion.name, gives: promotion.gives, from, to }];
  });
}

export function hourFindings(cars: number[], open: OpenRow[], offers: OfferTime[], day: number, count: (value: number) => string): string[] {
  const start = busiest(cars, 3);
  const found = [`The busiest three hours are ${timeOf(start * 60)} to ${timeOf((start + 3) * 60)}: ${count(carsBetween(cars, start * 60, (start + 3) * 60))} vehicles.`];
  for (const offer of offers) found.push(`${offer.name} runs ${timeOf(offer.from)} to ${timeOf(offer.to)}: ${count(carsBetween(cars, offer.from, offer.to))} vehicles.`);
  const ours = open.find((row) => row.isHiPointe);
  if (ours === undefined) return found;
  const later = open.filter((row) => !row.isHiPointe && row.closes > ours.closes).sort((a, b) => a.closes - b.closes);
  if (later.length === 0) return [...found, `On ${WEEK[day]} no competitor closes later than Hi-Pointe, which closes at ${timeOf(ours.closes)}.`];
  const last = later.at(-1)!.closes;
  return [
    ...found,
    `On ${WEEK[day]} Hi-Pointe closes at ${timeOf(ours.closes)}. Still open: ${later.map((row) => `${row.store} until ${timeOf(row.closes)}`).join(', ')}. ${count(carsBetween(cars, ours.closes, last))} vehicles pass between ${timeOf(ours.closes)} and ${timeOf(last)}.`,
  ];
}

export interface Occasion {
  id: string;
  label: string;
  title: string;
  onDate: string;
  text: string;
  isGame: boolean;
}

const GAMES = 12;

export function occasions(teams: Team[], events: AreaEvent[], today: string): Occasion[] {
  const games = teams
    .flatMap((team) => upcoming(team, today).filter((game) => game.home).map((game) => ({ team, game })))
    .sort((a, b) => a.game.onDate.localeCompare(b.game.onDate))
    .slice(0, GAMES)
    .map(({ team, game }): Occasion => {
      const when = `${weekdayName(game.onDate)}, ${longDate(game.onDate)}`;
      const time = game.atTime === null ? '' : `, ${clockLabel(game.atTime)}`;
      return { id: `game:${team.key}:${game.onDate}`, label: `${longDate(game.onDate)}: ${gameTitle(team, game)}`, title: gameTitle(team, game), onDate: game.onDate, text: `${gameTitle(team, game)}. ${when}${time}. ${team.venue}.`, isGame: true };
    });
  const dated = events
    .filter((event) => event.startsOn >= today)
    .map((event): Occasion => ({ id: `event:${event.id}`, label: `${longDate(event.startsOn)}: ${event.name}`, title: event.name, onDate: event.startsOn, text: `${event.name}. ${event.held}. ${event.place}. Attendance: ${event.attendance}.`, isGame: false }));
  return [...games, ...dated].sort((a, b) => a.onDate.localeCompare(b.onDate));
}
