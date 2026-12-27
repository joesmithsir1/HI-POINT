import type { CityEvent, NewsItem, NewsReport, ProjectSummary, Team } from '../../src/shared/api';
import { isLongRun } from './city-events';
import { gameTime, gameTitle, nextHomeGame } from './teams';

const EACH = 3;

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

export function recentProjects(projects: ProjectSummary[]): ProjectSummary[] {
  return projects
    .filter((project) => !project.archived)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, EACH);
}

export function newestStories(report: NewsReport): NewsItem[] {
  const newest = (a: NewsItem, b: NewsItem): number => b.publishedAt - a.publishedAt;
  const local = report.missouri.slice(0, 1);
  const others = [...report.missouri.slice(1), ...report.national].sort(newest).slice(0, EACH - local.length);
  return [...local, ...others].sort(newest);
}
