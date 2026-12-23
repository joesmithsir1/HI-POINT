import { LIMITS, type CustomerGroups, type GroupAnswer, type GroupOffer, type RivalCategory, type UseRate, type ZipArea } from '../../src/shared/api';
import { AGE_BANDS, ROUTES, type AgeBand, type BandKey, type Route } from '../../src/shared/consumers';
import { adultsIn, byCategory, dollars, generationParts, GROUP_CATEGORIES, leansOf, PRODUCT_NOUN, sumOf, totalOf, whole, type ByCategory, type GroupCategory, type LocalGroup } from './customer-groups';
import { bandUse, rounded, type BandUse } from './demographics/consumers';
import { longDate } from './dates';
import { count } from './format';
import type { Occasion } from './open-hours';

export type Sex = 'women' | 'men';
export type Who = 'all' | Sex | 'new';
export type AgePick = 'all' | BandKey;

export const SEXES: Sex[] = ['women', 'men'];
export const WHO_CHOICES: Array<{ id: Who; label: string }> = [
  { id: 'all', label: 'Everyone' },
  { id: 'women', label: 'Women' },
  { id: 'men', label: 'Men' },
  { id: 'new', label: 'New to cannabis' },
];

const FIT_ROUNDS = 60;
const RATE_LABEL: Record<Sex, string> = { women: 'Women', men: 'Men' };

export function sexParts(groups: CustomerGroups, rates: UseRate[], band: AgeBand): Record<Sex, number> | null {
  const weight = (sex: Sex): number => adultsIn(groups, band, (entry) => entry[sex]) * (rates.find((rate) => rate.kind === 'sex' && rate.label === RATE_LABEL[sex])?.currentUse ?? 0);
  const women = weight('women');
  const men = weight('men');
  return women === 0 || men === 0 ? null : { women: women / (women + men), men: men / (women + men) };
}

export function sexUses(groups: CustomerGroups, rates: UseRate[], sex: 'all' | Sex): BandUse[] {
  const uses = bandUse(rates);
  if (sex === 'all') return uses;
  const rateOf = (which: Sex): UseRate | undefined => rates.find((rate) => rate.kind === 'sex' && rate.label === RATE_LABEL[which]);
  const [women, men] = [rateOf('women'), rateOf('men')];
  if (women === undefined || men === undefined) return [];
  const adjusted: BandUse[] = [];
  for (const use of uses) {
    const parts = sexParts(groups, rates, use.band);
    if (parts === null) return [];
    const scaled = (all: number, read: (rate: UseRate) => number): number => Math.min(100, (all * read(sex === 'women' ? women : men)) / (parts.women * read(women) + parts.men * read(men)));
    adjusted.push({
      ...use,
      part: parts[sex],
      daily: scaled(use.daily, (rate) => rate.dailyUse / rate.currentUse),
      routes: Object.fromEntries(ROUTES.map((route) => [route, scaled(use.routes[route], (rate) => rate[route])])) as Record<Route, number>,
    });
  }
  return adjusted;
}

export interface SexCell {
  consumers: number;
  monthly: number;
  spend: ByCategory;
}

export interface SexRow {
  band: AgeBand;
  women: SexCell;
  men: SexCell;
}

export const answersFor = (groups: CustomerGroups, who: GroupAnswer['who'], topic: string): GroupAnswer[] => groups.answers.filter((entry) => entry.who === who && entry.topic === topic);

function mixOf(groups: CustomerGroups, sex: Sex): ByCategory {
  const published = answersFor(groups, sex, 'mix');
  return byCategory((category) => published.find((entry) => entry.answer === category)?.share ?? 0);
}

