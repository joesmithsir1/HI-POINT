import type { BestTargetsData, CustomerGroups, PriceLine, ScheduledOffer, TargetFinding, Traffic } from '../../src/shared/api';
import { spanOf } from '../../src/shared/store-hours';
import { MIDDLE, milesBetween, pullOfPrice, shareOf, sharesFrom, spentIn, TARGET_GROUPS, TESTED, type Assumptions, type GroupKey, type ZipDemand } from './best-targets';
import { byCategory, dollars, GROUP_CATEGORIES, PRODUCT_NOUN, roughly, sumOf, totalOf, type ByCategory, type GroupCategory } from './customer-groups';
import { count } from './format';
import { longDate, monthYear } from './dates';
import { carsOn, timeOf, type Occasion } from './open-hours';
import { CHOOSE_DAY, OPEN_TO_ALL } from './target-groups';

export const LATE_HOUR = 20;
const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const BAND_YEARS: Record<string, [number, number]> = { '21 to 34': [21, 34], '35 to 54': [35, 54], '55 to 64': [55, 64], '65 and older': [65, 120] };

export const yearsOf = (group: GroupKey): [number, number] => BAND_YEARS[group.band.label]!;

export interface Inputs {
  zips: ZipDemand[];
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
  gain: Record<string, number> | null;
  low: number;
  high: number;
  keep: number | null;
  lines: PricedLine[];
  fits: string[];
  path: string;
  free?: boolean;
}

