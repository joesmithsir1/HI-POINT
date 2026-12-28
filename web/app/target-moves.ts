import type { BestTargetsData, CustomerGroups, PriceLine, ScheduledOffer, TargetFinding, Traffic } from '../../src/shared/api';
import { spanOf } from '../../src/shared/store-hours';
import { elsewhereIn, NEARBY, spentIn, TARGET_GROUPS, type GroupKey, type ZipDemand } from './best-targets';
import { byCategory, dollars, GROUP_CATEGORIES, PRODUCT_NOUN, roughly, sumOf, totalOf, type ByCategory, type GroupCategory } from './customer-groups';
import { count } from './format';
import { longDate, monthYear } from './dates';
import { carsOn, timeOf, type Occasion } from './open-hours';
import type { HomeSpot } from './store-to-beat';
import { CHOOSE_DAY, OPEN_TO_ALL } from './target-groups';

export const LATE_HOUR = 20;
const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const BAND_YEARS: Record<string, [number, number]> = { '21 to 34': [21, 34], '35 to 54': [35, 54], '55 to 64': [55, 64], '65 and older': [65, 120] };

export const yearsOf = (group: GroupKey): [number, number] => BAND_YEARS[group.band.label]!;

export interface Inputs {
  groups: CustomerGroups;
  found: BestTargetsData;
  traffic: Traffic | null;
  games?: Occasion[];
}

export interface Move {
  id: string;
  title: string;
  does: string;
  why: string[];
  steps: string[];
  path: string;
}

export function standingDiscount(groups: Pick<CustomerGroups, 'offers'>, formWeight: string): number {
  const grams = Number(/([\d.]+) g$/.exec(formWeight)?.[1] ?? 0);
  if (!formWeight.startsWith('Whole flower') || grams === 0) return 0;
  const offer = groups.offers.find((each) => {
    const named = /^([\d.]+) (grams?|ounce) of flower$/i.exec(each.name);
    return named !== null && Number(named[1]) * (named[2]!.toLowerCase() === 'ounce' ? 28 : 1) === grams;
  });
  return Number(/^(\d+)% off$/.exec(offer?.gives ?? '')?.[1] ?? 0) / 100;
}

export const money = (value: number): string => `$${value.toFixed(2).replace(/\.00$/, '')}`;
export const lowerForm = (form: string): string => form.replace(/^./, (letter) => letter.toLowerCase()).replace(/, (Not stated|[A-Z])/g, (part) => (part === ', Not stated' ? '' : part.toLowerCase()));

export function lateNights(hours: string[]): number[] {
  return hours.flatMap((text, day) => {
    const span = spanOf(text);
    return span !== null && span !== 'closed' && span.closes <= LATE_HOUR * 60 ? [day] : [];
  });
}

export function dayRange(days: number[]): string {
  const from = days.find((day) => !days.includes((day + 6) % 7));
  if (from === undefined) return 'every day';
  const straight = days.every((_day, each) => days.includes((from + each) % 7));
  return straight && days.length > 2 ? `${DAY_NAMES[from]} to ${DAY_NAMES[(from + days.length - 1) % 7]}` : days.map((day) => DAY_NAMES[day]).join(', ').replace(/, ([^,]*)$/, ' and $1');
}

const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const endOf = (offer: ScheduledOffer): string => timeOf(Math.ceil(minutesOf(offer.endsAt) / 60) * 60);

const percent = (value: number): string => `${Math.round(value * 100)}%`;
const shelfOf = ({ groups, found }: Inputs): Record<string, number> => ({ ...found.ownProducts, Flower: groups.standing.find((store) => store.isHiPointe)?.strains ?? found.ownProducts.Flower ?? 0 });

function patientPrices({ found }: Inputs): Move[] {
  const { patients } = found;
  if (patients === null) return [];
  const rate = (value: number): string => `${(value * 100).toFixed(1)}%`;
  return [
    {
      id: 'patient-prices',
      title: 'Show patients their price',
      does: `Medical patients pay ${rate(patients.patientTax)} tax at Hi-Pointe. Adult-use customers pay ${rate(patients.adultUseTax)}. Put both prices, with tax, on the menu.`,
      why: [`A patient spends about ${dollars(patients.patient)} a month in Missouri, and an adult-use consumer about ${dollars(patients.adultUse)}.`, `It is a small group and getting smaller. Medical was ${percent(patients.share)} of state sales in ${monthYear(patients.month)} and ${percent(patients.shareBefore)} in ${monthYear(patients.monthBefore)}.`],
      steps: ['Check that the menu shows both prices with tax.', 'Ask at check-in whether the person has a patient card.', 'Count patient visits each month.'],
      path: '/missouri-market-data#market-consumers',
    },
  ];
}