export function sexRows(groups: CustomerGroups, rates: UseRate[], locals: LocalGroup[]): SexRow[] {
  const mixes: Record<Sex, ByCategory> = { women: mixOf(groups, 'women'), men: mixOf(groups, 'men') };
  const rows: SexRow[] = [];
  for (const local of locals) {
    const parts = sexParts(groups, rates, local.band);
    const generations = generationParts(groups, local.band);
    const national = sumOf(generations.map((part) => part.dollars));
    if (parts === null || national === 0) return [];
    const women = sumOf(generations.map((part) => (part.dollars * part.generation.womenShare) / part.generation.spendingShare)) / national;
    const money: Record<Sex, number> = { women: local.monthly * women, men: local.monthly * (1 - women) };
    const cells: Record<Sex, ByCategory> = { women: byCategory((category) => money.women * mixes.women[category]), men: byCategory((category) => money.men * mixes.men[category]) };
    for (let round = 0; round < FIT_ROUNDS; round += 1) {
      for (const category of GROUP_CATEGORIES) {
        const now = cells.women[category] + cells.men[category];
        if (now > 0) for (const sex of SEXES) cells[sex][category] *= local.spend[category] / now;
      }
      for (const sex of SEXES) {
        const now = totalOf(cells[sex]);
        if (now > 0) for (const category of GROUP_CATEGORIES) cells[sex][category] *= money[sex] / now;
      }
    }
    const cellOf = (sex: Sex): SexCell => ({ consumers: local.consumers * parts[sex], monthly: money[sex], spend: cells[sex] });
    rows.push({ band: local.band, women: cellOf('women'), men: cellOf('men') });
  }
  return rows;
}

export interface Target {
  who: 'all' | Sex;
  band: AgeBand | null;
  name: string;
  words: string;
  consumers: number;
  consumerShare: number;
  monthly: number;
  monthlyShare: number;
  perConsumer: number;
  spend: ByCategory;
  mix: ByCategory;
  daily: number;
  routes: Record<Route, number>;
}

export function targetName(who: 'all' | Sex, band: AgeBand | null): string {
  const ages = band === null ? '' : band.label;
  if (who === 'all') return band === null ? 'All consumers' : `Ages ${ages}`;
  return `${RATE_LABEL[who]}${band === null ? '' : ` aged ${ages}`}`;
}

export function targetWords(who: 'all' | Sex, band: AgeBand | null): string {
  return `${who === 'all' ? 'consumers' : who}${band === null ? '' : ` aged ${band.label}`}`;
}

export function targetOf(groups: CustomerGroups, rates: UseRate[], rows: SexRow[], who: 'all' | Sex, age: AgePick): Target | null {
  const band = AGE_BANDS.find((candidate) => candidate.key === age) ?? null;
  const uses = sexUses(groups, rates, who);
  const sexes = who === 'all' ? SEXES : [who];
  const chosen = rows.filter((row) => band === null || row.band.key === band.key);
  const cells = chosen.flatMap((row) => sexes.map((sex) => row[sex]));
  const everybody = rows.flatMap((row) => SEXES.map((sex) => row[sex]));
  const consumers = sumOf(cells.map((cell) => cell.consumers));
  const monthly = sumOf(cells.map((cell) => cell.monthly));
  if (consumers === 0 || monthly === 0 || uses.length === 0) return null;
  const spend = byCategory((category) => sumOf(cells.map((cell) => cell.spend[category])));
  const weighted = (read: (use: BandUse) => number): number =>
    sumOf(chosen.map((row) => sumOf(sexes.map((sex) => row[sex].consumers)) * read(uses.find((use) => use.band.key === row.band.key)!))) / consumers;
  return {
    who,
    band,
    name: targetName(who, band),
    words: targetWords(who, band),
    consumers,
    consumerShare: consumers / sumOf(everybody.map((cell) => cell.consumers)),
    monthly,
    monthlyShare: monthly / sumOf(everybody.map((cell) => cell.monthly)),
    perConsumer: monthly / consumers,
    spend,
    mix: byCategory((category) => spend[category] / monthly),
    daily: weighted((use) => use.daily),
    routes: Object.fromEntries(ROUTES.map((route) => [route, weighted((use) => use.routes[route])])) as Record<Route, number>,
  };
}

export function categoriesFor(target: Target, all: ByCategory): GroupCategory[] {
  const leaning = leansOf(target.mix, all).map((lean) => lean.category);
  const bySpend = [...GROUP_CATEGORIES].sort((a, b) => target.mix[b] - target.mix[a]);
  return [...leaning, ...bySpend.filter((category) => !leaning.includes(category))];
}

export function offersForTarget(offers: GroupOffer[], categories: GroupCategory[], band: AgeBand | null): GroupOffer[] {
  const found = offers.filter((offer) => (offer.matches === 'age' ? band !== null && offer.value === band.label : categories.includes(offer.value as GroupCategory)));
  return found.filter((offer, index) => found.findIndex((other) => other.name === offer.name) === index);
}

export const rivalsIn = (rivals: RivalCategory[], category: GroupCategory): RivalCategory[] => rivals.filter((rival) => rival.category === category);

