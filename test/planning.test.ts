import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { LIMITS, type AccountName, type Deadline, type Project, type ProjectCost, type ProjectMilestone, type ProjectSummary, type ProjectTask, type ShoppingItem, type TaskStatus } from '../src/shared/api';
import { awayText, stageLabel, upcomingAlerts } from '../web/app/alerts';
import { ADDABLE, canAdd, PANEL_TITLES } from '../web/app/board';
import { projectOutline, widthsOf } from '../web/app/export/outline';
import { slidesOf } from '../web/app/export/powerpoint';
import { wordDocument } from '../web/app/export/word';
import {
  BLANK_COST,
  budgetInput,
  budgetMark,
  budgetNotes,
  budgetParts,
  budgetSummary,
  budgetTotals,
  costDraft,
  costInput,
  dayNumber,
  deadlineKind,
  deadlinesByDate,
  isStatus,
  markLabel,
  milestoneInput,
  monthTicks,
  placeOf,
  STATUS_ORDER,
  statusParts,
  statusSummary,
  timelineEntries,
  timelineMarks,
  timelineSpan,
  timelineSummary,
} from '../web/app/planning';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const TODAY = '2026-12-21';
const NOON_DECEMBER_21_2026 = 1_797_876_000;
const task = (id: number, dueOn: string, status: TaskStatus = 'not_started', text = `Task ${id}`): ProjectTask => ({ id, text, ownerName: id === 1 ? 'Sam' : '', dueOn, status, doneAt: status === 'done' ? 5 : null, createdAt: id });
const milestone = (id: number, onDate: string, done = false, title = `Milestone ${id}`): ProjectMilestone => ({ id, title, onDate, doneAt: done ? 9 : null, createdAt: id });
const cost = (id: number, amountCents: number, paid = false): ProjectCost => ({ id, name: `Cost ${id}`, amountCents, paidAt: paid ? NOON_DECEMBER_21_2026 : null, note: '', addedBy: 'A', createdAt: id });
const bought = (id: number, priceCents: number | null, quantity: number, isBought: boolean): ShoppingItem => ({ id, name: `Thing ${id}`, url: '', priceCents, quantity, note: '', boughtAt: isBought ? NOON_DECEMBER_21_2026 : null, addedBy: 'A', createdAt: id });
const plan = (change: Partial<Project> = {}): Pick<Project, 'kind' | 'eventDate' | 'milestones' | 'tasks' | 'budgetCents' | 'costs' | 'shopping'> => ({ kind: 'event', eventDate: '2027-03-06', milestones: [], tasks: [], budgetCents: null, costs: [], shopping: [], ...change });

describe('task status', () => {
  it('counts each status in a fixed order and says it in words', () => {
    const tasks = [task(1, '', 'done'), task(2, '', 'waiting'), task(3, '', 'not_started'), task(4, '', 'not_started')];
    expect(STATUS_ORDER).toEqual(['done', 'in_progress', 'waiting', 'not_started']);
    expect(statusParts(tasks).map((part) => [part.label, part.count, part.percent])).toEqual([['Done', 1, 25], ['In progress', 0, 0], ['Waiting', 1, 25], ['Not started', 2, 50]]);
    expect(statusParts([]).every((part) => part.percent === 0)).toBe(true);
    expect(statusSummary(tasks)).toBe('4 tasks: 1 done, 1 waiting, 2 not started');
    expect(statusSummary([task(1, '', 'in_progress')])).toBe('1 task: 1 in progress');
    expect(statusSummary([])).toBe('0 tasks');
    expect(['done', 'waiting', 'open', ''].map(isStatus)).toEqual([true, true, false, false]);
  });
});

