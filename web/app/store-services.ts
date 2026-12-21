import type { AreaDispensary, CompanyDetail, CompanyDetailKind, DispensaryDetailsInput, ServiceAnswer } from '../../src/shared/api';
import { WEEK, dayIndex, openAt, sameEveryDay, spanOf, type Span } from '../../src/shared/store-hours';

export const ANSWER_LABEL: Record<ServiceAnswer, string> = { yes: 'Yes', no: 'No', 'not stated': 'Not stated by the store' };

export const DETAIL_TITLES: Record<CompanyDetailKind, string> = { leader: 'Owners and leaders', partnership: 'Partnerships and causes', event: 'Events' };

export const LATE = 22 * 60;
export const EARLY = 8 * 60;
export const NEARBY_MILES = 2.5;

export type ServiceFilter = 'open' | 'drive' | 'delivery' | 'pickup' | 'late' | 'early';

export const SERVICE_FILTERS: Array<[ServiceFilter, string]> = [
  ['open', 'Open now'],
  ['drive', 'Drive-through'],
  ['delivery', 'Delivery'],
  ['pickup', 'Online order for pickup'],
  ['late', 'Open past 10:00 PM'],
  ['early', 'Open before 8:00 AM'],
];

function spans(hours: string[]): Span[] {
  return hours.map((day) => spanOf(day)).filter((span): span is Span => span !== null && span !== 'closed');
}

export function matches(dispensary: AreaDispensary, filter: ServiceFilter, weekday: string, minute: number): boolean {
  const details = dispensary.details;
  if (details === null) return false;
  if (filter === 'drive') return details.driveThrough === 'yes';
  if (filter === 'delivery') return details.delivery === 'yes';
  if (filter === 'pickup') return details.onlinePickup === 'yes';
  if (details.hours === null) return false;
  if (filter === 'open') return openAt(details.hours, weekday, minute) === true;
  if (filter === 'late') return spans(details.hours).some((span) => span.closes > LATE);
  return spans(details.hours).some((span) => span.opens < EARLY);
}

export function serviceCounts(dispensaries: AreaDispensary[], weekday: string, minute: number): Array<{ filter: ServiceFilter; label: string; count: number }> {
  return SERVICE_FILTERS.map(([filter, label]) => ({ filter, label, count: dispensaries.filter((dispensary) => matches(dispensary, filter, weekday, minute)).length }));
}

export function hoursKnown(dispensaries: AreaDispensary[]): number {
  return dispensaries.filter((dispensary) => dispensary.details?.hours != null).length;
}

export function openState(dispensary: AreaDispensary, weekday: string, minute: number): 'Open now' | 'Closed now' | '' {
  const hours = dispensary.details?.hours ?? null;
  if (hours === null) return '';
  const open = openAt(hours, weekday, minute);
  return open === null ? '' : open ? 'Open now' : 'Closed now';
}

export function weekRows(hours: string[]): Array<[string, string]> {
  if (sameEveryDay(hours)) return [['Every day', hours[0]!]];
  return WEEK.map((day, index) => [day, hours[index]!]);
}

export function isHiPointe(dispensary: AreaDispensary): boolean {
  return dispensary.license === 'DIS000210';
}

export function nearby(dispensaries: AreaDispensary[]): AreaDispensary[] {
  const home = dispensaries.filter(isHiPointe);
  const near = dispensaries
    .filter((dispensary) => dispensary.milesFromHiPointe !== null && dispensary.milesFromHiPointe <= NEARBY_MILES)
    .sort((a, b) => a.milesFromHiPointe! - b.milesFromHiPointe! || a.id - b.id);
  return [...home, ...near];
}

export const AXIS_START = 6 * 60;
export const AXIS_END = 27 * 60;

export interface HoursBar {
  from: number;
  to: number;
}

export function barOn(hours: string[], weekday: string): HoursBar | 'closed' | null {
  const today = dayIndex(weekday);
  if (today === -1 || hours.length !== 7) return null;
  const span = spanOf(hours[today]!);
  if (span === null || span === 'closed') return span;
  const from = Math.max(span.opens, AXIS_START);
  const to = span.closes - span.opens >= 24 * 60 ? AXIS_END : Math.min(span.closes, AXIS_END);
  return to > from ? { from, to } : 'closed';
}

export function percentOfAxis(minute: number): number {
  const placed = Math.min(Math.max(minute, AXIS_START), AXIS_END);
  return Math.round(((placed - AXIS_START) / (AXIS_END - AXIS_START)) * 10000) / 100;
}

export function groupedDetails(details: CompanyDetail[], companyId: number): Array<[CompanyDetailKind, CompanyDetail[]]> {
  const own = details.filter((detail) => detail.companyId === companyId);
  return (['leader', 'partnership', 'event'] as CompanyDetailKind[])
    .map((kind): [CompanyDetailKind, CompanyDetail[]] => [kind, own.filter((detail) => detail.kind === kind)])
    .filter(([, items]) => items.length > 0);
}

export function servicesLine(dispensary: AreaDispensary): string {
  const details = dispensary.details;
  if (details === null) return '';
  const offered = [details.driveThrough === 'yes' ? 'Drive-through' : '', details.delivery === 'yes' ? 'Delivery' : '', details.onlinePickup === 'yes' ? 'Online order for pickup' : ''];
  return offered.filter((part) => part !== '').join(', ');
}

export function detailsInput(known: boolean, days: string[], answers: Omit<DispensaryDetailsInput, 'hours'>): { input: DispensaryDetailsInput } | { problem: string } {
  if (!known) return { input: { ...answers, hours: null } };
  if (days.length !== 7) return { problem: 'Give hours for all seven days.' };
  const trimmed = days.map((day) => day.trim());
  const wrong = trimmed.findIndex((day) => spanOf(day) === null);
  if (wrong !== -1) return { problem: `${WEEK[wrong]}: write the hours like 8:00 AM to 10:00 PM, or Closed, or Open 24 hours.` };
  return { input: { ...answers, deliveryArea: answers.delivery === 'yes' ? answers.deliveryArea.trim() : '', hours: trimmed } };
}
