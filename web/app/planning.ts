import { LIMITS, TASK_STATUS_LABEL, TASK_STATUSES, type Deadline, type Project, type ProjectCost, type ProjectTask, type TaskStatus } from '../../src/shared/api';
import { isIsoDate } from '../../src/shared/dates';
import { addDays, longDate } from './dates';
import { parsePrice, priceText, shoppingTotals } from './outside';

export const STATUS_LABEL = TASK_STATUS_LABEL;
export const STATUS_ORDER: TaskStatus[] = ['done', 'in_progress', 'waiting', 'not_started'];

export interface StatusPart {
  status: TaskStatus;
  label: string;
  count: number;
  percent: number;
}

export function statusParts(tasks: Array<Pick<ProjectTask, 'status'>>): StatusPart[] {
  return STATUS_ORDER.map((status) => {
    const count = tasks.filter((task) => task.status === status).length;
    return { status, label: STATUS_LABEL[status], count, percent: tasks.length === 0 ? 0 : (count / tasks.length) * 100 };
  });
}

export function statusSummary(tasks: Array<Pick<ProjectTask, 'status'>>): string {
  const parts = statusParts(tasks).filter((part) => part.count > 0);
  return `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}${parts.length === 0 ? '' : `: ${parts.map((part) => `${part.count} ${part.label.toLowerCase()}`).join(', ')}`}`;
}

export function isStatus(value: string): value is TaskStatus {
  return (TASK_STATUSES as readonly string[]).includes(value);
}

export function dayNumber(iso: string): number {
  return Math.round(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000);
}

export type TimelineKind = 'event' | 'milestone' | 'task';

export interface TimelineEntry {
  key: string;
  kind: TimelineKind;
  title: string;
  onDate: string;
  who: string;
  done: boolean;
  late: boolean;
}

const KIND_RANK: Record<TimelineKind, number> = { event: 0, milestone: 1, task: 2 };
export const KIND_LABEL: Record<TimelineKind, string> = { event: 'Event day', milestone: 'Milestone', task: 'Task due' };

export function timelineEntries(project: Pick<Project, 'kind' | 'eventDate' | 'milestones' | 'tasks'>, today: string): TimelineEntry[] {
  const entries: TimelineEntry[] = [
    ...(project.kind === 'event' && project.eventDate !== '' ? [{ key: 'event', kind: 'event' as const, title: 'Event day', onDate: project.eventDate, who: '', done: false, late: false }] : []),
    ...project.milestones.map((milestone) => ({
      key: `milestone:${milestone.id}`,
      kind: 'milestone' as const,
      title: milestone.title,
      onDate: milestone.onDate,
      who: '',
      done: milestone.doneAt !== null,
      late: milestone.doneAt === null && milestone.onDate < today,
    })),
    ...project.tasks
      .filter((task) => task.dueOn !== '')
      .map((task) => ({ key: `task:${task.id}`, kind: 'task' as const, title: task.text, onDate: task.dueOn, who: task.ownerName, done: task.doneAt !== null, late: task.doneAt === null && task.dueOn < today })),
  ];
  return entries.sort((a, b) => a.onDate.localeCompare(b.onDate) || KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.title.localeCompare(b.title));
}

export interface TimelineSpan {
  start: string;
  end: string;
  days: number;
}

export function timelineSpan(entries: TimelineEntry[], today: string): TimelineSpan | null {
  if (entries.length === 0) return null;
  const dates = [today, ...entries.map((entry) => entry.onDate)].sort();
  const first = dates[0]!;
  const last = dates[dates.length - 1]!;
  const end = last === first ? addDays(first, 1) : last;
  return { start: first, end, days: dayNumber(end) - dayNumber(first) };
}

export function placeOf(onDate: string, span: TimelineSpan): number {
  const share = (dayNumber(onDate) - dayNumber(span.start)) / span.days;
  return Math.round(Math.min(1, Math.max(0, share)) * 1000) / 10;
}

export interface TimelineMark {
  onDate: string;
  percent: number;
  kind: TimelineKind;
  done: boolean;
  late: boolean;
  label: string;
  row: number;
  side: 'start' | 'middle' | 'end';
  entries: TimelineEntry[];
}

const LABEL_WIDTH = 25;

