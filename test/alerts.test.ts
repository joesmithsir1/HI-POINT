import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { CalendarItem, ProjectSummary } from '../src/shared/api';
import { ALERT_DAYS, awayText, daysBetween, stageLabel, stageOf, upcomingAlerts } from '../web/app/alerts';

const TODAY = '2026-12-20';

function calendarItem(id: number, onDate: string, change: Partial<CalendarItem> = {}): CalendarItem {
  return { id, kind: 'event', title: `Item ${id}`, onDate, atTime: null, note: '', createdAt: 1, doneAt: null, copiedFrom: '', ...change };
}

function project(id: number, eventDate: string, change: Partial<ProjectSummary> = {}): ProjectSummary {
  return {
    id,
    kind: 'event',
    title: `Project ${id}`,
    goal: '',
    stage: 'brainstorm',
    eventDate,
    ownerName: 'Name of gm',
    isOwner: true,
    archived: false,
    copiedFrom: '',
    copyUnseen: false,
    createdAt: 1,
    updatedAt: 1,
    ideas: 0,
    materials: 0,
    tasksDone: 0,
    tasksTotal: 0,
    budgetCents: null,
    memberNames: [],
    ...change,
  };
}

describe('counting the days to an event', () => {
  it('counts whole days across months, years and the clock change', () => {
    expect(daysBetween('2026-12-20', '2026-12-20')).toBe(0);
    expect(daysBetween('2026-12-20', '2026-12-21')).toBe(1);
    expect(daysBetween('2026-12-20', '2027-01-03')).toBe(14);
    expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2);
    expect(daysBetween('2026-12-20', '2027-03-22')).toBe(92);
    expect(daysBetween('2026-12-20', '2026-12-19')).toBe(-1);
  });

  it('puts an event in the stage it has reached', () => {
    const stages = [0, 1, 2, 3, 5, 6, 14, 15, 31, 32, 92].map((days) => [days, stageOf(days)]);
    expect(stages).toEqual([
      [0, 'today'],
      [1, 'tomorrow'],
      [2, 'two-days'],
      [3, 'five-days'],
      [5, 'five-days'],
      [6, 'two-weeks'],
      [14, 'two-weeks'],
      [15, 'one-month'],
      [31, 'one-month'],
      [32, 'three-months'],
      [92, 'three-months'],
    ]);
    expect(ALERT_DAYS).toBe(92);
    expect(stageOf(93)).toBeNull();
    expect(stageOf(-1)).toBeNull();
  });

  it('names each stage in plain words', () => {
    expect((['today', 'tomorrow', 'two-days', 'five-days', 'two-weeks', 'one-month', 'three-months'] as const).map(stageLabel)).toEqual([
      'Today',
      'Tomorrow',
      'In 2 days',
      'Within 5 days',
      'Within 2 weeks',
      'Within 1 month',
      'Within 3 months',
    ]);
    expect([0, 1, 2, 3, 47].map(awayText)).toEqual(['', '', '', '3 days away', '47 days away']);
  });
});

describe('the upcoming events', () => {
  it('are the calendar events and event projects of the next 3 months, soonest first', () => {
    const alerts = upcomingAlerts(
      [calendarItem(1, '2027-02-05'), calendarItem(2, '2026-12-20', { atTime: '18:00' }), calendarItem(3, '2026-12-20', { atTime: '09:30' }), calendarItem(4, '2026-12-25')],
      [project(7, '2026-12-21')],
      TODAY,
    );
    expect(alerts.map((alert) => [alert.key, alert.days, alert.stage])).toEqual([
      ['calendar:3', 0, 'today'],
      ['calendar:2', 0, 'today'],
      ['project:7', 1, 'tomorrow'],
      ['calendar:4', 5, 'five-days'],
      ['calendar:1', 47, 'three-months'],
    ]);
    expect(alerts[2]).toMatchObject({ title: 'Project 7', onDate: '2026-12-21', atTime: null, project: true });
    expect(alerts[0]).toMatchObject({ title: 'Item 3', atTime: '09:30', project: false });
  });

  it('leave out what is past, too far off, done, a reminder, archived or undated', () => {
    const alerts = upcomingAlerts(
      [
        calendarItem(1, '2026-12-19'),
        calendarItem(2, '2027-03-23'),
        calendarItem(3, '2026-12-22', { doneAt: 5 }),
        calendarItem(4, '2026-12-22', { kind: 'reminder' }),
        calendarItem(5, '2027-03-22'),
      ],
      [project(1, '2026-12-22', { archived: true }), project(2, ''), project(3, '2026-12-22', { kind: 'project' }), project(4, '2026-12-19')],
      TODAY,
    );
    expect(alerts.map((alert) => alert.key)).toEqual(['calendar:5']);
  });
});

describe('where the alerts show', () => {
  const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

  it('is on Home under the name panel and the first moves, and in its own drawer at the edge of the desk', () => {
    expect(read('web/app/pages/Home.tsx')).toMatch(/<\/section>\s*<\/div>\s*<NextMoves \/>\s*<Alerts \/>\s*<HomeWorkspace today=\{today\} \/>/);
    expect(read('web/app/pages/DeskPage.tsx')).toContain("case 'alerts':\n      return <Alerts />;");
  });

  it('colors each alert by how close the event is', () => {
    const css = read('web/app/styles/alerts.css');
    expect(css).toMatch(/\.alert \{\s*--alert: var\(--cerulean\);[^}]*border-left: 3px solid var\(--alert\);/);
    expect(css).toMatch(/\.alert-two-days,\s*\.alert-five-days,\s*\.alert-two-weeks \{\s*--alert: var\(--violet\);/);
    expect(css).toMatch(/\.alert-today,\s*\.alert-tomorrow \{\s*--alert: var\(--magenta\);/);
    expect(css).toMatch(/\.alert-stage \{[^}]*color: var\(--alert\);/);
    expect(css).toMatch(/\.alert-today \.alert-stage \{[^}]*background: var\(--alert\);/);
    expect(read('web/app/parts/Alerts.tsx')).toContain('<li class={`alert alert-${alert.stage}`}>');
    expect(read('web/app/parts/Alerts.tsx')).toContain('<AlertRow key={alert.key} alert={alert} />');
  });
});
