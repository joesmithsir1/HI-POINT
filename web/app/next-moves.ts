import { spanOf } from '../../src/shared/store-hours';
import type { MenuFit, ProjectSummary } from '../../src/shared/api';
import { homeOf, joined, NOUN, storesText, verdicts, worstFirst, type CategoryVerdict } from './menu-fit';
import type { NewProject } from './projects-store';
import { dayRange, lateNights } from './target-moves';

const SHOWN = 3;

export interface NextMove {
  id: string;
  title: string;
  why: string;
  path: string;
  notes: string[];
  tasks: string[];
}

const upper = (text: string): string => text.replace(/^./, (letter) => letter.toUpperCase());

const TASKS: Record<Exclude<CategoryVerdict['kind'], 'fine'>, (verdict: CategoryVerdict) => string[]> = {
  more: ({ category, lines }) => [...lines.map((line) => `Get a price list for ${line.what} ${NOUN[category]}`), 'Choose the first ones to bring in', 'Count units sold after four weeks'],
  fewer: ({ category }) => [`List units sold in the past 60 days for all ${NOUN[category]}`, 'Mark the slowest sellers of each type at each price', 'Keep what no nearby store has', 'Stop reordering the rest'],
  entry: ({ category, lines }) => [`Find two or three ${NOUN[category]} to sell at ${lines[0]?.there ?? 'a lower price'}`, 'Put them first in the category', 'Count units sold after four weeks'],
  price: ({ lines }) => [...lines.map((line) => `Check the cost of ${line.what}: ${line.here} here, ${line.there}`), 'Change the prices at the register and online', 'Compare units sold for two weeks before and after'],
};

function menuMove(verdict: CategoryVerdict): NextMove {
  return {
    id: `${verdict.kind}-${verdict.category.toLowerCase()}`,
    title: upper(verdict.does),
    why: verdict.why,
    path: '/menus',
    notes: [...verdict.lines.map((line) => `${line.what}. ${verdict.heads[1]}: ${line.here}. ${verdict.heads[2]}: ${line.there}`), verdict.note],
    tasks: verdict.kind === 'fine' ? [] : TASKS[verdict.kind](verdict),
  };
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
      title: `Try later hours, ${dayRange(nights)}`,
      why: `Hi-Pointe closes by 8 PM on ${nights.length === 1 ? 'that night' : `those ${nights.length} nights`}. ${upper(names)} ${later.length === 1 ? 'stays' : 'stay'} open later.`,
      path: '/competitors',
      notes: [],
      tasks: ['Check the hours the city and the lease allow', 'Work out what an added hour costs', 'Run it for eight weeks', 'Compare sales after 8 PM with the cost each week', 'Change the hours on Google, the website and the door'],
    },
  ];
}

export function nextMoves(fit: MenuFit): NextMove[] {
  const worst = worstFirst(verdicts(fit));
  const stock = worst.filter((verdict) => verdict.kind !== 'price');
  const prices = worst.filter((verdict) => verdict.kind === 'price');
  const first = [...stock.slice(0, 1), ...prices.slice(0, 1)];
  return [...first.map(menuMove), ...hoursMove(fit), ...worst.filter((verdict) => !first.includes(verdict)).map(menuMove)];
}

export interface OpenMove {
  move: NextMove;
  project: ProjectSummary | null;
}

export function openMoves(moves: NextMove[], projects: ProjectSummary[]): OpenMove[] {
  return moves
    .map((move) => ({ move, mine: projects.filter((project) => project.title === move.title) }))
    .filter(({ mine }) => mine.length === 0 || mine.some((project) => !project.archived))
    .slice(0, SHOWN)
    .map(({ move, mine }) => ({ move, project: mine.find((project) => !project.archived) ?? null }));
}

export function moveProject(move: NextMove): NewProject {
  const body = [move.why, ...move.notes].filter((line) => line !== '').join('\n');
  return { kind: 'project', eventDate: '', title: move.title, goal: move.why, sections: [{ heading: 'Why', body }], tasks: move.tasks };
}

export const movesText = (open: OpenMove[]): string => joined(open.map(({ move }, each) => (each === 0 ? move.title : move.title.replace(/^./, (letter) => letter.toLowerCase()))));
