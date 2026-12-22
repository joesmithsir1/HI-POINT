import { HOUSE_PROMOTION_KINDS, type CalendarInput, type HousePromotion, type HousePromotionKind, type PinInput } from '../../src/shared/api';
import { addDays, clockLabel, longDate, WEEKDAYS } from './dates';

export const DEALS_HASH = '#deals';
export const DEALS_SCREEN = 'deals';
export const DEALS_PATH = `/hi-pointe${DEALS_HASH}`;

export const KIND_TITLES: Record<HousePromotionKind, string> = {
  schedule: 'On a schedule',
  customer: 'For certain customers',
  rewards: 'Rewards program',
  bulk: 'Bulk flower',
  program: 'Programs',
};

export interface PromotionGroup {
  kind: HousePromotionKind;
  title: string;
  promotions: HousePromotion[];
}

export interface WeekDay {
  iso: string;
  weekday: string;
  isToday: boolean;
  promotions: HousePromotion[];
}

export function grouped(promotions: HousePromotion[]): PromotionGroup[] {
  return HOUSE_PROMOTION_KINDS.map((kind) => ({ kind, title: KIND_TITLES[kind], promotions: promotions.filter((promotion) => promotion.kind === kind) })).filter(
    (group) => group.promotions.length > 0,
  );
}

export function weekdayOf(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

function listed(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function dayNames(days: string): string {
  if (days === '') return '';
  if (days.length === 7) return 'Every day';
  return `Every ${listed([...days].map((day) => WEEKDAYS[Number(day)]!))}`;
}

export function hours(promotion: HousePromotion): string {
  return promotion.startsAt === '' ? '' : `${clockLabel(promotion.startsAt)} to ${clockLabel(promotion.endsAt)}`;
}

export function scheduleText(promotion: HousePromotion): string {
  return [dayNames(promotion.days), hours(promotion)].filter((part) => part !== '').join(', ');
}

export function runsOn(promotion: HousePromotion, weekday: number): boolean {
  return promotion.days.includes(String(weekday));
}

export function weekFrom(promotions: HousePromotion[], today: string): WeekDay[] {
  return [0, 1, 2, 3, 4, 5, 6].map((offset) => {
    const iso = addDays(today, offset);
    const weekday = weekdayOf(iso);
    return { iso, weekday: WEEKDAYS[weekday]!, isToday: offset === 0, promotions: promotions.filter((promotion) => runsOn(promotion, weekday)) };
  });
}

export function nextRun(promotion: HousePromotion, today: string): string {
  if (promotion.days === '') return today;
  for (let offset = 0; offset < 7; offset += 1) {
    const iso = addDays(today, offset);
    if (runsOn(promotion, weekdayOf(iso))) return iso;
  }
  return today;
}

export function everyDay(promotions: HousePromotion[]): HousePromotion[] {
  return promotions.filter((promotion) => promotion.days === '');
}

export function pinInput(promotion: HousePromotion): PinInput {
  const detail = [scheduleText(promotion), promotion.who].filter((part) => part !== '').join('. ');
  return { itemKey: `house-promotion:${promotion.id}`, title: `${promotion.name}: ${promotion.gives}`.slice(0, 200), detail: detail.slice(0, 1000), path: DEALS_PATH };
}

export function calendarInput(promotion: HousePromotion, onDate: string): CalendarInput {
  const note = [promotion.who === '' ? '' : `For: ${promotion.who}.`, promotion.startsAt === '' ? '' : `Runs ${hours(promotion)}.`, promotion.rules].filter((part) => part !== '').join(' ');
  return {
    kind: 'event',
    title: `Hi-Pointe promotion: ${promotion.name}, ${promotion.gives}`.slice(0, 200),
    onDate,
    atTime: promotion.startsAt === '' ? null : promotion.startsAt,
    note: note.slice(0, 2000),
  };
}

export function shortDate(iso: string): string {
  return longDate(iso).replace(/, \d{4}$/, '');
}