export interface PricedLine extends PriceLine {
  paid: number;
  cut: number;
  weight: number;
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

export function pricedLines(groups: CustomerGroups, found: BestTargetsData): PricedLine[] {
  return found.lines.flatMap((line) => {
    const paid = line.listPrice * (1 - standingDiscount(groups, line.formWeight));
    const cut = 1 - line.lowestPrice / paid;
    const own = found.ownProducts[line.category] ?? 0;
    return cut < 0.01 || own === 0 ? [] : [{ ...line, paid, cut, weight: Math.max(1, line.products) / own }];
  });
}

const perGroup = (read: (group: GroupKey) => number): Record<string, number> => Object.fromEntries(TARGET_GROUPS.map((group) => [group.id, read(group)]));
export const totalGain = (gain: Record<string, number>): number => sumOf(Object.values(gain));

function priceGain(zips: ZipDemand[], category: GroupCategory, lines: PricedLine[], at: Assumptions): { gain: Record<string, number>; now: number } {
  const gain = perGroup(() => 0);
  let now = 0;
  const weight = sumOf(lines.map((line) => line.weight));
  const pulls = lines.map((line) => pullOfPrice(line.cut, at.priceResponse));
  for (const zip of zips) {
    const share = sharesFrom(zip, at);
    const base = share();
    const more = sumOf(lines.map((line, each) => line.weight * (share(pulls[each]) - base)));
    for (const { id } of TARGET_GROUPS) {
      gain[id] = gain[id]! + zip.spend[id]![category] * more;
      now += zip.spend[id]![category] * base * weight;
    }
  }
  return { gain, now };
}

export function keepNeeded(sales: number, added: number, cut: number): number {
  const after = sales + added;
  return (after * cut) / (after - sales * (1 - cut));
}

function matchPrices(input: Inputs, category: GroupCategory, all: PricedLine[]): Move[] {
  const lines = all.filter((line) => line.category === category);
  if (lines.length === 0) return [];
  const { gain, now } = priceGain(input.zips, category, lines, MIDDLE);
  const tested = TESTED.map((at) => totalGain(priceGain(input.zips, category, lines, at).gain));
  const weight = sumOf(lines.map((line) => line.weight));
  const cut = sumOf(lines.map((line) => line.cut * line.weight)) / weight;
  const keep = keepNeeded(now, totalGain(gain), cut);
  const shown = [...lines].sort((a, b) => b.cut * b.weight - a.cut * a.weight);
  const name = PRODUCT_NOUN[category];
  const widest = [...lines].sort((a, b) => b.cut - a.cut)[0]!;
  const discounted = lines.some((line) => line.paid !== line.listPrice);
  return [
    {
      id: `match-${category.toLowerCase()}`,
      title: `Match the lowest nearby price on ${count(lines.length)} ${name} ${lines.length === 1 ? 'price' : 'prices'}`,
      does: `Bring ${lines.length === 1 ? 'this shelf price' : 'these shelf prices'} down to the lowest price a nearby competitor lists for the same brand, form and weight.`,
      why: [
        `The widest gap is ${widest.brand} ${lowerForm(widest.formWeight)}: ${money(widest.paid)} at Hi-Pointe and ${money(widest.lowestPrice)} at ${widest.lowestAt.replaceAll('; ', ' and ')}.`,
        `They cover about ${Math.round(weight * 100)}% of the ${name} products Hi-Pointe lists.`,
        ...(discounted ? ['Hi-Pointe’s standing discounts on 7 grams, 14 grams and an ounce are already taken off its prices here.'] : []),
      ],
      steps: [`Check ${lines.length === 1 ? 'this price' : `these ${count(lines.length)} prices`} against today’s menus.`, 'Compare the cost of each product with the new price.', 'Change the shelf prices at the register and online.', 'Count units sold for the two weeks before and the two weeks after.'],
      gain,
      low: Math.min(...tested),
      high: Math.max(...tested),
      keep,
      lines: shown,
      fits: TARGET_GROUPS.map((group) => group.id),
      path: '/competitors',
    },
  ];
}

export const money = (value: number): string => `$${value.toFixed(2).replace(/\.00$/, '')}`;
export const lowerForm = (form: string): string => form.replace(/^./, (letter) => letter.toLowerCase()).replace(/, (Not stated|[A-Z])/g, (part) => (part === ', Not stated' ? '' : part.toLowerCase()));

export function lateNights(hours: string[]): number[] {
  return hours.flatMap((text, day) => {
    const span = spanOf(text);
    return span !== null && span !== 'closed' && span.closes <= LATE_HOUR * 60 ? [day] : [];
  });
}

function lateGain(input: Inputs, nights: number[], at: Assumptions): Record<string, number> {
  const { figures } = input.groups;
  const open = nights.map((day) => ({
    day,
    rivals: input.found.rivalHours.filter((rival) => {
      const span = spanOf(rival.hours[day] ?? '');
      return span !== null && span !== 'closed' && span.closes >= (LATE_HOUR + 1) * 60;
    }),
  }));
  const gain = perGroup(() => 0);
  for (const zip of input.zips) {
    const base = shareOf(zip, at);
    const place: [number, number] = [zip.zip.labelLongitude, zip.zip.labelLatitude];
    const more = sumOf(
      open.map(({ day, rivals }) => {
        const then = shareOf({ ours: zip.ours, strength: zip.strength, others: rivals.map((rival) => milesBetween(place, [rival.longitude, rival.latitude])) }, at);
        return (figures[`${DAY_KEYS[day]}Share`]! / 100) * (figures.eveningHourShare! / 100) * Math.max(0, then - base);
      }),
    );
    for (const { id } of TARGET_GROUPS) gain[id] = gain[id]! + totalOf(zip.spend[id]!) * more;
  }
  return gain;
}

export function dayRange(days: number[]): string {
  const from = days.find((day) => !days.includes((day + 6) % 7));
  if (from === undefined) return 'every day';
  const straight = days.every((_day, each) => days.includes((from + each) % 7));
  return straight && days.length > 2 ? `${DAY_NAMES[from]} to ${DAY_NAMES[(from + days.length - 1) % 7]}` : days.map((day) => DAY_NAMES[day]).join(', ').replace(/, ([^,]*)$/, ' and $1');
}

function stayOpen(input: Inputs): Move[] {
  const hours = input.groups.standing.find((store) => store.isHiPointe)?.hours ?? null;
  const nights = hours === null ? [] : lateNights(hours);
  if (nights.length === 0) return [];
  const gain = lateGain(input, nights, MIDDLE);
  const tested = TESTED.map((at) => totalGain(lateGain(input, nights, at)));
  const later = input.groups.standing.filter((store) => !store.isHiPointe && store.hours !== null && nights.every((day) => {
    const span = spanOf(store.hours![day] ?? '');
    return span !== null && span !== 'closed' && span.closes >= (LATE_HOUR + 1) * 60;
  }));
  return [
    {
      id: 'stay-open',
      title: `Stay open until 9 PM, ${dayRange(nights)}`,
      does: `Hi-Pointe closes by 8 PM ${nights.length === 7 ? 'every night' : `on these ${nights.length} nights`}. Add the hour from 8 to 9 PM.`,
      why: [
        `${input.groups.figures.eveningHourShare}% of a day’s sales are made from 8 to 9 PM in five western states.`,
        later.length === 0 ? 'None of the closest competitors is open for all of that hour on those nights.' : `Of the closest competitors, ${later.map((store) => store.store).join(' and ')} ${later.length === 1 ? 'is' : 'are'} open for it. The rest close before 9 PM.`,
        'Only sales Hi-Pointe would not get at another hour are counted.',
      ],
      steps: ['Check the hours the city and the lease allow.', 'Work out the cost of the added hour, with two people on the floor.', 'Run it for eight weeks.', 'Compare sales from 8 to 9 PM with that cost each week.', 'Change the hours on Google, the website and the door.'],
      gain,
      low: Math.min(...tested),
      high: Math.max(...tested),
      keep: null,
      lines: [],
      fits: TARGET_GROUPS.map((group) => group.id),
      path: '/customer-groups',
    },
  ];
}

const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const endOf = (offer: ScheduledOffer): string => timeOf(Math.ceil(minutesOf(offer.endsAt) / 60) * 60);
const younger = (group: GroupKey): boolean => yearsOf(group)[1] <= 54;

const unsized = { gain: null, low: 0, high: 0, keep: null, lines: [] };
const idsWhere = (keeps: (group: GroupKey) => boolean): string[] => TARGET_GROUPS.filter(keeps).map((group) => group.id);

const ALL_IDS = TARGET_GROUPS.map((group) => group.id);
const percent = (value: number): string => `${Math.round(value * 100)}%`;
const shelfOf = ({ groups, found }: Inputs): Record<string, number> => ({ ...found.ownProducts, Flower: groups.standing.find((store) => store.isHiPointe)?.strains ?? found.ownProducts.Flower ?? 0 });

function showPrices({ groups, found }: Inputs): Move[] {
  const widest = found.lines
    .map((line) => ({ ...line, off: standingDiscount(groups, line.formWeight) }))
    .filter((line) => line.off > 0)
    .sort((a, b) => b.listPrice - b.lowestPrice - (a.listPrice - a.lowestPrice))[0];
  if (widest === undefined) return [];
  const paid = widest.listPrice * (1 - widest.off);
  const { buying, priceComplaint } = found;
  return [
    {
      ...unsized,
      id: 'show-prices',
      title: 'Show the flower price after the discount',
      does: `The menu lists ${widest.brand} ${lowerForm(widest.formWeight)} at ${money(widest.listPrice)}. With Hi-Pointe’s ${percent(widest.off)} off it is ${money(paid)}, and the lowest nearby is ${money(widest.lowestPrice)}.`,
      why: [...(priceComplaint === '' ? [] : [priceComplaint]), ...(buying === null ? [] : [`Price affects what ${percent(buying.price.share)} of District ${buying.district} consumers buy, and ${percent(buying.price.state)} statewide. It is a survey, and the study says to read district answers with caution.`])],
      steps: ['Ring up one ounce and check that the discount comes off the listed price.', 'Show the price after the discount on every menu the store lists on.', 'Read the next month of reviews for what people say about price.'],
      fits: ALL_IDS,
      path: '/menus',
      free: true,
    },
  ];
}

function leadStrains({ found }: Inputs): Move[] {
  const { buying, onlyHere } = found;
  if (onlyHere === 0) return [];
  return [
    {
      ...unsized,
      id: 'lead-strains',
      title: `Lead with the ${count(onlyHere)} ${onlyHere === 1 ? 'strain' : 'strains'} no nearby store has`,
      does: 'Put them first on the menu, at the front of the case and in ads.',
      why: ['There is no lower price nearby to match.', ...(buying === null ? [] : [`The strain affects what ${percent(buying.strain.share)} of District ${buying.district} consumers buy, and ${percent(buying.strain.state)} statewide.`])],
      steps: ['Choose the first 10 with the team.', 'Write one line about each that a budtender can say.', 'Change the list when another store brings one in.', 'Compare units sold for four weeks before and after.'],
      fits: ALL_IDS,
      path: '/menus',
      free: true,
    },
  ];
}

function patientPrices({ found }: Inputs): Move[] {
  const { patients } = found;
  if (patients === null) return [];
  const rate = (value: number): string => `${(value * 100).toFixed(1)}%`;
  return [
    {
      ...unsized,
      id: 'patient-prices',
      title: 'Show patients their price',
      does: `Medical patients pay ${rate(patients.patientTax)} tax at Hi-Pointe. Adult-use customers pay ${rate(patients.adultUseTax)}. Put both prices, with tax, on the menu.`,
      why: [`A patient spends about ${dollars(patients.patient)} a month in Missouri, and an adult-use consumer about ${dollars(patients.adultUse)}.`, `It is a small group and getting smaller. Medical was ${percent(patients.share)} of state sales in ${monthYear(patients.month)} and ${percent(patients.shareBefore)} in ${monthYear(patients.monthBefore)}.`],
      steps: ['Check that the menu shows both prices with tax.', 'Ask at check-in whether the person has a patient card.', 'Count patient visits each month.'],
      fits: ALL_IDS,
      path: '/missouri-market-data#consumers',
    },
  ];
}

function gameDays({ groups, games }: Inputs): Move[] {
  const offer = groups.ticketOffers[0];
  const ahead = (games ?? []).filter((game) => game.isGame);
  if (offer === undefined || ahead.length < 2) return [];
  return [
    {
      ...unsized,
      id: 'game-days',
      title: `Put ${offer.name} in front of the next ${count(ahead.length)} home games`,
      does: `${offer.name} already gives ${offer.gives.replace(/^./, (letter) => letter.toLowerCase())} to anyone with a ticket. Say so the day before each game and the day after.`,
      why: [`${count(ahead.length)} home games from ${longDate(ahead[0]!.onDate)} to ${longDate(ahead.at(-1)!.onDate)}. The first is ${ahead[0]!.title}.`, 'The website says to ask at the counter for details, so people have to know about it already.'],
      steps: ['Write down the rules for the offer: which tickets, how many days, one each.', ...ahead.slice(0, 3).map((game) => `Post it for ${game.label}.`), OPEN_TO_ALL, 'Count the tickets shown at the register.'],
      fits: ALL_IDS,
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
      ...unsized,
      id: 'move-offer',
      title: `Run ${offer.name} from 4 to ${timeOf((16 + hours) * 60)} on some days`,
      does: `${offer.name} gives ${offer.gives} from ${timeOf(startsAt * 60)} to ${endOf(offer)} every day. Move it to late afternoon on two or three days, and keep the morning on the rest for people 65 and older.`,
      why: ['Younger adults start to arrive around 4 PM. Baby boomers buy the most in the morning.', ...(morning > 0 ? [`Highway 40 carries ${count(Math.round(evening))} cars in those hours against ${count(Math.round(morning))} in the morning ones.`] : [])],
      steps: [CHOOSE_DAY, 'Set the offer in the register for the new hours.', OPEN_TO_ALL, 'Compare sales in both time slots for four weeks.'],
      fits: idsWhere(younger),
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
      ...unsized,
      id: 'strong-flower',
      title: 'Bring in more flower at 25% THC or higher',
      does: `${Math.round(share(own) * 100)}% of Hi-Pointe’s flower is at 25% THC or higher. At ${above.length} of the ${others.length} closest competitors with THC listed it is ${Math.min(...shares)}% to ${Math.max(...shares)}%.`,
      why: ['33% of men, and 33% of consumers 55 and older, say the THC level is the most useful thing to know when they choose. For women it is 26%.'],
      steps: ['Ask each grower for its next harvests that test at 25% or higher.', 'Mark those jars on the shelf and the menu.', 'Compare how fast they sell with the rest of the flower.'],
      fits: idsWhere((group) => group.sex === 'men' || yearsOf(group)[0] >= 55),
      path: '/menus',
    },
  ];
}

export function rangeGaps(groups: CustomerGroups, own: Record<string, number>): Array<{ category: GroupCategory; own: number; least: number; most: number }> {
  return GROUP_CATEGORIES.flatMap((category) => {
    const counts = groups.rivals.filter((rival) => rival.category === category && rival.products > 0).map((rival) => rival.products);
    const mine = own[category] ?? 0;
    return counts.length > 0 && counts.every((each) => each > mine * 1.5) ? [{ category, own: mine, least: Math.min(...counts), most: Math.max(...counts) }] : [];
  });
}

const SHORT = 1.25;

function widenRange(input: Inputs): Move[] {
  const { groups, zips } = input;
  const shelf = shelfOf(input);
  const area = byCategoryAcross(zips);
  const spentOn = (category: GroupCategory): number => sumOf(Object.values(area).map((mix) => mix[category])) / sumOf(Object.values(area).map(totalOf));
  const short = rangeGaps(groups, shelf).filter(({ category, own }) => (own / sumOf(Object.values(shelf))) * SHORT < spentOn(category));
  return short.map(({ category, own, least, most }) => {
    const spent = byCategoryAcross(zips);
    const name = category === 'Pre-Rolls' ? 'pre-rolls' : category.toLowerCase();
    return {
      ...unsized,
      id: `widen-${category.toLowerCase()}`,
      title: `Carry more ${name}`,
      does: `Hi-Pointe lists ${count(own)} ${name}. The closest competitors list ${count(least)} to ${count(most)}.`,
      why: [`People in the area spend about ${dollars(sumOf(Object.values(spent).map((mix) => mix[category])))} a month on ${name}. ${bestAt(spent, category)}`],
      steps: [`List the ${name} the closest competitors carry that Hi-Pointe does not.`, 'Ask for the ones that sell fastest first.', 'Take off the slowest sellers in the same space.'],
      fits: leaning(spent, category),
      path: '/competitors',
    };
  });
}

const byCategoryAcross = (zips: ZipDemand[]): Record<string, ByCategory> => Object.fromEntries(TARGET_GROUPS.map(({ id }) => [id, byCategory((category) => sumOf(zips.map((zip) => zip.spend[id]![category])))]));
const partOf = (mix: ByCategory, category: GroupCategory): number => mix[category] / totalOf(mix);

function leaning(spent: Record<string, ByCategory>, category: GroupCategory): string[] {
  const all = sumOf(Object.values(spent).map((mix) => mix[category])) / sumOf(Object.values(spent).map(totalOf));
  return idsWhere((group) => partOf(spent[group.id]!, category) >= all);
}

function bestAt(spent: Record<string, ByCategory>, category: GroupCategory): string {
  const top = [...TARGET_GROUPS].sort((a, b) => partOf(spent[b.id]!, category) - partOf(spent[a.id]!, category))[0]!;
  return `${top.name} put the largest part of their money there, ${Math.round(partOf(spent[top.id]!, category) * 100)}%.`;
}

function forEveryone(input: Inputs): Move[] {
  const products = sumOf(Object.values(shelfOf(input)));
  const { figures } = input.groups;
  return [
    {
      ...unsized,
      id: 'instead-of-alcohol',
      title: 'Offer something for a night out without alcohol',
      does: 'Set up one place in the store, and one page online, with low-dose edibles and single pre-rolls. Keep drinks to the ones that sell. Push it on Friday and Saturday.',
      why: ['52% of adults 21 to 34 have bought cannabis or THC products in place of alcohol, and 22% do so regularly.', `Friday and Saturday bring in ${figures.fridayShare! + figures.saturdayShare!}% of a week’s sales.`],
      steps: ['Choose 8 to 12 products.', 'Set them out by the door on Fridays.', 'Match the days to events in Forest Park and at the stadiums.'],
      fits: idsWhere((group) => yearsOf(group)[1] <= 34),
      path: '/st-louis-events',
    },
    {
      ...unsized,
      id: 'second-visit',
      title: 'Give first-time customers a reason to come back',
      does: 'Hand every new customer an offer for a second visit within 30 days, and sign them up for rewards at the register.',
      why: [`${figures.neverReturn}% of first-time customers never come back to the same dispensary.`, '59.7% of rewards members buy again, against 24.1% of everyone else.'],
      steps: ['Write the second-visit offer.', OPEN_TO_ALL, 'Set it in the register with a 30-day limit.', 'Count how many come back.'],
      fits: idsWhere(() => true),
      path: '/customer-groups',
    },
    {
      ...unsized,
      id: 'short-list',
      title: 'Make choosing easier',
      does: `Hi-Pointe lists ${count(products)} products. Put 10 picks at the top of the menu and on one shelf, grouped by what a person wants from it and by price.`,
      why: ['49% of shoppers feel overwhelmed by too many products.', '60% want to look on their own before staff help, and 76% say what a budtender tells them changes what they buy.'],
      steps: ['Have the team name 10 products to stand behind.', 'Print the list and put it on the menu page.', 'Change it every two weeks.'],
      fits: idsWhere((group) => group.sex === 'women' || yearsOf(group)[0] >= 55),
      path: '/menus',
    },
    {
      ...unsized,
      id: 'choose-helper',
      title: 'Ask how each person wants to shop',
      does: 'At check-in, ask whether they want help or want to look alone, and who they would like help from.',
      why: ['Women are less likely than men to feel comfortable in a dispensary, and 35% prefer to be helped by a woman.', 'The choice belongs to the customer. Shifts are not set by sex.'],
      steps: ['Write the check-in question.', 'Practice it with the team.', 'Read the next month of reviews for what people say about service.'],
      fits: idsWhere((group) => group.sex === 'women'),
      path: '/competitors/reviews',
    },
    {
      ...unsized,
      id: 'order-ahead',
      title: 'Move more orders online',
      does: 'Put “order ahead” first on the website, the Google listing and every text.',
      why: [`An online order is ${money(figures.onlineOrderDollars!)} on average, against ${money(figures.walkInOrderDollars!)} for a walk-in. Part of that gap is that people with larger orders are the ones who order online.`, 'Men prefer to shop alone, by a wide margin over women.'],
      steps: ['Place an order on a phone and note every step that is slow.', 'Fix those first.', 'Count the share of orders placed online each week.'],
      fits: idsWhere((group) => younger(group) && group.sex === 'men'),
      path: '/competitors/reviews',
    },
  ];
}

export interface RankedTarget {
  group: GroupKey;
  consumers: number;
  spent: number;
  elsewhere: number;
  gain: number;
  topZips: Array<{ zip: string; gain: number; consumers: number }>;
  mix: ByCategory;
}

export interface BestPlan {
  targets: RankedTarget[];
  leaders: RankedTarget[];
  moves: Move[];
  gain: number;
  low: number;
  high: number;
  sales: number;
  steady: number;
  zips: number;
}

const CLOSE = 0.9;

export function bestPlan(input: Inputs): BestPlan {
  const { zips, groups, found } = input;
  const lines = pricedLines(groups, found);
  const sized = [...GROUP_CATEGORIES.flatMap((category) => matchPrices(input, category, lines)), ...stayOpen(input)].sort((a, b) => totalGain(b.gain!) - totalGain(a.gain!));
  const moves = [...showPrices(input), ...leadStrains(input), ...sized, ...moveMorningOffer(input), ...gameDays(input), ...strongFlower(input), ...widenRange(input), ...patientPrices(input), ...forEveryone(input)];
  const spent = byCategoryAcross(zips);
  const gainOf = (id: string): number => sumOf(sized.map((move) => move.gain![id]!));
  const targets = TARGET_GROUPS.map(
    (group): RankedTarget => ({
      group,
      consumers: sumOf(zips.map((zip) => zip.consumers[group.id]!)),
      spent: totalOf(spent[group.id]!),
      elsewhere: sumOf(zips.map((zip) => spentIn(zip, [group.id]) * (1 - shareOf(zip, MIDDLE)))),
      gain: gainOf(group.id),
      topZips: topZips(zips, group.id),
      mix: byCategory((category) => partOf(spent[group.id]!, category)),
    }),
  ).sort((a, b) => b.gain - a.gain);
  const leaders = targets.filter((target) => target.gain >= targets[0]!.gain * CLOSE);
  const firsts = TESTED.map((at) => leaderAt(input, lines, at));
  return {
    targets,
    leaders,
    moves,
    gain: sumOf(sized.map((move) => totalGain(move.gain!))),
    low: sumOf(sized.map((move) => move.low)),
    high: sumOf(sized.map((move) => move.high)),
    sales: sumOf(zips.map((zip) => spentIn(zip, TARGET_GROUPS.map((group) => group.id)) * shareOf(zip, MIDDLE))),
    steady: firsts.filter((id) => leaders.some((target) => target.group.id === id)).length,
    zips: zips.length,
  };
}

function topZips(zips: ZipDemand[], id: string): RankedTarget['topZips'] {
  const pull = pullOfPrice(0.1, MIDDLE.priceResponse);
  return zips
    .map((zip) => ({ zip: zip.zip.zip, consumers: zip.consumers[id]!, gain: spentIn(zip, [id]) * (shareOf(zip, MIDDLE, pull) - shareOf(zip, MIDDLE)) }))
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 5);
}