export const DISCOUNTS = [0, 10, 15, 20, 25, 30];
export const WINS = [1, 2, 5, 10];

export interface Worth {
  people: number;
  shelf: number;
  given: number;
  sales: number;
}

export interface Plan {
  id: string;
  title: string;
  offer: (discount: number, onDate?: string) => string;
  why: string[];
  categories: GroupCategory[];
  people: number;
  each: number;
  discounted: number;
  basis: string;
  period: string;
  running: GroupOffer[];
  steps: string[];
}

export function worthOf(plan: Pick<Plan, 'people' | 'each' | 'discounted'>, win: number, discount: number): Worth {
  const people = (plan.people * win) / 100;
  const shelf = people * plan.each;
  const given = (people * plan.discounted * discount) / 100;
  return { people, shelf, given, sales: shelf - given };
}

const PRODUCT_NAMES: Record<GroupCategory, string> = { Flower: 'flower', Vape: 'vapes', 'Pre-Rolls': 'pre-rolls', Concentrates: 'concentrates', Edibles: 'edibles' };

const ROUTE_OF: Record<GroupCategory, Route> = { Flower: 'smoke', Vape: 'vape', 'Pre-Rolls': 'smoke', Concentrates: 'dab', Edibles: 'eat' };
const ROUTE_WORDS: Record<Route, string> = { smoke: 'smoke cannabis', vape: 'vape it', dab: 'dab it', eat: 'eat it' };

const lower = (category: GroupCategory): string => category.toLowerCase();
const off = (discount: number): string => (discount === 0 ? 'at the shelf price' : `${discount}% off`);

export const CHOOSE_DAY = 'Choose the day of the week, the hours and the end date.';
export const OPEN_TO_ALL = 'Give the price to every customer. Aim the advertising, not the discount.';
export const FIRST_VISIT_CHECK = 'Test the first-visit discount at the register and online. Google reviews of Hi-Pointe and its competitors name one that did not apply as a common complaint.';
export const CLAIM_RULE = 'Check that no ad says or suggests cannabis treats or cures anything. 19 CSR 100-1.100(5)(B)2.';
export const RECORD_RULE = 'Record every discounted or free product in the track and trace system. 19 CSR 100-1.180(2)(D)2.F.';

