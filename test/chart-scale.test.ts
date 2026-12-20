import { describe, expect, it } from 'vitest';
import { monthNumber, nearestIndex, niceTicks } from '../web/app/chart-scale';

describe('chart scale', () => {
  it('counts months so a gap between two months is its true length', () => {
    expect(monthNumber('2025-12') - monthNumber('2025-10')).toBe(2);
    expect(monthNumber('2026-01') - monthNumber('2025-12')).toBe(1);
    expect(monthNumber('2026-11') - monthNumber('2021-11')).toBe(60);
  });

  it('starts the count axis at zero and ends it at or above the highest value, in round steps', () => {
    expect(niceTicks(239)).toEqual([0, 100, 200, 300]);
    expect(niceTicks(2156)).toEqual([0, 1000, 2000, 3000]);
    expect(niceTicks(180)).toEqual([0, 50, 100, 150, 200]);
    expect(niceTicks(432)).toEqual([0, 200, 400, 600]);
    expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
    expect(niceTicks(0)).toEqual([0, 1]);
    for (const highest of [1, 7, 39, 100, 774, 1585, 9999]) {
      const ticks = niceTicks(highest);
      expect(ticks[0]).toBe(0);
      expect(ticks.at(-1)!).toBeGreaterThanOrEqual(highest);
      expect(ticks.every((tick) => Number.isInteger(tick))).toBe(true);
    }
  });

  it('finds the month nearest the pointer', () => {
    expect(nearestIndex([10, 50, 90], 0)).toBe(0);
    expect(nearestIndex([10, 50, 90], 31)).toBe(1);
    expect(nearestIndex([10, 50, 90], 29)).toBe(0);
    expect(nearestIndex([10, 50, 90], 500)).toBe(2);
  });
});