describe('a timeline', () => {
  const project = plan({
    milestones: [milestone(1, '2026-12-28'), milestone(2, '2027-01-30', true), milestone(3, '2026-12-10')],
    tasks: [task(1, '2026-12-18'), task(2, '2027-01-12'), task(3, '2027-01-12', 'done'), task(4, ''), task(5, '2026-12-28', 'waiting')],
  });
  const entries = timelineEntries(project, TODAY);
  const span = timelineSpan(entries, TODAY)!;

  it('puts milestones, dated tasks and the event day in date order, and marks what is done or late', () => {
    expect(entries.map((entry) => [entry.key, entry.onDate, entry.done, entry.late])).toEqual([
      ['milestone:3', '2026-12-10', false, true],
      ['task:1', '2026-12-18', false, true],
      ['milestone:1', '2026-12-28', false, false],
      ['task:5', '2026-12-28', false, false],
      ['task:2', '2027-01-12', false, false],
      ['task:3', '2027-01-12', true, false],
      ['milestone:2', '2027-01-30', true, false],
      ['event', '2027-03-06', false, false],
    ]);
    expect(entries[1]!.who).toBe('Sam');
    expect(timelineEntries(plan({ tasks: [task(1, TODAY)] }), TODAY)[0]!.late).toBe(false);
    expect(timelineEntries(plan({ kind: 'project' }), TODAY)).toEqual([]);
    expect(timelineEntries(plan({ eventDate: '' }), TODAY)).toEqual([]);
    expect(timelineEntries(plan({ tasks: [task(1, '2026-12-01', 'done')] }), TODAY)[0]).toMatchObject({ key: 'task:1', done: true, late: false });
    const sameDay = plan({ eventDate: '2027-01-12', milestones: [milestone(9, '2027-01-12', false, 'Zed')], tasks: [task(8, '2027-01-12', 'not_started', 'Alpha')] });
    expect(timelineEntries(sameDay, TODAY).map((entry) => entry.kind)).toEqual(['event', 'milestone', 'task']);
  });

  it('runs from the earliest date to the latest, with today inside it', () => {
    expect(span).toEqual({ start: '2026-12-10', end: '2027-03-06', days: 86 });
    expect(timelineSpan([], TODAY)).toBeNull();
    expect(timelineSpan(timelineEntries(plan({ kind: 'project', milestones: [milestone(1, '2027-02-01')] }), TODAY), TODAY)).toEqual({ start: TODAY, end: '2027-02-01', days: 42 });
    expect(timelineSpan(timelineEntries(plan({ kind: 'project', milestones: [milestone(1, '2026-11-01')] }), TODAY), TODAY)).toEqual({ start: '2026-11-01', end: TODAY, days: 50 });
    expect(timelineSpan(timelineEntries(plan({ kind: 'project', milestones: [milestone(1, TODAY)] }), TODAY), TODAY)).toEqual({ start: TODAY, end: '2026-12-22', days: 1 });
    expect(dayNumber('2027-01-01') - dayNumber('2026-12-31')).toBe(1);
    expect(dayNumber('2028-03-01') - dayNumber('2028-02-28')).toBe(2);
  });

  it('places each date along the line', () => {
    expect([placeOf('2026-12-10', span), placeOf('2027-03-06', span), placeOf(TODAY, span), placeOf('2027-01-22', span)]).toEqual([0, 100, 12.8, 50]);
    expect([placeOf('2026-01-01', span), placeOf('2028-01-01', span)]).toEqual([0, 100]);
  });

  it('draws one mark for each date, named for its milestone, and counts what shares the date', () => {
    const marks = timelineMarks(entries, span);
    expect(marks.map((mark) => [mark.onDate, mark.kind, mark.entries.length, mark.done, mark.late, mark.label, mark.row, mark.side])).toEqual([
      ['2026-12-10', 'milestone', 1, false, true, 'Milestone 3', 0, 'start'],
      ['2026-12-18', 'task', 1, false, true, '', 0, 'start'],
      ['2026-12-28', 'milestone', 2, false, false, 'Milestone 1', 1, 'middle'],
      ['2027-01-12', 'task', 2, false, false, '', 0, 'middle'],
      ['2027-01-30', 'milestone', 1, true, false, 'Milestone 2', 0, 'middle'],
      ['2027-03-06', 'event', 1, false, false, 'Event day', 1, 'end'],
    ]);
    expect(markLabel(marks[2]!)).toBe('December 28, 2026: Milestone, Milestone 1; Task due, Task 5');
    expect(markLabel(marks[0]!)).toBe('December 10, 2026: Milestone, Milestone 3, late');
    expect(markLabel(marks[4]!)).toBe('January 30, 2027: Milestone, Milestone 2, done');
    expect(markLabel(marks[5]!)).toBe('March 6, 2027: Event day');
    const mixed = timelineEntries(plan({ kind: 'project', tasks: [task(1, '2026-12-01', 'done'), task(2, '2026-12-01')] }), TODAY);
    expect(timelineMarks(mixed, timelineSpan(mixed, TODAY)!)[0]).toMatchObject({ done: false, late: true });
    const shared = timelineEntries(plan({ eventDate: '2027-01-12', tasks: [task(3, '2027-01-12', 'done')] }), TODAY);
    expect(timelineMarks(shared, timelineSpan(shared, TODAY)!)[0]).toMatchObject({ kind: 'event', done: true, label: 'Event day' });
  });

  it('leaves out a name that would print over another, and keeps its mark', () => {
    const near = timelineEntries(plan({ kind: 'project', milestones: ['2027-02-01', '2027-02-03', '2027-02-05', '2027-06-01'].map((day, index) => milestone(index + 1, day)) }), TODAY);
    const marks = timelineMarks(near, timelineSpan(near, TODAY)!);
    expect(marks).toHaveLength(4);
    expect(marks.map((mark) => mark.label)).toEqual(['Milestone 1', 'Milestone 2', '', 'Milestone 4']);
    expect([marks[0]!.row, marks[1]!.row]).toEqual([0, 1]);
  });

  it('marks the start of each month, with the year on January, and thins the marks on a long line', () => {
    expect(monthTicks(span)).toEqual([
      { iso: '2027-01-01', label: 'January 2027', percent: 25.6 },
      { iso: '2027-02-01', label: 'February', percent: 61.6 },
      { iso: '2027-03-01', label: 'March', percent: 94.2 },
    ]);
    expect(monthTicks({ start: '2026-12-21', end: '2026-12-30', days: 9 })).toEqual([]);
    const long = monthTicks({ start: '2026-01-15', end: '2027-12-15', days: 699 });
    expect(long.map((tick) => tick.label)).toEqual(['February', 'May', 'August', 'November', 'February', 'May', 'August', 'November']);
    expect(monthTicks({ start: '2026-12-01', end: '2027-01-01', days: 31 }).map((tick) => tick.label)).toEqual(['January 2027']);
  });

  it('sums up what is done, what is late and what is next', () => {
    expect(timelineSummary(entries, TODAY)).toBe('2 of 7 done, 2 late, next: Milestone 1, December 28, 2026');
    expect(timelineSummary(timelineEntries(plan({ milestones: [milestone(1, '2026-12-01', true)], eventDate: '' }), TODAY), TODAY)).toBe('1 of 1 done');
    expect(timelineSummary(timelineEntries(plan(), TODAY), TODAY)).toBe('0 of 0 done, next: Event day, March 6, 2027');
    const ahead = plan({ kind: 'project', milestones: [milestone(1, '2026-12-25', true)], tasks: [task(2, '2027-01-05')] });
    expect(timelineSummary(timelineEntries(ahead, TODAY), TODAY)).toBe('1 of 2 done, next: Task 2, January 5, 2027');
  });
});

