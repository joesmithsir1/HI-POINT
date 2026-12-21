import { describe, expect, it } from 'vitest';
import { closesLate, minutesOf, openAt, opensEarly, sameEveryDay, spanOf, WEEK } from '../src/shared/store-hours';

const week = (day: string): string[] => WEEK.map(() => day);

describe('store hours', () => {
  it('reads a clock time as minutes after midnight', () => {
    expect(['12:00 AM', '12:30 AM', '8:00 AM', '12:00 PM', '1:15 PM', '11:59 PM'].map(minutesOf)).toEqual([0, 30, 480, 720, 795, 1439]);
    expect(['13:00 PM', '0:30 AM', '8 AM', '8:60 AM', 'noon', ''].map(minutesOf)).toEqual([null, null, null, null, null, null]);
    expect(minutesOf(' 9:05 pm ')).toBe(1265);
  });

  it('reads a day of hours, a closed day, a day open all hours, and one that runs past midnight', () => {
    expect(spanOf('8:00 AM to 10:00 PM')).toEqual({ opens: 480, closes: 1320 });
    expect(spanOf('10:00 AM to 1:00 AM')).toEqual({ opens: 600, closes: 1500 });
    expect(spanOf('8:00 AM to 12:00 AM')).toEqual({ opens: 480, closes: 1440 });
    expect(spanOf('Closed')).toBe('closed');
    expect(spanOf('Open 24 hours')).toEqual({ opens: 0, closes: 1440 });
    expect(['', 'Hours vary', '8:00 AM - 10:00 PM'].map(spanOf)).toEqual([null, null, null]);
  });

  it('tells whether a store is open at a time, counting late hours from the day before', () => {
    const hours = ['8:00 AM to 10:00 PM', '8:00 AM to 10:00 PM', '8:00 AM to 10:00 PM', '8:00 AM to 10:00 PM', '8:00 AM to 2:00 AM', '8:00 AM to 2:00 AM', 'Closed'];
    expect(openAt(hours, 'Monday', 7 * 60 + 59)).toBe(false);
    expect(openAt(hours, 'Monday', 8 * 60)).toBe(true);
    expect(openAt(hours, 'Monday', 22 * 60)).toBe(false);
    expect(openAt(hours, 'Friday', 23 * 60 + 30)).toBe(true);
    expect(openAt(hours, 'Saturday', 60)).toBe(true);
    expect(openAt(hours, 'Sunday', 60)).toBe(true);
    expect(openAt(hours, 'Sunday', 2 * 60)).toBe(false);
    expect(openAt(hours, 'Sunday', 12 * 60)).toBe(false);
    expect(openAt(week('Hours vary'), 'Monday', 600)).toBeNull();
    expect(openAt(hours.slice(1), 'Monday', 600)).toBeNull();
    expect(openAt(hours, 'Someday', 600)).toBeNull();
  });

  it('says whether a store opens early or closes late on any day, and whether its hours are the same every day', () => {
    const hours = ['9:00 AM to 9:00 PM', '9:00 AM to 9:00 PM', '9:00 AM to 9:00 PM', '9:00 AM to 9:00 PM', '9:00 AM to 11:00 PM', '7:00 AM to 11:00 PM', 'Closed'];
    expect([closesLate(hours, 22 * 60), closesLate(hours, 23 * 60 + 1), closesLate(week('8:00 AM to 1:00 AM'), 24 * 60)]).toEqual([true, false, true]);
    expect([opensEarly(hours, 7 * 60), opensEarly(hours, 6 * 60 + 59)]).toEqual([true, false]);
    expect([sameEveryDay(week('8:00 AM to 10:00 PM')), sameEveryDay(hours), sameEveryDay([])]).toEqual([true, false, false]);
  });
});