function gameDays({ groups, games }: Inputs): Move[] {
  const offer = groups.ticketOffers[0];
  const ahead = (games ?? []).filter((game) => game.isGame);
  if (offer === undefined || ahead.length < 2) return [];
  return [
    {
      id: 'game-days',
      title: `Put ${offer.name} in front of the next ${count(ahead.length)} home games`,
      does: `${offer.name} already gives ${offer.gives.replace(/^./, (letter) => letter.toLowerCase())} to anyone with a ticket. Say so the day before each game and the day after.`,
      why: [`${count(ahead.length)} home games from ${longDate(ahead[0]!.onDate)} to ${longDate(ahead.at(-1)!.onDate)}. The first is ${ahead[0]!.title}.`, 'The website says to ask at the counter for details, so people have to know about it already.'],
      steps: ['Write down the rules for the offer: which tickets, how many days, one each.', ...ahead.slice(0, 3).map((game) => `Post it for ${game.label}.`), OPEN_TO_ALL, 'Count the tickets shown at the register.'],
      path: '/customer-groups',
    },
  ];
}

function moveMorningOffer({ found, traffic }: Inputs): Move[] {
  const offer = found.offers.find((each) => minutesOf(each.endsAt) <= 12 * 60 && each.days.length === 7);
  if (offer === undefined) return [];
  const rows = traffic?.counter?.rows ?? [];
  const week = Array.from({ length: 7 }, (_unused, day) => carsOn(rows, day));
  const between = (from: number, to: number): number => sumOf(week.map((cars) => sumOf(cars.slice(from, to)))) / 7;
  const startsAt = minutesOf(offer.startsAt) / 60;
  const hours = Math.ceil(minutesOf(offer.endsAt) / 60) - startsAt;
  const [morning, evening] = [between(startsAt, startsAt + hours), between(16, 16 + hours)];
  return [
    {
      id: 'move-offer',
      title: `Run ${offer.name} from 4 to ${timeOf((16 + hours) * 60)} on some days`,
      does: `${offer.name} gives ${offer.gives} from ${timeOf(startsAt * 60)} to ${endOf(offer)} every day. Move it to late afternoon on two or three days, and keep the morning on the rest for people 65 and older.`,
      why: ['Younger adults start to arrive around 4 PM. Baby boomers buy the most in the morning.', ...(morning > 0 ? [`Highway 40 carries ${count(Math.round(evening))} cars in those hours against ${count(Math.round(morning))} in the morning ones.`] : [])],
      steps: [CHOOSE_DAY, 'Set the offer in the register for the new hours.', OPEN_TO_ALL, 'Compare sales in both time slots for four weeks.'],
      path: '/hi-pointe#deals',
    },
  ];
}

function strongFlower({ groups, found }: Inputs): Move[] {
  const share = (store: { flowers: number; flowersAt25: number }): number => store.flowersAt25 / store.flowers;
  const own = groups.standing.find((store) => store.isHiPointe);
  const others = groups.standing.filter((store) => !store.isHiPointe && store.flowers > 0);
  if (own === undefined || own.flowers === 0 || others.length === 0 || (found.buying !== null && found.buying.thc.share < found.buying.thc.state)) return [];
  const above = others.filter((store) => share(store) > share(own));
  if (above.length < others.length / 2) return [];
  const shares = above.map((store) => Math.round(share(store) * 100));
  return [
    {
      id: 'strong-flower',
      title: 'Bring in more flower at 25% THC or higher',
      does: `${Math.round(share(own) * 100)}% of Hi-Pointe’s flower is at 25% THC or higher. At ${above.length} of the ${others.length} closest competitors with THC listed it is ${Math.min(...shares)}% to ${Math.max(...shares)}%.`,
      why: ['33% of men, and 33% of consumers 55 and older, say the THC level is the most useful thing to know when they choose. For women it is 26%.'],
      steps: ['Ask each grower for its next harvests that test at 25% or higher.', 'Mark those jars on the shelf and the menu.', 'Compare how fast they sell with the rest of the flower.'],
      path: '/menus',
    },
  ];
}