function labelRow(percent: number, side: TimelineMark['side'], first: number, ends: number[]): number | null {
  const start = side === 'start' ? percent : side === 'end' ? percent - LABEL_WIDTH : percent - LABEL_WIDTH / 2;
  const row = [first, 1 - first].find((each) => start >= ends[each]!);
  if (row === undefined) return null;
  ends[row] = start + LABEL_WIDTH;
  return row;
}

export function timelineMarks(entries: TimelineEntry[], span: TimelineSpan): TimelineMark[] {
  const byDate = new Map<string, TimelineEntry[]>();
  for (const entry of entries) byDate.set(entry.onDate, [...(byDate.get(entry.onDate) ?? []), entry]);
  const ends = [-LABEL_WIDTH, -LABEL_WIDTH];
  let labeled = 0;
  return [...byDate.entries()].map(([onDate, group]) => {
    const percent = placeOf(onDate, span);
    const dated = group.filter((entry) => entry.kind !== 'event');
    const named = group.find((entry) => entry.kind !== 'task');
    const side = percent < 15 ? 'start' : percent > 85 ? 'end' : 'middle';
    const row = named === undefined ? null : labelRow(percent, side, labeled % 2, ends);
    if (row !== null) labeled += 1;
    return {
      onDate,
      percent,
      kind: group.reduce((top, entry) => (KIND_RANK[entry.kind] < KIND_RANK[top] ? entry.kind : top), group[0]!.kind),
      done: dated.length > 0 && dated.every((entry) => entry.done),
      late: group.some((entry) => entry.late),
      label: row === null ? '' : named!.title,
      row: row ?? 0,
      side,
      entries: group,
    };
  });
}