export function plansFor(groups: CustomerGroups, target: Target, all: ByCategory, zips: string[]): Plan[] {
  const [first, second] = categoriesFor(target, all) as [GroupCategory, GroupCategory];
  const visit = target.who === 'all' ? null : { dollars: groups.figures[`${target.who}VisitDollars`]!, items: groups.figures[`${target.who}VisitItems`]! };
  const choices = target.who === 'women' ? answersFor(groups, 'women', 'choice') : [];
  const reasons = target.who === 'women' ? answersFor(groups, 'women', 'reason') : target.who === 'all' && target.band === null ? answersFor(groups, 'all', 'reason') : [];
  const spends = (category: GroupCategory): string => {
    const times = all[category] === 0 ? 0 : target.mix[category] / all[category];
    const against = target.who === 'all' && target.band === null ? '' : Math.abs(times - 1) < 0.05 ? ', about the same as all consumers here' : `, against ${whole(all[category])} for all consumers here`;
    return `${category}: ${whole(target.mix[category])} of what they spend${against}. An estimated ${dollars(target.perConsumer * target.mix[category])} a month each.`;
  };
  const usesIt = (category: GroupCategory): string => `${Math.round(target.routes[ROUTE_OF[category]])}% of ${target.words} ${ROUTE_WORDS[ROUTE_OF[category]]}.`;
  const place = `Put the ads first in zip codes ${zips.join(', ')}, where the most of them live.`;
  const price = choices.find((entry) => entry.answer === 'Price');
  const effects = choices.find((entry) => entry.answer === 'A detailed description of the effects');
  const monthly = (categories: GroupCategory[]): Pick<Plan, 'people' | 'each' | 'discounted' | 'basis' | 'period'> => {
    const each = target.perConsumer * sumOf(categories.map((category) => target.mix[category]));
    return { people: target.consumers, each, discounted: each, basis: `bought their ${categories.map((category) => PRODUCT_NAMES[category]).join(' and ')} at Hi-Pointe`, period: 'a month' };
  };
  const plans: Plan[] = [
    {
      id: 'category',
      title: `${first} for ${target.words}`,
      offer: (discount, onDate) => `${first} ${off(discount)}, on every ${PRODUCT_NOUN[first]} product, ${onDate === undefined ? 'one day a week' : `on ${longDate(onDate)}`}.`,
      why: [spends(first), usesIt(first), ...(price === undefined ? [] : [`${price.share}% of women who use cannabis say price decides between two products.`])],
      categories: [first],
      ...monthly([first]),
      running: offersForTarget(groups.offers, [first], target.band),
      steps: [CHOOSE_DAY, place, OPEN_TO_ALL, CLAIM_RULE, RECORD_RULE],
    },
    {
      id: 'pair',
      title: `${first} and ${lower(second)} together`,
      offer: (discount) => `Buy one ${PRODUCT_NOUN[first]} product and one ${PRODUCT_NOUN[second]} product in the same visit, and both are ${off(discount)}.`,
      why: [spends(first), spends(second), ...(visit === null ? [] : [`${target.who === 'women' ? 'Women' : 'Men'} buy ${visit.items.toFixed(1)} items and spend $${visit.dollars.toFixed(2)} a visit nationally.`])],
      categories: [first, second],
      ...monthly([first, second]),
      running: offersForTarget(groups.offers, [first, second], null),
      steps: ['Choose which products count toward the pair.', 'Put the two products next to each other in the store and on the online menu.', place, OPEN_TO_ALL, RECORD_RULE],
    },
  ];
  if (effects !== undefined || reasons.length > 0) {
    const [top, next] = reasons;
    plans.push({
      id: 'effects',
      title: 'A shelf arranged by how a product feels',
      offer: (discount) => `One shelf and one online menu page that describe the effects of each product in plain words${discount === 0 ? '. No discount.' : `, with everything on it ${discount}% off for the first two weeks.`}`,
      why: [
        ...(top === undefined || next === undefined ? [] : [`${top.share}% use it ${lowerFirst(top.answer)} and ${next.share}% ${lowerFirst(next.answer)}.`]),
        ...(effects === undefined ? [] : [`${effects.share}% of women who use cannabis choose by a detailed description of the effects, second only to price.`]),
        spends(first),
      ],
      categories: [first, second],
      ...monthly([first, second]),
      running: [],
      steps: ['Choose 12 to 20 products for the shelf.', 'Write a description of each one with the budtenders. Describe the feeling, never a health benefit.', CLAIM_RULE, 'Add the page to the online menu.', place],
    });
  }
  return plans;
}

export const lowerFirst = (words: string): string => words.replace(/^./, (letter) => letter.toLowerCase());

export interface NewConsumers {
  adults: number;
  wouldTry: number;
  firstUse: number;
  womenShare: number;
  olderShare: number;
}

export function newConsumers(groups: CustomerGroups, zips: ZipArea[]): NewConsumers {
  const { figures } = groups;
  const adults = sumOf(zips.map((zip) => zip.adults21Plus));
  return {
    adults,
    wouldTry: (adults * figures.wouldTry!) / 100,
    firstUse: (adults * figures.firstUseShare!) / 100,
    womenShare: figures.firstUseWomen! / (figures.firstUseWomen! + figures.firstUseMen!),
    olderShare: figures.firstUse26AndOlder! / (figures.firstUse26AndOlder! + figures.firstUse21To25!),
  };
}