describe('a budget', () => {
  const shopping = [bought(1, 6499, 2, true), bought(2, 1250, 4, false), bought(3, null, 1, false)];
  const costs = [cost(1, 40000, true), cost(2, 65000), cost(3, 18000)];

  it('adds the costs and the shopping list, and sets them against the budget amount', () => {
    const totals = budgetTotals(plan({ budgetCents: 200000, costs, shopping }));
    expect(totals).toEqual({ budgetCents: 200000, plannedCents: 140998, paidCents: 52998, owedCents: 88000, leftCents: 59002, overCents: 0, costCents: 123000, shoppingCents: 17998, unpriced: 1 });
    expect(budgetParts(totals).map((part) => [part.key, part.label, part.cents, Math.round(part.percent * 10) / 10])).toEqual([['paid', 'Paid', 52998, 26.5], ['owed', 'Still to pay', 88000, 44], ['left', 'Left in the budget', 59002, 29.5]]);
    expect(budgetMark(totals)).toBeNull();
    expect(budgetSummary(totals)).toBe('$529.98 paid, $880.00 still to pay, $590.02 left of the $2,000.00 budget.');
    expect(budgetNotes(totals)).toBe('1 shopping item has no price and is not counted.');
  });

  it('shows how far over a budget the plan is', () => {
    const totals = budgetTotals(plan({ budgetCents: 100000, costs }));
    expect(totals).toMatchObject({ plannedCents: 123000, leftCents: -23000, overCents: 23000 });
    expect(budgetParts(totals).map((part) => [part.key, Math.round(part.percent * 10) / 10])).toEqual([['paid', 32.5], ['owed', 67.5]]);
    expect(budgetMark(totals)).toBe(81.3);
    expect(budgetSummary(totals)).toBe('$400.00 paid, $830.00 still to pay. $1,230.00 planned is $230.00 over the $1,000.00 budget.');
    expect(budgetNotes(totals)).toBe('');
  });

  it('works with no budget amount, and draws nothing when there is nothing to count', () => {
    const totals = budgetTotals(plan({ costs: [cost(1, 5000, true)], shopping: [bought(1, null, 1, false), bought(2, null, 3, true)] }));
    expect(totals).toMatchObject({ budgetCents: null, plannedCents: 5000, paidCents: 5000, owedCents: 0, leftCents: null, overCents: 0, unpriced: 2 });
    expect(budgetParts(totals).map((part) => [part.key, part.percent])).toEqual([['paid', 100]]);
    expect(budgetMark(totals)).toBeNull();
    expect(budgetSummary(totals)).toBe('$50.00 paid, $0.00 still to pay, $50.00 planned. No budget amount is set.');
    expect(budgetNotes(totals)).toBe('No budget amount is set. 2 shopping items have no price and are not counted.');
    expect(budgetParts(budgetTotals(plan()))).toEqual([]);
    expect(budgetParts(budgetTotals(plan({ budgetCents: 0 })))).toEqual([]);
    expect(budgetParts(budgetTotals(plan({ budgetCents: 5000 }))).map((part) => [part.key, part.percent])).toEqual([['left', 100]]);
    expect(budgetMark(budgetTotals(plan({ budgetCents: 5000, costs: [cost(1, 5000)] })))).toBeNull();
  });

  it('checks a cost, a budget amount and a milestone before they are sent', () => {
    expect(costInput(BLANK_COST)).toEqual({ problem: 'Enter what the cost is for.' });
    expect(costInput({ name: 'Tent', amount: '', note: '' })).toEqual({ problem: 'Enter the amount as dollars and cents, such as 400 or 249.99.' });
    expect(costInput({ name: 'Tent', amount: 'lots', note: '' })).toEqual({ problem: 'Enter the amount as dollars and cents, such as 400 or 249.99.' });
    expect(costInput({ name: ' Tent ', amount: '$1,650.50', note: ' two days ' })).toEqual({ input: { name: 'Tent', amountCents: 165050, note: 'two days' } });
    expect(costDraft({ ...cost(1, 6450), note: 'n' })).toEqual({ name: 'Cost 1', amount: '64.50', note: 'n' });
    expect(budgetInput('  ')).toEqual({ budgetCents: null });
    expect(budgetInput('2,000')).toEqual({ budgetCents: 200000 });
    expect(budgetInput('about 2000')).toEqual({ problem: 'Enter the budget as dollars and cents, such as 2000 or 1500.50.' });
    expect(milestoneInput('  ', '2027-01-30')).toEqual({ problem: 'Enter what has to be reached.' });
    expect(milestoneInput('Permit filed', '')).toEqual({ problem: 'Choose the date.' });
    expect(milestoneInput('Permit filed', '2027-02-30')).toEqual({ problem: 'Choose the date.' });
    expect(milestoneInput(' Permit filed ', '2027-01-30')).toEqual({ input: { title: 'Permit filed', onDate: '2027-01-30' } });
  });
});

