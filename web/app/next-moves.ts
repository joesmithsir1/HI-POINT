import { spanOf } from '../../src/shared/store-hours';
import type { MenuFit, ProjectSummary } from '../../src/shared/api';
import { count } from './format';
import { homeOf, NOUN, storesText, verdicts, worstFirst, type CategoryVerdict } from './menu-fit';
import type { NewProject } from './projects-store';
import { dayRange, lateNights, money, type Move } from './target-moves';
import { newBrand } from './what-sells';

export type Rank = 'free' | 'return' | 'buy' | 'trim' | 'hours' | 'more';

export const RANKS: Array<{ id: Rank; label: string }> = [
  { id: 'free', label: 'Costs nothing' },
  { id: 'return', label: 'Brings people back' },
  { id: 'buy', label: 'What to buy' },
  { id: 'trim', label: 'What to stop buying' },
  { id: 'hours', label: 'Costs staff hours' },
  { id: 'more', label: 'Worth trying' },
];

export interface NextMove {
  id: string;
  rank: Rank;
  title: string;
  why: string;
  path: string;
  notes: string[];
  tasks: string[];
}

const upper = (text: string): string => text.replace(/^./, (letter) => letter.toUpperCase());

const TASKS: Record<Exclude<CategoryVerdict['kind'], 'fine' | 'price'>, (verdict: CategoryVerdict) => string[]> = {
  show: () => ['Ring up one ounce and check that the discount comes off the listed price', 'Show the price after the discount on every ounce, half ounce and quarter ounce', 'Put the ounces at $150 or less first on the menu', 'Do the same on every menu the store lists on', 'Read the next month of reviews for what people say about price'],
  swap: ({ category, lines }) => [`List units sold in the past 60 days for all ${NOUN[category]}`, ...lines.map((line) => `Ask whether ${line.what} sells ${NOUN[category]} to Hi-Pointe, and at what price`), 'Bring one in for each slow seller you take out', 'Count units sold after four weeks'],
  more: ({ category, lines }) => [...lines.map((line) => `Get a price list for ${line.what} ${NOUN[category]}`), 'Choose the first ones to bring in', 'Count units sold after four weeks'],
  fewer: ({ category }) => [`List units sold in the past 60 days for all ${NOUN[category]}`, 'Mark the slowest sellers of each type at each price', 'Keep what no nearby store has', 'Stop reordering the rest'],
  entry: ({ category, lines }) => [`Find two or three ${NOUN[category]} to sell at ${lines[0]?.there ?? 'a lower price'}`, 'Put them first in the category', 'Count units sold after four weeks'],
};

const RANK_OF: Record<Exclude<CategoryVerdict['kind'], 'fine' | 'price'>, Rank> = { show: 'free', swap: 'buy', more: 'buy', entry: 'buy', fewer: 'trim' };

function menuMove(verdict: CategoryVerdict): NextMove[] {
  if (verdict.kind === 'fine' || verdict.kind === 'price') return [];
  return [
    {
      id: `${verdict.kind}-${verdict.category.toLowerCase()}`,
      rank: RANK_OF[verdict.kind],
      title: upper(verdict.does),
      why: verdict.why,
      path: '/menus',
      notes: [...verdict.lines.map((line) => `${line.what}. ${verdict.heads[1]}: ${line.here}. ${verdict.heads[2]}: ${line.there}`), verdict.note],
      tasks: TASKS[verdict.kind](verdict),
    },
  ];
}

function leadMove(fit: MenuFit): NextMove[] {
  const strains = fit.onlyHere;
  if (strains.length === 0) return [];
  const { buying } = fit;
  const wants = buying === null ? '' : ` ${Math.round(buying.strain.share * 100)}% of District ${buying.district} consumers say the strain affects what they buy.`;
  return [
    {
      id: 'lead-strains',
      rank: 'free',
      title: `Lead with the ${count(strains.length)} ${strains.length === 1 ? 'strain' : 'strains'} no nearby store has`,
      why: `Customers cannot get ${strains.length === 1 ? 'it' : 'them'} at a nearby store at any price.${wants}`,
      path: '/menus',
      notes: [strains.join(', ')],
      tasks: ['Choose the first 10 with the team', 'Put them at the top of the menu and at the front of the case', 'Write one line about each that a budtender can say', 'Change the list when another store brings one in', 'Compare units sold for four weeks before and after'],
    },
  ];
}

