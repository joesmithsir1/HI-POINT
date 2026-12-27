import type { CalendarItem, CityEvent, NewsItem, NewsReport, ProjectSummary, Team } from '../../src/shared/api';
import { isLongRun } from './city-events';
import { addDays, clockLabel } from './dates';
import { gameTime, gameTitle, nextHomeGame, upcoming } from './teams';

const EACH = 3;
const STORIES = 5;
const WEEK_DAYS = 7;
const A_DAY = 2;

export interface Ahead {
  key: string;
  onDate: string;
  title: string;
  detail: string;
}

export function gamesAhead(teams: Team[], today: string): Ahead[] {
  return teams
    .flatMap((team) => {
      const game = nextHomeGame(team, today);
      return game === null ? [] : [{ key: `game:${team.name}`, onDate: game.onDate, title: gameTitle(team, game), detail: gameTime(game) }];
    })
    .sort((a, b) => a.onDate.localeCompare(b.onDate))
    .slice(0, EACH);
}

export function eventsAhead(events: CityEvent[], today: string): Ahead[] {
  return events
    .filter((event) => event.nearStore && !isLongRun(event) && event.startsOn >= today)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn) || a.name.localeCompare(b.name))
    .slice(0, EACH)
    .map((event) => ({ key: event.key, onDate: event.startsOn, title: event.name, detail: event.place }));
}

export function soonest(games: Ahead[], events: Ahead[]): Ahead[] {
  return [...games, ...events].sort((a, b) => a.onDate.localeCompare(b.onDate)).slice(0, EACH);
}

export interface WeekThing extends Ahead {
  kind: 'calendar' | 'game' | 'event';
}

export interface WeekDay {
  onDate: string;
  things: WeekThing[];
  more: number;
}

export function weekAhead(teams: Team[], events: CityEvent[], calendar: CalendarItem[], today: string): WeekDay[] {
  const mine = calendar
    .filter((item) => item.doneAt === null)
    .sort((a, b) => (a.atTime ?? '').localeCompare(b.atTime ?? ''))
    .map((item): WeekThing => ({ key: `calendar:${item.id}`, kind: 'calendar', onDate: item.onDate, title: item.title, detail: item.atTime === null ? 'Your calendar' : clockLabel(item.atTime) }));
  const games = teams.flatMap((team) =>
    upcoming(team, today)
      .filter((game) => game.home)
      .map((game): WeekThing => ({ key: `game:${team.key}:${game.onDate}`, kind: 'game', onDate: game.onDate, title: `${team.name} vs. ${game.opponent}`, detail: game.atTime === null ? 'Home game' : clockLabel(game.atTime) })),
  );
  const near = events
    .filter((event) => event.nearStore && !isLongRun(event) && event.endsOn >= today)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((event): WeekThing => ({ key: event.key, kind: 'event', onDate: event.startsOn < today ? today : event.startsOn, title: event.name, detail: event.place }));
  const all = [...mine, ...games, ...near];
  return Array.from({ length: WEEK_DAYS }, (_unused, index): WeekDay => {
    const onDate = addDays(today, index);
    const things = all.filter((thing) => thing.onDate === onDate);
    return { onDate, things: things.slice(0, A_DAY), more: Math.max(0, things.length - A_DAY) };
  });
}

export function recentProjects(projects: ProjectSummary[]): ProjectSummary[] {
  return projects
    .filter((project) => !project.archived)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, EACH);
}

export function newestStories(report: NewsReport): NewsItem[] {
  const newest = (a: NewsItem, b: NewsItem): number => b.publishedAt - a.publishedAt;
  const local = report.missouri.slice(0, 1);
  const others = [...report.missouri.slice(1), ...report.national].sort(newest).slice(0, STORIES - local.length);
  return [...local, ...others].sort(newest);
}
