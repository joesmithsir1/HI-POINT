import type { CalendarItem, Deadline, ProjectSummary } from '../../src/shared/api';

export type AlertStage = 'overdue' | 'today' | 'tomorrow' | 'two-days' | 'five-days' | 'two-weeks' | 'one-month' | 'three-months';

export interface EventAlert {
  key: string;
  title: string;
  onDate: string;
  atTime: string | null;
  days: number;
  stage: AlertStage;
  project: boolean;
  deadline: Deadline['kind'] | null;
  projectId: number | null;
  projectTitle: string;
}

export const ALERT_DAYS = 92;

const STAGES: Array<[number, AlertStage, string]> = [
  [0, 'today', 'Today'],
  [1, 'tomorrow', 'Tomorrow'],
  [2, 'two-days', 'In 2 days'],
  [5, 'five-days', 'Within 5 days'],
  [14, 'two-weeks', 'Within 2 weeks'],
  [31, 'one-month', 'Within 1 month'],
  [ALERT_DAYS, 'three-months', 'Within 3 months'],
];

export function daysBetween(from: string, to: string): number {
  const day = (iso: string): number => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return Math.round((day(to) - day(from)) / 86_400_000);
}

export function stageOf(days: number): AlertStage | null {
  if (days < 0) return null;
  return STAGES.find(([limit]) => days <= limit)?.[1] ?? null;
}

export function stageLabel(stage: AlertStage): string {
  return stage === 'overdue' ? 'Late' : STAGES.find((entry) => entry[1] === stage)![2];
}

export function awayText(days: number): string {
  if (days < 0) return `${-days} ${days === -1 ? 'day' : 'days'} late`;
  return days <= 2 ? '' : `${days} days away`;
}

export function upcomingAlerts(calendar: CalendarItem[], projects: ProjectSummary[], today: string, deadlines: Deadline[] = []): EventAlert[] {
  const none = { deadline: null, projectId: null, projectTitle: '' };
  const dated: Array<Omit<EventAlert, 'days' | 'stage'>> = [
    ...calendar
      .filter((item) => item.kind === 'event' && item.doneAt === null)
      .map((item) => ({ ...none, key: `calendar:${item.id}`, title: item.title, onDate: item.onDate, atTime: item.atTime, project: false })),
    ...projects
      .filter((project) => project.kind === 'event' && !project.archived && project.eventDate !== '')
      .map((project) => ({ ...none, key: `project:${project.id}`, title: project.title, onDate: project.eventDate, atTime: null, project: true, projectId: project.id })),
    ...deadlines.map((deadline) => ({
      key: `${deadline.kind}:${deadline.id}`,
      title: deadline.title,
      onDate: deadline.onDate,
      atTime: null,
      project: false,
      deadline: deadline.kind,
      projectId: deadline.projectId,
      projectTitle: deadline.projectTitle,
    })),
  ];
  const alerts: EventAlert[] = [];
  for (const entry of dated) {
    const days = daysBetween(today, entry.onDate);
    const stage = days < 0 && entry.deadline !== null ? 'overdue' : stageOf(days);
    if (stage !== null) alerts.push({ ...entry, days, stage });
  }
  return alerts.sort((a, b) => a.days - b.days || (a.atTime ?? '').localeCompare(b.atTime ?? '') || a.title.localeCompare(b.title));
}