function brandMove(fit: MenuFit): NextMove[] {
  const found = newBrand(fit);
  if (found === null) return [];
  const { brand, sellers, stores } = found;
  const names = fit.stores.map((store) => store.name);
  return [
    {
      id: 'price-brand',
      rank: 'buy',
      title: `Get a price list from ${brand}`,
      why: `${brand} makes ${count(sellers.length)} of Missouri’s ${count(fit.best.length)} best-selling products. ${upper(storesText(fit.stores.filter((store) => stores.includes(store.id)).map((store) => store.name), names))} ${stores.length === 1 ? 'carries' : 'carry'} the brand. Hi-Pointe does not.`,
      path: '/menus',
      notes: sellers.map((row) => `${row.category}, number ${row.rank}: ${[row.product, row.size].filter((part) => part !== '').join(', ')}${row.paid === 0 ? '' : `, ${money(row.paid)} on average`}`),
      tasks: ['Ask for the wholesale price list and the smallest order', 'Work out what Hi-Pointe keeps at the price people pay', 'Pick three to try and take three slow sellers out', 'Count units sold after four weeks'],
    },
  ];
}

function hoursMove(fit: MenuFit): NextMove[] {
  const home = homeOf(fit);
  const nights = home?.hours == null ? [] : lateNights(home.hours);
  const later = fit.stores.filter(
    (store) =>
      !store.isHiPointe &&
      store.hours !== null &&
      nights.every((day) => {
        const [span, own] = [spanOf(store.hours![day] ?? ''), spanOf(home!.hours![day] ?? '')];
        return span !== null && span !== 'closed' && own !== null && (own === 'closed' || span.closes > own.closes);
      }),
  );
  if (nights.length === 0 || later.length === 0) return [];
  const names = storesText(later.map((store) => store.name), fit.stores.map((store) => store.name));
  return [
    {
      id: 'later-hours',
      rank: 'hours',
      title: `Try later hours, ${dayRange(nights)}`,
      why: `Hi-Pointe closes by 8 PM on ${nights.length === 1 ? 'that night' : `those ${nights.length} nights`}. ${upper(names)} ${later.length === 1 ? 'stays' : 'stay'} open later.`,
      path: '/competitors',
      notes: [],
      tasks: ['Check the hours the city and the lease allow', 'Work out what an added hour costs', 'Run it for eight weeks', 'Compare sales after 8 PM with the cost each week', 'Change the hours on Google, the website and the door'],
    },
  ];
}

const EVERYDAY_RANKS: Record<string, Rank> = { 'second-visit': 'return', 'game-days': 'return', 'strong-flower': 'buy', 'short-list': 'free' };

export function nextMoves(fit: MenuFit, everyday: Move[]): NextMove[] {
  const moves = [
    ...worstFirst(verdicts(fit)).flatMap(menuMove),
    ...brandMove(fit),
    ...leadMove(fit),
    ...hoursMove(fit),
    ...everyday.map((move): NextMove => ({ id: move.id, rank: EVERYDAY_RANKS[move.id] ?? 'more', title: move.title, why: move.does, path: move.path, notes: move.why, tasks: move.steps })),
  ];
  const first = (move: NextMove): number => Number(!['price-brand', 'second-visit'].includes(move.id));
  return RANKS.flatMap((rank) => moves.filter((move) => move.rank === rank.id).sort((a, b) => first(a) - first(b)));
}

export interface OpenMove {
  move: NextMove;
  project: ProjectSummary | null;
}

export function openMoves(moves: NextMove[], projects: ProjectSummary[]): OpenMove[] {
  return moves
    .map((move) => ({ move, mine: projects.filter((project) => project.title === move.title) }))
    .filter(({ mine }) => mine.length === 0 || mine.some((project) => !project.archived))
    .map(({ move, mine }) => ({ move, project: mine.find((project) => !project.archived) ?? null }));
}

export function moveProject(move: NextMove): NewProject {
  const body = [move.why, ...move.notes].filter((line) => line !== '').join('\n');
  return { kind: 'project', eventDate: '', title: move.title, goal: move.why, sections: [{ heading: 'Why', body }], tasks: move.tasks };
}
