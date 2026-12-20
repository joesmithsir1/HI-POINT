import { describe, expect, it } from 'vitest';
import { addDays, clockLabel, longDate, monthGrid, monthOf, monthTitle, shiftMonth, weekdayName } from '../web/app/dates';

describe('calendar dates', () => {
  it('lay a month out in weeks that start on Sunday', () => {
    const december = monthGrid(2026, 11);
    expect(december).toHaveLength(5);
    expect(december[0]!.map((cell) => cell.day)).toEqual([29, 30, 1, 2, 3, 4, 5]);
    expect(december[0]!.map((cell) => cell.inMonth)).toEqual([false, false, true, true, true, true, true]);
    expect(december[4]!.at(-1)).toEqual({ iso: '2027-01-02', day: 2, inMonth: false });
    for (const week of december) expect(week).toHaveLength(7);
  });

  it('use six weeks when a month needs them and four when February fits exactly', () => {
    expect(monthGrid(2027, 0)).toHaveLength(6);
    expect(monthGrid(2026, 1)).toHaveLength(4);
    expect(monthGrid(2028, 1).flat().filter((cell) => cell.inMonth)).toHaveLength(29);
  });

  it('move between months across a year end', () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth(2027, 0, -1)).toEqual({ year: 2026, month: 11 });
    expect(monthOf('2026-12-19')).toEqual({ year: 2026, month: 11 });
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('write dates as Month Day, Year and times on a 12-hour clock', () => {
    expect(longDate('2027-07-01')).toBe('July 1, 2027');
    expect(weekdayName('2026-12-19')).toBe('Saturday');
    expect(monthTitle(2026, 11)).toBe('December 2026');
    expect(clockLabel('13:30')).toBe('1:30 PM');
    expect(clockLabel('00:05')).toBe('12:05 AM');
  });
});