export function newPlans(groups: CustomerGroups, found: NewConsumers, zips: string[]): Plan[] {
  const { figures } = groups;
  const firstVisit = groups.firstVisitOffers;
  const wanted = answersFor(groups, 'new', 'first-product')[0]!;
  const place = `Put the ads first in zip codes ${zips.join(', ')}, where the most adults live.`;
  const starts = [
    `${wanted.share}% of adults who do not use cannabis say they would try edibles first. ${answersFor(groups, 'new', 'first-product').find((entry) => entry.answer === 'Something to smoke')!.share}% say something to smoke.`,
    `An estimated ${rounded(found.wouldTry)} adults here have never tried it and would consider it.`,
  ];
  return [
    {
      id: 'starter',
      title: 'A starter shelf for a first purchase',
      offer: (discount) => `A small shelf and an online menu page called First Time, with low-dose edibles and single pre-rolls ${off(discount)} on a first visit.`,
      why: [...starts, `New consumers are ${figures.newByReputation}% more likely than experienced ones to choose by the reputation of the brand, and ${figures.newByClinician}% more likely to choose by a recommendation from a health professional.`],
      categories: ['Edibles', 'Pre-Rolls'],
      people: found.wouldTry,
      each: figures.oneVisitDollars!,
      discounted: figures.oneVisitDollars!,
      basis: 'came in for a first purchase',
      period: 'on first visits',
      running: firstVisit,
      steps: [FIRST_VISIT_CHECK, 'Choose 8 to 12 products from brands people already know.', 'Print a card for each one with the dose in one piece and how long it takes to feel.', 'Choose one budtender on every shift to greet first-time customers.', place, CLAIM_RULE],
    },
    {
      id: 'come-back',
      title: 'A reason to come back a second time',
      offer: (discount) => `At the end of a first visit, hand over a card for the second one: ${discount === 0 ? 'triple points, with no discount' : `${discount}% off`} within 30 days.`,
      why: [
        `${figures.neverReturn}% of first-time customers do not return to the same store within six months.`,
        `A customer who returns spends $${figures.returningDollars} in those six months. One who does not spends $${figures.oneVisitDollars}.`,
        `With a discount on the first visit, ${figures.returnWithDiscount}% return. Without one, ${figures.returnWithoutDiscount}%.`,
      ],
      categories: [],
      people: found.wouldTry,
      each: (figures.returningDollars! * figures.returnWithDiscount!) / 100,
      discounted: (figures.oneVisitDollars! * figures.returnWithDiscount!) / 100,
      basis: `came in once, and ${figures.returnWithDiscount}% of those came back`,
      period: 'in six months',
      running: firstVisit,
      steps: [FIRST_VISIT_CHECK, 'Choose what the second visit gives and when it ends.', 'Print the card, or send it by text to customers who agree to messages.', 'Count how many first visits lead to a second within 30 days.', RECORD_RULE],
    },
  ];
}

export function projectFrom(plan: Plan, about: { name: string; place: string; homes: string; rivals: RivalCategory[]; ticketOffers: GroupOffer[]; worth: Worth; discount: number; win: number; occasion?: Occasion | undefined }): { kind: 'event' | 'project'; eventDate: string; title: string; goal: string; sections: Array<{ heading: string; body: string }>; tasks: string[] } {
  const onSale = about.rivals.filter((rival) => rival.onPromotion > 0);
  const occasion = about.occasion;
  const offer = plan.offer(about.discount, occasion?.onDate);
  const running = occasion?.isGame === true ? [...plan.running, ...about.ticketOffers.filter((offer) => plan.running.every((given) => given.name !== offer.name))] : plan.running;
  return {
    kind: occasion === undefined ? 'project' : 'event',
    eventDate: occasion?.onDate ?? '',
    title: occasion === undefined ? plan.title : `${plan.title}: ${occasion.title}`.slice(0, LIMITS.projectTitle),
    goal: offer,
    sections: [
      ...(occasion === undefined ? [] : [{ heading: 'The date', body: occasion.text }]),
      { heading: 'Who it is for', body: `${about.name}, ${about.place}. ${about.homes}` },
      { heading: 'What to offer', body: offer },
      { heading: 'Why it fits them', body: plan.why.join('\n') },
      ...(plan.categories.length === 0
        ? []
        : [
            {
              heading: 'What competitors have on promotion',
              body:
                onSale.length === 0
                  ? 'No competitor has these products on promotion now.'
                  : onSale.map((rival) => `${rival.store}: ${count(rival.onPromotion)} of ${count(rival.products)} ${PRODUCT_NOUN[rival.category as GroupCategory]} products${rival.deepest === 0 ? ', in bundles only' : `, up to ${rival.deepest}% off one item`}.`).join('\n'),
            },
          ]),
      ...(running.length === 0 ? [] : [{ heading: 'What Hi-Pointe already gives', body: running.map((offer) => `${offer.name}: ${offer.gives}. ${offer.who}.`).join('\n') }]),
      {
        heading: 'What it could bring',
        body: `If ${about.win}% of them, about ${count(Math.round(about.worth.people))} people, ${plan.basis}: ${dollars(about.worth.shelf)} ${plan.period} at shelf prices, less ${dollars(about.worth.given)} in discounts, is ${dollars(about.worth.sales)} before tax.`,
      },
    ],
    tasks: occasion === undefined ? plan.steps : [`Set the hours the offer runs on ${longDate(occasion.onDate)}.`, ...plan.steps.filter((step) => step !== CHOOSE_DAY)],
  };
}