describe('due dates in the alerts and on the calendar', () => {
  const due = (kind: Deadline['kind'], id: number, onDate: string): Deadline => ({ kind, id, projectId: 7, projectTitle: 'Patio', title: `${kind} ${id}`, onDate, ownerName: kind === 'task' ? 'Sam' : '' });
  const summary: ProjectSummary = { id: 7, kind: 'event', title: 'Patio', goal: '', stage: 'plan', eventDate: '2026-12-11', copiedFrom: '', copyUnseen: false, ownerName: 'A', isOwner: true, archived: false, createdAt: 1, updatedAt: 1, ideas: 0, materials: 0, tasksDone: 0, tasksTotal: 0, budgetCents: null, memberNames: [] };

  it('lists a late task or milestone first, and keeps a past event out', () => {
    const alerts = upcomingAlerts([], [summary], TODAY, [due('task', 1, '2027-01-12'), due('milestone', 2, '2026-12-18'), due('task', 3, TODAY), due('task', 4, '2027-06-01'), due('task', 5, '2026-12-20')]);
    expect(alerts.map((alert) => [alert.key, alert.days, alert.stage, alert.deadline, alert.projectId, alert.projectTitle])).toEqual([
      ['milestone:2', -3, 'overdue', 'milestone', 7, 'Patio'],
      ['task:5', -1, 'overdue', 'task', 7, 'Patio'],
      ['task:3', 0, 'today', 'task', 7, 'Patio'],
      ['task:1', 22, 'one-month', 'task', 7, 'Patio'],
    ]);
    expect(upcomingAlerts([], [{ ...summary, eventDate: '2026-12-25' }], TODAY)[0]).toMatchObject({ key: 'project:7', project: true, deadline: null, projectId: 7, projectTitle: '' });
    expect([stageLabel('overdue'), awayText(-1), awayText(-3), awayText(0), awayText(22)]).toEqual(['Late', '1 day late', '3 days late', '', '22 days away']);
  });

  it('groups due dates by day', () => {
    const byDate = deadlinesByDate([due('task', 1, '2027-01-12'), due('milestone', 2, '2027-01-12'), due('task', 3, '2027-01-13')]);
    expect([...byDate.keys()]).toEqual(['2027-01-12', '2027-01-13']);
    expect(byDate.get('2027-01-12')!.map((entry) => entry.id)).toEqual([1, 2]);
    expect([deadlineKind(due('task', 1, TODAY)), deadlineKind(due('milestone', 1, TODAY))]).toEqual(['Task due', 'Milestone']);
  });
});

describe('planning in the finished files', () => {
  const project = {
    spots: [],
    things: [],
    shape: null,
    shapeChanges: [],
    ...plan({
      budgetCents: 200000,
      costs: [cost(1, 40000, true), cost(2, 65000)],
      shopping: [bought(1, 6499, 2, true), bought(2, null, 1, false)],
      milestones: [milestone(1, '2026-12-28', false, 'Permit filed')],
      tasks: [task(1, '2026-12-18', 'in_progress', 'Book the tent')],
    }),
    id: 1,
    title: 'Patio',
    goal: '',
    stage: 'plan',
    copiedFrom: '',
    copyUnseen: false,
    ownerName: 'A',
    isOwner: true,
    archived: false,
    createdAt: 1,
    updatedAt: 1,
    ideas: 0,
    materials: 0,
    tasksDone: 0,
    tasksTotal: 1,
    memberNames: ['A'],
    panels: [],
    members: [{ accountId: 1, name: 'A', isOwner: true, isSelf: true }],
    partners: [],
    ideaList: [],
    materialList: [],
    sections: [],
  } as Project;
  const outline = projectOutline(project, NOON_DECEMBER_21_2026);

  it('adds a timeline, a shopping list and a budget table', () => {
    expect(outline.tasks[0]!.status).toBe('In progress');
    expect(outline.tables.map((table) => [table.heading, table.summary])).toEqual([
      ['Timeline', '0 of 2 done, 1 late, next: Permit filed, December 28, 2026'],
      ['Shopping list', '1 of 2 bought, $129.98 spent of $129.98 listed, 1 with no price'],
      ['Budget', '$529.98 paid, $650.00 still to pay, $820.02 left of the $2,000.00 budget.'],
    ]);
    expect(outline.tables[0]).toMatchObject({
      header: ['Date', 'What', 'Kind', 'Who', 'Status'],
      rows: [['December 18, 2026', 'Book the tent', 'Task due', 'Sam', 'Late'], ['December 28, 2026', 'Permit filed', 'Milestone', '', 'Open'], ['March 6, 2027', 'Event day', 'Event day', '', '']],
      muted: [false, false, false],
    });
    expect(outline.tables[1]).toMatchObject({ rows: [['Thing 1', '2', '$64.99', '$129.98', 'Bought December 21, 2026'], ['Thing 2', '1', 'No price', '', 'To buy']], muted: [true, false] });
    expect(outline.tables[2]).toMatchObject({ rows: [['Shopping list', '$129.98', '$129.98 paid'], ['Cost 1', '$400.00', 'Paid December 21, 2026'], ['Cost 2', '$650.00', 'To pay']], muted: [true, true, false] });
    for (const table of outline.tables) {
      expect(table.shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 9);
      expect(table.shares).toHaveLength(table.header.length);
      expect(widthsOf(table.shares, 9360).reduce((sum, width) => sum + width, 0)).toBe(9360);
    }
    expect(widthsOf([0.56, 0.2, 0.24], 9360)).toEqual([5241, 1872, 2247]);
  });

  it('leaves out a table with nothing in it', () => {
    const bare = projectOutline({ ...project, kind: 'project', milestones: [], tasks: [], shopping: [], costs: [], budgetCents: null }, NOON_DECEMBER_21_2026);
    expect(bare.tables).toEqual([]);
    expect(projectOutline({ ...project, costs: [], budgetCents: null }, NOON_DECEMBER_21_2026).tables.map((table) => table.heading)).toEqual(['Timeline', 'Shopping list']);
    expect(projectOutline({ ...project, milestones: [milestone(1, '2026-12-28', true)] }, NOON_DECEMBER_21_2026).tables[0]).toMatchObject({ muted: [false, true, false] });
    expect(projectOutline({ ...project, costs: [], shopping: [], budgetCents: 5000 }, NOON_DECEMBER_21_2026).tables[1]).toMatchObject({ heading: 'Budget', rows: [], summary: '$0.00 paid, $0.00 still to pay, $50.00 left of the $50.00 budget.' });
  });

  it('writes the tables into the Word file and onto slides, seven rows to a slide', () => {
    const word = new TextDecoder().decode(wordDocument(outline, new Uint8Array([1]), '2026-12-21T18:00:00Z'));
    for (const words of ['Timeline', 'Shopping list', 'Budget', 'People']) expect(word.split(`>${words}</w:t>`).length, words).toBeGreaterThan(1);
    for (const words of ['Permit filed', 'Late', 'To buy', 'No price', 'Cost 2', 'To pay', '$650.00']) expect(word, words).toContain(`>${words}</w:t>`);
    const tables = (made: Uint8Array): number => new TextDecoder().decode(made).split('<w:tblHeader/>').length - 1;
    expect(tables(wordDocument(outline, new Uint8Array([1]), '2026-12-21T18:00:00Z'))).toBe(5);
    expect(tables(wordDocument(projectOutline({ ...project, costs: [], shopping: [], budgetCents: 5000 }, NOON_DECEMBER_21_2026), new Uint8Array([1]), '2026-12-21T18:00:00Z'))).toBe(3);
    const many = projectOutline({ ...project, shopping: Array.from({ length: 9 }, (_, index) => bought(index + 1, 100, 1, index === 7)) }, NOON_DECEMBER_21_2026);
    const titles = slidesOf(many).map((slide) => /name="Title"[\s\S]*?<a:t>([^<]*)<\/a:t>/.exec(slide.xml())?.[1]);
    expect(titles.slice(1)).toEqual(['Tasks', 'Timeline', 'Shopping list', 'Shopping list, continued', 'Budget', 'People']);
    const slides = slidesOf(many).map((slide) => slide.xml());
    expect(slides[3]).toContain('1 of 9 bought, $1.00 spent of $9.00 listed');
    const rowOf = (slide: string, words: string): string => slide.slice(slide.lastIndexOf('<a:tr ', slide.indexOf(`>${words}<`)), slide.indexOf('</a:tr>', slide.indexOf(`>${words}<`)));
    expect(rowOf(slides[4]!, 'Thing 8')).toContain('val="8C8C8C"');
    expect(rowOf(slides[4]!, 'Thing 9')).not.toContain('val="8C8C8C"');
    expect(rowOf(slides[3]!, 'Thing 1')).not.toContain('val="8C8C8C"');
    expect(slides[3]!.split('<a:tr ').length - 1).toBe(8);
    expect(slides[4]!.split('<a:tr ').length - 1).toBe(3);
    const empty = slidesOf(projectOutline({ ...project, costs: [], shopping: [], budgetCents: 5000 }, NOON_DECEMBER_21_2026)).map((slide) => slide.xml());
    expect(empty.find((slide) => slide.includes('>Budget<'))).not.toContain('<a:tbl>');
  });
});