function leaderAt(input: Inputs, lines: PricedLine[], at: Assumptions): string {
  const parts = GROUP_CATEGORIES.map((category) => priceGain(input.zips, category, lines.filter((line) => line.category === category), at).gain);
  const hours = input.groups.standing.find((store) => store.isHiPointe)?.hours ?? null;
  if (hours !== null) parts.push(lateGain(input, lateNights(hours), at));
  return [...TARGET_GROUPS].sort((a, b) => sumOf(parts.map((part) => part[b.id]!)) - sumOf(parts.map((part) => part[a.id]!)))[0]!.id;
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

export const movesFor = (moves: Move[], id: string): Move[] => moves.filter((move) => move.fits.includes(id)).sort((a, b) => Number(b.free ?? false) - Number(a.free ?? false) || (b.gain?.[id] ?? 0) - (a.gain?.[id] ?? 0) || a.fits.length - b.fits.length);

export const leadersText = (plan: Pick<BestPlan, 'leaders'>): string => plan.leaders.map((target) => target.group.name.toLowerCase()).join(' and ').replace(/^./, (letter) => letter.toUpperCase());

export function planProject(plan: BestPlan, moves: Move[]): { kind: 'project'; eventDate: string; title: string; goal: string; sections: Array<{ heading: string; body: string }>; tasks: string[] } {
  const sized = moves.filter((move) => move.gain !== null);
  return {
    kind: 'project',
    eventDate: '',
    title: 'Best targets plan',
    goal: `${leadersText(plan)} first. ${sized.length === 0 ? '' : `About ${roughly(sumOf(sized.map((move) => totalGain(move.gain!))))} a month in added sales, estimated.`}`.trim(),
    sections: [
      { heading: 'Who it is for', body: plan.leaders.map((target) => `${target.group.name}: ${count(Math.round(target.consumers / 100) * 100)} consumers spend about ${dollars(target.spent)} a month. ${Math.round((target.elsewhere / target.spent) * 100)}% of it goes to other dispensaries. Most to gain in ${target.topZips.slice(0, 3).map((zip) => zip.zip).join(', ')}.`).join('\n') },
      ...moves.map((move) => ({
        heading: move.title,
        body: [move.does, ...move.why, ...(move.gain === null ? [] : [`About ${roughly(totalGain(move.gain))} a month in added sales, estimated. ${roughly(move.low)} to ${roughly(move.high)} across the versions tested.`]), ...move.lines.map((line) => `${line.brand}, ${lowerForm(line.formWeight)}: ${money(line.paid)} to ${money(line.lowestPrice)} (${line.lowestAt.replaceAll('; ', ', ')})`), ...move.steps.map((step, each) => `${each + 1}. ${step}`)].join('\n'),
      })),
    ],
    tasks: moves.map((move) => move.title),
  };
}