function forEveryone(input: Inputs): Move[] {
  const products = sumOf(Object.values(shelfOf(input)));
  const { figures } = input.groups;
  return [
    {
      id: 'instead-of-alcohol',
      title: 'Offer something for a night out without alcohol',
      does: 'Set up one place in the store, and one page online, with low-dose edibles and single pre-rolls. Keep drinks to the ones that sell. Push it on Friday and Saturday.',
      why: ['52% of adults 21 to 34 have bought cannabis or THC products in place of alcohol, and 22% do so regularly.', `Friday and Saturday bring in ${figures.fridayShare! + figures.saturdayShare!}% of a week’s sales.`],
      steps: ['Choose 8 to 12 products.', 'Set them out by the door on Fridays.', 'Match the days to events in Forest Park and at the stadiums.'],
      path: '/st-louis-events',
    },
    {
      id: 'second-visit',
      title: 'Give first-time customers a reason to come back',
      does: 'Hand every new customer an offer for a second visit within 30 days, and sign them up for rewards at the register.',
      why: [`${figures.neverReturn}% of first-time customers never come back to the same dispensary.`, '59.7% of rewards members buy again, against 24.1% of everyone else.'],
      steps: ['Write the second-visit offer.', OPEN_TO_ALL, 'Set it in the register with a 30-day limit.', 'Count how many come back.'],
      path: '/customer-groups',
    },
    {
      id: 'short-list',
      title: 'Make choosing easier',
      does: `Hi-Pointe lists ${count(products)} products. Put 10 picks at the top of the menu and on one shelf, grouped by what a person wants from it and by price.`,
      why: ['49% of shoppers feel overwhelmed by too many products.', '60% want to look on their own before staff help, and 76% say what a budtender tells them changes what they buy.'],
      steps: ['Have the team name 10 products to stand behind.', 'Print the list and put it on the menu page.', 'Change it every two weeks.'],
      path: '/menus',
    },
    {
      id: 'choose-helper',
      title: 'Ask how each person wants to shop',
      does: 'At check-in, ask whether they want help or want to look alone, and who they would like help from.',
      why: ['Women are less likely than men to feel comfortable in a dispensary, and 35% prefer to be helped by a woman.', 'The choice belongs to the customer. Shifts are not set by sex.'],
      steps: ['Write the check-in question.', 'Practice it with the team.', 'Read the next month of reviews for what people say about service.'],
      path: '/competitors/reviews',
    },
    {
      id: 'order-ahead',
      title: 'Move more orders online',
      does: 'Put “order ahead” first on the website, the Google listing and every text.',
      why: [`An online order is ${money(figures.onlineOrderDollars!)} on average, against ${money(figures.walkInOrderDollars!)} for a walk-in. Part of that gap is that people with larger orders are the ones who order online.`, 'Men prefer to shop alone, by a wide margin over women.'],
      steps: ['Place an order on a phone and note every step that is slow.', 'Fix those first.', 'Count the share of orders placed online each week.'],
      path: '/competitors/reviews',
    },
  ];
}

export function findingsFor(findings: TargetFinding[], group: GroupKey, topic: TargetFinding['topic']): TargetFinding[] {
  const [from, to] = yearsOf(group);
  const matches = (finding: TargetFinding): boolean => finding.topic === topic && (finding.sex === 'any' || finding.sex === group.sex) && finding.ageFrom < to && finding.ageTo > from;
  const special = (finding: TargetFinding): number => Number(finding.sex !== 'any') + Number(finding.ageFrom > 21 || finding.ageTo < 120);
  return findings.filter(matches).sort((a, b) => special(b) - special(a));
}

export function findingFor(findings: TargetFinding[], group: GroupKey, topic: TargetFinding['topic']): TargetFinding | undefined {
  const [from, to] = yearsOf(group);
  const found = findingsFor(findings, group, topic);
  return found.find((finding) => finding.ageFrom <= from && finding.ageTo >= to) ?? found[0];
}

export const everydayMoves = (input: Inputs): Move[] => [...moveMorningOffer(input), ...gameDays(input), ...strongFlower(input), ...patientPrices(input), ...forEveryone(input)];

export interface RankedTarget {
  group: GroupKey;
  consumers: number;
  spent: number;
  elsewhere: number;
  near: number;
  topZips: Array<{ zip: string; near: number; consumers: number }>;
  mix: ByCategory;
}

const TOP_ZIPS = 5;

export function rankTargets(zips: ZipDemand[], spots: Record<string, HomeSpot[]>): RankedTarget[] {
  const nearShare = (zip: ZipDemand): number => {
    const mine = spots[zip.zip.zip] ?? [];
    return mine.filter((spot) => spot.farther <= NEARBY).length / Math.max(1, mine.length);
  };
  return TARGET_GROUPS.map((group): RankedTarget => {
    const mix = byCategory((category) => sumOf(zips.map((zip) => zip.spend[group.id]![category])));
    const rows = zips.map((zip) => ({ zip: zip.zip.zip, consumers: zip.consumers[group.id]! * nearShare(zip), near: spentIn(zip, [group.id]) * nearShare(zip) }));
    return {
      group,
      consumers: sumOf(zips.map((zip) => zip.consumers[group.id]!)),
      spent: totalOf(mix),
      elsewhere: sumOf(zips.map((zip) => elsewhereIn(zip, [group.id]))),
      near: sumOf(rows.map((row) => row.near)),
      topZips: rows.sort((a, b) => b.near - a.near).slice(0, TOP_ZIPS),
      mix: byCategory((category) => mix[category] / totalOf(mix)),
    };
  }).sort((a, b) => b.near - a.near);
}