describe('planning on the server', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let gm: string;
  let owner: string;
  let accounts: AccountName[];
  let project: Project;
  const idOf = (name: string): number => accounts.find((account) => account.name === name)!.id;
  const send = (token: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<Response> => site.signedIn(token, path, write(method, body));
  const detail = async (token: string, id: number): Promise<Project> => (await site.signedIn(token, `/api/projects/${id}`)).json();
  const deadlines = async (token: string): Promise<Deadline[]> => (await site.signedIn(token, '/api/deadlines')).json();
  const at = (path = ''): string => `/api/projects/${project.id}${path}`;

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
    for (const name of ['gm', 'owner']) await addAccount(database.db, name, 'correct-horse-battery');
    gm = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    owner = sessionToken(await site.signIn('owner', 'correct-horse-battery'));
    accounts = await (await site.signedIn(gm, '/api/accounts')).json();
    project = (await (await send(gm, 'POST', '/api/projects', { kind: 'event', title: 'Patio', goal: '', eventDate: '2027-03-06' })).json()) as Project;
  });

  afterAll(async () => {
    await database.close();
  });

  it('starts a project with no budget amount, milestones or costs', async () => {
    expect(project).toMatchObject({ budgetCents: null, milestones: [], costs: [] });
    const list: ProjectSummary[] = await (await site.signedIn(gm, '/api/projects')).json();
    expect(list[0]!.budgetCents).toBeNull();
    expect(await deadlines(gm)).toEqual([]);
  });

  it('gives a task one of four statuses, and keeps the tick box working', async () => {
    site.now = 1_800_000_000;
    await send(gm, 'POST', at('/tasks'), { text: 'Book the tent', dueOn: '2026-12-18', ownerName: 'Sam' });
    await send(gm, 'POST', at('/tasks'), { text: 'Walk the lot' });
    const [tent, walk] = (await detail(gm, project.id)).tasks;
    expect([tent!.status, tent!.doneAt, walk!.status]).toEqual(['not_started', null, 'not_started']);
    const set = (body: unknown): Promise<Response> => send(gm, 'PATCH', at(`/tasks/${tent!.id}`), body);
    const now = async (): Promise<[TaskStatus, number | null]> => {
      const found = (await detail(gm, project.id)).tasks[0]!;
      return [found.status, found.doneAt];
    };
    expect((await set({ status: 'waiting' })).ok).toBe(true);
    expect(await now()).toEqual(['waiting', null]);
    site.now = 1_800_000_500;
    expect((await set({ status: 'done' })).ok).toBe(true);
    expect(await now()).toEqual(['done', 1_800_000_500]);
    expect((await detail(gm, project.id)).tasksDone).toBe(1);
    expect((await set({ done: false })).ok).toBe(true);
    expect(await now()).toEqual(['waiting', null]);
    expect((await set({ done: true })).ok).toBe(true);
    expect((await now())[0]).toBe('done');
    expect((await set({ status: 'in_progress' })).ok).toBe(true);
    expect(await now()).toEqual(['in_progress', null]);
    for (const body of [{ status: 'open' }, { status: 5 }, { status: 'done', done: true }, { status: 'waiting', done: false }]) expect((await set(body)).status, JSON.stringify(body)).toBe(400);
    expect(await now()).toEqual(['in_progress', null]);
  });

  it('keeps milestones: add, change the date, reach and remove', async () => {
    site.now = 1_800_001_000;
    expect((await send(gm, 'POST', at('/milestones'), { title: ' Vendors confirmed ', onDate: '2027-01-30' })).ok).toBe(true);
    expect((await send(gm, 'POST', at('/milestones'), { title: 'Permit filed', onDate: '2026-12-28' })).ok).toBe(true);
    for (const body of [{}, { title: 'A' }, { title: '', onDate: '2027-01-30' }, { title: 'A', onDate: '' }, { title: 'A', onDate: '2027-02-30' }, { title: 'A', onDate: 'soon' }, { title: 5, onDate: '2027-01-30' }]) {
      expect((await send(gm, 'POST', at('/milestones'), body)).status, JSON.stringify(body)).toBe(400);
    }
    const [permit, vendors] = (await detail(gm, project.id)).milestones;
    expect([permit, vendors]).toMatchObject([
      { title: 'Permit filed', onDate: '2026-12-28', doneAt: null, createdAt: 1_800_001_000 },
      { title: 'Vendors confirmed', onDate: '2027-01-30', doneAt: null },
    ]);
    site.now = 1_800_001_500;
    expect((await send(gm, 'PATCH', at(`/milestones/${vendors!.id}`), { onDate: '2026-12-20', done: true })).ok).toBe(true);
    expect((await detail(gm, project.id)).milestones[0]).toMatchObject({ title: 'Vendors confirmed', onDate: '2026-12-20', doneAt: 1_800_001_500 });
    expect((await send(gm, 'PATCH', at(`/milestones/${vendors!.id}`), { done: false, title: 'Vendors signed' })).ok).toBe(true);
    expect((await detail(gm, project.id)).milestones[0]).toMatchObject({ title: 'Vendors signed', doneAt: null });
    for (const body of [{}, { onDate: '' }, { onDate: '2027-13-01' }, { title: '' }, { done: 'yes' }]) expect((await send(gm, 'PATCH', at(`/milestones/${vendors!.id}`), body)).status, JSON.stringify(body)).toBe(400);
    expect((await send(owner, 'POST', at('/milestones'), { title: 'Sneak', onDate: '2027-01-30' })).status).toBe(404);
    expect((await send(owner, 'PATCH', at(`/milestones/${permit!.id}`), { done: true })).status).toBe(404);
    expect((await send(gm, 'DELETE', at(`/milestones/${vendors!.id}`))).ok).toBe(true);
    expect((await send(gm, 'DELETE', at(`/milestones/${vendors!.id}`))).status).toBe(404);
    expect((await detail(gm, project.id)).milestones.map((entry) => entry.title)).toEqual(['Permit filed']);
  });

  it('keeps a budget amount and its costs', async () => {
    site.now = 1_800_002_000;
    expect((await send(gm, 'PATCH', at(), { budgetCents: 200000 })).ok).toBe(true);
    expect((await detail(gm, project.id)).budgetCents).toBe(200000);
    expect((await send(gm, 'PATCH', at(), { title: 'Patio opening' })).ok).toBe(true);
    expect((await detail(gm, project.id)).budgetCents).toBe(200000);
    for (const body of [{ budgetCents: -1 }, { budgetCents: 10.5 }, { budgetCents: '2000' }, { budgetCents: LIMITS.priceCents + 1 }]) expect((await send(gm, 'PATCH', at(), body)).status, JSON.stringify(body)).toBe(400);
    expect((await send(owner, 'PATCH', at(), { budgetCents: 1 })).status).toBe(404);
    expect((await send(gm, 'POST', at('/costs'), { name: ' Tent rental ', amountCents: 65000, note: ' two days ' })).ok).toBe(true);
    expect((await send(gm, 'POST', at('/costs'), { name: 'Banner', amountCents: 0 })).ok).toBe(true);
    for (const body of [{}, { name: 'A' }, { name: '', amountCents: 5 }, { name: 'A', amountCents: -5 }, { name: 'A', amountCents: 1.5 }, { name: 'A', amountCents: '5' }, { name: 'A', amountCents: LIMITS.priceCents + 1 }, { name: 'A', amountCents: 5, note: 7 }]) {
      expect((await send(gm, 'POST', at('/costs'), body)).status, JSON.stringify(body)).toBe(400);
    }
    const [tent, banner] = (await detail(gm, project.id)).costs;
    expect(tent).toMatchObject({ name: 'Tent rental', amountCents: 65000, note: 'two days', paidAt: null, addedBy: 'Name of gm', createdAt: 1_800_002_000 });
    site.now = 1_800_002_500;
    expect((await send(gm, 'PATCH', at(`/costs/${banner!.id}`), { amountCents: 18000, paid: true, note: 'vinyl' })).ok).toBe(true);
    expect((await detail(gm, project.id)).costs[1]).toMatchObject({ name: 'Banner', amountCents: 18000, note: 'vinyl', paidAt: 1_800_002_500 });
    expect((await send(gm, 'PATCH', at(`/costs/${banner!.id}`), { paid: false })).ok).toBe(true);
    expect((await detail(gm, project.id)).costs[1]!.paidAt).toBeNull();
    for (const body of [{}, { paid: 1 }, { amountCents: -1 }, { name: '' }]) expect((await send(gm, 'PATCH', at(`/costs/${banner!.id}`), body)).status, JSON.stringify(body)).toBe(400);
    expect((await send(owner, 'POST', at('/costs'), { name: 'Sneak', amountCents: 5 })).status).toBe(404);
    expect((await send(gm, 'DELETE', at(`/costs/${banner!.id}`))).ok).toBe(true);
    expect((await detail(gm, project.id)).costs.map((entry) => entry.name)).toEqual(['Tent rental']);
    expect((await send(gm, 'PATCH', at(), { budgetCents: null })).ok).toBe(true);
    expect((await detail(gm, project.id)).budgetCents).toBeNull();
    await send(gm, 'PATCH', at(), { budgetCents: 150000 });
  });

  it('lists what is due across the projects a person is on, and nothing that is done, undated or archived', async () => {
    const second = (await (await send(gm, 'POST', '/api/projects', { kind: 'project', title: 'banner refresh', goal: '', eventDate: '' })).json()) as Project;
    await send(gm, 'POST', `/api/projects/${second.id}/tasks`, { text: 'Proof the art', dueOn: '2026-12-28' });
    await send(gm, 'POST', `/api/projects/${second.id}/tasks`, { text: 'Finished already', dueOn: '2026-12-01' });
    const finished = (await detail(gm, second.id)).tasks[1]!;
    await send(gm, 'PATCH', `/api/projects/${second.id}/tasks/${finished.id}`, { status: 'done' });
    await send(gm, 'POST', `/api/projects/${second.id}/milestones`, { title: 'Hung', onDate: '2027-02-01' });
    const list = await deadlines(gm);
    expect(list.map((entry) => [entry.kind, entry.title, entry.onDate, entry.projectTitle, entry.ownerName])).toEqual([
      ['task', 'Book the tent', '2026-12-18', 'Patio opening', 'Sam'],
      ['milestone', 'Hung', '2027-02-01', 'banner refresh', ''],
      ['milestone', 'Permit filed', '2026-12-28', 'Patio opening', ''],
      ['task', 'Proof the art', '2026-12-28', 'banner refresh', ''],
    ].sort((a, b) => a[2]!.localeCompare(b[2]!) || a[3]!.toLowerCase().localeCompare(b[3]!.toLowerCase())));
    expect(list.find((entry) => entry.title === 'Proof the art')).toMatchObject({ projectId: second.id, id: (await detail(gm, second.id)).tasks[0]!.id });
    expect(await deadlines(owner)).toEqual([]);
    await send(gm, 'POST', `/api/projects/${second.id}/members`, { accountId: idOf('Name of owner') });
    expect((await deadlines(owner)).map((entry) => entry.title)).toEqual(['Proof the art', 'Hung']);
    const hung = (await detail(gm, second.id)).milestones[0]!;
    await send(gm, 'PATCH', `/api/projects/${second.id}/milestones/${hung.id}`, { done: true });
    expect((await deadlines(owner)).map((entry) => entry.title)).toEqual(['Proof the art']);
    await send(gm, 'PATCH', `/api/projects/${second.id}`, { archived: true });
    expect(await deadlines(owner)).toEqual([]);
    expect((await deadlines(gm)).map((entry) => entry.title)).toEqual(['Book the tent', 'Permit filed']);
    expect((await send(gm, 'POST', '/api/deadlines', {})).status).not.toBe(200);
  });

  it('puts a timeline and a budget on the board once each', async () => {
    for (const kind of ['timeline', 'budget', 'timeline', 'budget']) expect((await send(gm, 'POST', at('/panels'), { kind })).ok).toBe(true);
    expect((await send(gm, 'POST', at('/panels'), { kind: 'timeline', refKey: 'x' })).status).toBe(400);
    const panels = (await detail(gm, project.id)).panels;
    expect(panels.map((panel) => [panel.kind, panel.width, panel.height]).sort()).toEqual([['budget', 4, 6], ['timeline', 8, 5]]);
    expect(ADDABLE.slice(-2)).toEqual(['timeline', 'budget']);
    expect([PANEL_TITLES.timeline, PANEL_TITLES.budget, canAdd('timeline', panels), canAdd('budget', [])]).toEqual(['Timeline', 'Budget', false, true]);
  });

  it('carries the status, the milestones, the costs and the budget amount with a copy', async () => {
    site.now = 1_800_003_000;
    await send(gm, 'PATCH', at(`/costs/${(await detail(gm, project.id)).costs[0]!.id}`), { paid: true });
    expect((await send(gm, 'POST', at('/send'), { accountId: idOf('Name of owner') })).status).toBe(201);
    const copies: ProjectSummary[] = await (await site.signedIn(owner, '/api/projects')).json();
    const copy = await detail(owner, copies.find((entry) => entry.title === 'Patio opening')!.id);
    const original = await detail(gm, project.id);
    const bare = <T extends { id: number }>(rows: T[]): Array<Omit<T, 'id'>> => rows.map(({ id: _, ...rest }) => rest);
    expect(copy.budgetCents).toBe(150000);
    expect(bare(copy.tasks)).toEqual(bare(original.tasks));
    expect(copy.tasks[0]!.status).toBe('in_progress');
    expect(bare(copy.milestones)).toEqual(bare(original.milestones));
    expect(bare(copy.costs)).toEqual(bare(original.costs));
    expect(copy.costs[0]!.paidAt).toBe(1_800_003_000);
    expect(copy.panels.map((panel) => panel.kind).sort()).toEqual(['budget', 'timeline']);
  });

  it('stops at the limit for milestones', async () => {
    const have = (await detail(gm, project.id)).milestones.length;
    const rows = Array.from({ length: LIMITS.milestonesPerProject - have }, (_, index) => `(${project.id}, 'Filler ${index}', '2027-05-01', 1)`);
    await database.db.prepare(`INSERT INTO project_milestones (project_id, title, on_date, created_at) VALUES ${rows.join(', ')}`).run();
    expect((await send(gm, 'POST', at('/milestones'), { title: 'One too many', onDate: '2027-05-02' })).status).toBe(409);
  });
});