export function markLabel(mark: TimelineMark): string {
  return `${longDate(mark.onDate)}: ${mark.entries.map((entry) => `${entry.kind === 'event' ? '' : `${KIND_LABEL[entry.kind]}, `}${entry.title}${entry.done ? ', done' : entry.late ? ', late' : ''}`).join('; ')}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const TICKS_SHOWN = 8;

export interface MonthTick {
  iso: string;
  label: string;
  percent: number;
}

export function monthTicks(span: TimelineSpan): MonthTick[] {
  const ticks: MonthTick[] = [];
  let year = Number(span.start.slice(0, 4));
  let month = Number(span.start.slice(5, 7));
  for (;;) {
    month += 1;
    if (month === 13) {
      month = 1;
      year += 1;
    }
    const iso = `${year}-${String(month).padStart(2, '0')}-01`;
    if (iso > span.end) break;
    ticks.push({ iso, label: `${MONTHS[month - 1]!}${month === 1 ? ` ${year}` : ''}`, percent: placeOf(iso, span) });
  }
  const step = Math.ceil(ticks.length / TICKS_SHOWN);
  return ticks.filter((_, index) => index % step === 0);
}

export function timelineSummary(entries: TimelineEntry[], today: string): string {
  const dated = entries.filter((entry) => entry.kind !== 'event');
  const late = dated.filter((entry) => entry.late).length;
  const next = entries.find((entry) => !entry.done && entry.onDate >= today);
  const parts = [`${dated.filter((entry) => entry.done).length} of ${dated.length} done`];
  if (late > 0) parts.push(`${late} late`);
  if (next !== undefined) parts.push(`next: ${next.title}, ${longDate(next.onDate)}`);
  return parts.join(', ');
}

export interface BudgetTotals {
  budgetCents: number | null;
  plannedCents: number;
  paidCents: number;
  owedCents: number;
  leftCents: number | null;
  overCents: number;
  costCents: number;
  shoppingCents: number;
  unpriced: number;
}

export function budgetTotals(project: Pick<Project, 'budgetCents' | 'costs' | 'shopping'>): BudgetTotals {
  const shopping = shoppingTotals(project.shopping);
  const costCents = project.costs.reduce((sum, cost) => sum + cost.amountCents, 0);
  const paidCosts = project.costs.filter((cost) => cost.paidAt !== null).reduce((sum, cost) => sum + cost.amountCents, 0);
  const plannedCents = costCents + shopping.listedCents;
  const paidCents = paidCosts + shopping.spentCents;
  const budgetCents = project.budgetCents;
  return {
    budgetCents,
    plannedCents,
    paidCents,
    owedCents: plannedCents - paidCents,
    leftCents: budgetCents === null ? null : budgetCents - plannedCents,
    overCents: budgetCents !== null && plannedCents > budgetCents ? plannedCents - budgetCents : 0,
    costCents,
    shoppingCents: shopping.listedCents,
    unpriced: shopping.unpriced,
  };
}

export type BudgetPartKey = 'paid' | 'owed' | 'left';

export interface BudgetPart {
  key: BudgetPartKey;
  label: string;
  cents: number;
  percent: number;
}

export function budgetScale(totals: BudgetTotals): number {
  return Math.max(totals.budgetCents ?? 0, totals.plannedCents);
}

export function budgetParts(totals: BudgetTotals): BudgetPart[] {
  const scale = budgetScale(totals);
  const parts: Array<[BudgetPartKey, string, number]> = [
    ['paid', 'Paid', totals.paidCents],
    ['owed', 'Still to pay', totals.owedCents],
    ['left', 'Left in the budget', totals.leftCents ?? 0],
  ];
  return parts.filter(([, , cents]) => cents > 0).map(([key, label, cents]) => ({ key, label, cents, percent: (cents / scale) * 100 }));
}

export function budgetMark(totals: BudgetTotals): number | null {
  return totals.overCents === 0 || totals.budgetCents === null ? null : Math.round((totals.budgetCents / totals.plannedCents) * 1000) / 10;
}

export function budgetSummary(totals: BudgetTotals): string {
  const spend = `${priceText(totals.paidCents)} paid, ${priceText(totals.owedCents)} still to pay`;
  if (totals.budgetCents === null) return `${spend}, ${priceText(totals.plannedCents)} planned. No budget amount is set.`;
  if (totals.overCents > 0) return `${spend}. ${priceText(totals.plannedCents)} planned is ${priceText(totals.overCents)} over the ${priceText(totals.budgetCents)} budget.`;
  return `${spend}, ${priceText(totals.leftCents ?? 0)} left of the ${priceText(totals.budgetCents)} budget.`;
}

export function budgetNotes(totals: BudgetTotals): string {
  const notes: string[] = [];
  if (totals.budgetCents === null) notes.push('No budget amount is set.');
  if (totals.unpriced > 0) notes.push(`${totals.unpriced} shopping ${totals.unpriced === 1 ? 'item has' : 'items have'} no price and ${totals.unpriced === 1 ? 'is' : 'are'} not counted.`);
  return notes.join(' ');
}

export function deadlinesByDate(deadlines: Deadline[]): Map<string, Deadline[]> {
  const byDate = new Map<string, Deadline[]>();
  for (const deadline of deadlines) byDate.set(deadline.onDate, [...(byDate.get(deadline.onDate) ?? []), deadline]);
  return byDate;
}

export function deadlineKind(deadline: Deadline): string {
  return deadline.kind === 'task' ? 'Task due' : 'Milestone';
}

export interface CostDraft {
  name: string;
  amount: string;
  note: string;
}

export const BLANK_COST: CostDraft = { name: '', amount: '', note: '' };

export function costInput(draft: CostDraft): { input: { name: string; amountCents: number; note: string } } | { problem: string } {
  const name = draft.name.trim();
  if (name === '') return { problem: 'Enter what the cost is for.' };
  const amountCents = parsePrice(draft.amount);
  if (amountCents === null) return { problem: 'Enter the amount as dollars and cents, such as 400 or 249.99.' };
  return { input: { name: name.slice(0, LIMITS.partnerField), amountCents, note: draft.note.trim().slice(0, LIMITS.note) } };
}

export function costDraft(cost: ProjectCost): CostDraft {
  return { name: cost.name, amount: (cost.amountCents / 100).toFixed(2), note: cost.note };
}

export function budgetInput(typed: string): { budgetCents: number | null } | { problem: string } {
  if (typed.trim() === '') return { budgetCents: null };
  const budgetCents = parsePrice(typed);
  return budgetCents === null ? { problem: 'Enter the budget as dollars and cents, such as 2000 or 1500.50.' } : { budgetCents };
}

export function milestoneInput(title: string, onDate: string): { input: { title: string; onDate: string } } | { problem: string } {
  const named = title.trim();
  if (named === '') return { problem: 'Enter what has to be reached.' };
  if (!isIsoDate(onDate)) return { problem: 'Choose the date.' };
  return { input: { title: named.slice(0, LIMITS.taskText), onDate } };
}
