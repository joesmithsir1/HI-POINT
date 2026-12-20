import { describe, expect, it } from 'vitest';
import { lineLayout, monthNumber, nearestIndex, niceTicks } from '../web/app/chart-scale';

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

  it('places each month by its date and each value by the count axis, inside the padding', () => {
    const layout = lineLayout(
      [
        { month: '2024-11', value: 0 },
        { month: '2025-01', value: 50 },
        { month: '2025-05', value: 100 },
      ],
      700,
      300,
      { top: 20, right: 60, bottom: 40, left: 40 },
    );
    expect([layout.plotWidth, layout.plotHeight]).toEqual([600, 240]);
    expect(layout.xs).toEqual([40, 240, 640]);
    expect(layout.ys).toEqual([260, 140, 20]);
    expect(layout.ticks).toEqual([
      { value: 0, y: 260 },
      { value: 50, y: 140 },
      { value: 100, y: 20 },
    ]);
    expect(layout.years).toEqual([{ year: 2025, x: 240 }]);
    expect(layout.line).toBe('M40.0 260.0 L240.0 140.0 L640.0 20.0');
    expect(layout.area).toBe('M40.0 260.0 L240.0 140.0 L640.0 20.0 L640.0 260 L40.0 260 Z');
  });

  it('centers a single month', () => {
    expect(lineLayout([{ month: '2025-03', value: 10 }], 700, 300, { top: 20, right: 60, bottom: 40, left: 40 }).xs).toEqual([340]);
  });
});