describe('where planning shows', () => {
  it('opens the plan with tasks by status, then the timeline, the shopping list and the budget', () => {
    const page = read('web/app/pages/ProjectPage.tsx');
    expect(page).toMatch(/<h2>Tasks<\/h2>\s*<StatusBar tasks=\{project\.tasks\} \/>/);
    expect(page).toMatch(/<h2>Timeline<\/h2>\s*<Timeline id="project-timeline" project=\{project\} today=\{today\} change=\{change\} \/>[\s\S]*<h2>Shopping list<\/h2>[\s\S]*<h2>Budget<\/h2>\s*<Budget id="project-budget" project=\{project\} change=\{change\} \/>/);
    expect(page).toContain("if (isStatus(event.currentTarget.value)) void change('PATCH', `/tasks/${task.id}`, { status: event.currentTarget.value });");
    expect(page).toContain("onChange={(event) => void change('PATCH', `/tasks/${task.id}`, { done: event.currentTarget.checked })}");
    const board = read('web/app/parts/ProjectPanels.tsx');
    expect(board).toContain("if (panel.kind === 'timeline') return <Timeline id={`panel-${panel.id}-timeline`} project={project} today={centralIsoDate(Math.floor(Date.now() / 1000))} change={change} />;");
    expect(board).toContain("if (panel.kind === 'budget') return <Budget id={`panel-${panel.id}-budget`} project={project} change={change} />;");
    expect(board).toContain('<StatusBar tasks={project.tasks} />');
  });

  it('draws the bars and the line before the lists, with the dates behind a fold', () => {
    const part = read('web/app/parts/Planning.tsx');
    expect(part.indexOf('class="timeline-track"')).toBeLessThan(part.indexOf('<h3 class="workspace-add">Milestones</h3>'));
    expect(part.indexOf('class="timeline-track"')).toBeLessThan(part.indexOf('Every date in order: {entries.length}'));
    expect(part.indexOf('class="budget-chart"')).toBeLessThan(part.indexOf('<h3 class="workspace-add">Costs</h3>'));
    expect(part).toContain('style={{ flexGrow: part.count }}');
    expect(part).toContain('style={{ flexGrow: part.cents }}');
    expect(part).toContain("{mark !== null && <span class=\"budget-limit\" style={{ left: `${mark}%` }}");
    expect(part).toContain("await change('PATCH', '', read)");
    expect(part.match(/\busers?\b/gi)).toBeNull();
    const styles = read('web/app/styles/planning.css');
    for (const name of ['.status-part.is-in_progress', '.status-part.is-waiting', '.timeline-mark.is-late', '.timeline-today', '.budget-limit', '.mark-task.is-due', '.mark-milestone.is-due', '.alert-overdue']) expect(styles, name).toContain(name);
    expect(read('web/app/styles/index.css')).toContain("@import './planning.css';");
  });

  it('shows due dates on the calendar and in the alerts, each with a way to open its project', () => {
    const calendar = read('web/app/parts/Calendar.tsx');
    expect(calendar).toContain('const dueDays = deadlinesByDate(useDeadlines() ?? []);');
    expect(calendar).toContain("...due.map((deadline) => ({ key: `${deadline.kind}:${deadline.id}`, name: `mark mark-${deadline.kind}${deadline.onDate <= today ? ' is-due' : ''}` })),");
    expect(calendar).toContain("['mark-task', 'Task due'],");
    expect(calendar).toContain("['mark-milestone', 'Milestone'],");
    expect(calendar).toContain('onClick={() => openWorkspaceWindow(`/workspace/projects/${deadline.projectId}`)}');
    const alerts = read('web/app/parts/Alerts.tsx');
    expect(alerts).toContain('const alerts = upcomingAlerts(calendar, projects ?? [], today, deadlines ?? []);');
    expect(alerts).toContain('{alerts.slice(0, ALERTS_SHOWN).map((alert) => (');
    expect(alerts).toContain('{alerts.slice(ALERTS_SHOWN).map((alert) => (');
    expect(alerts).toContain('onClick={() => openWorkspaceWindow(`/workspace/projects/${alert.projectId}`)}');
    const store = read('web/app/projects-store.ts');
    expect(store).toContain('if (deadlinesWanted) void loadDeadlines();');
  });
});
