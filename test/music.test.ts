import { describe, expect, it } from 'vitest';
import { clockTime, placeAfter, placeBefore, playOrder, quickClicks, trackTitle } from '../web/app/music/playlist';

describe('track titles', () => {
  it('come from the file name', () => {
    expect(trackTitle('./tracks/what-a-job.mp3')).toBe('What A Job');
    expect(trackTitle('./tracks/east_side story.MP3')).toBe('East Side Story');
  });
});

describe('play order', () => {
  it('is the folder order when shuffle is off', () => {
    expect(playOrder(4, 2, false)).toEqual([0, 1, 2, 3]);
  });

  it('keeps the current track first and plays every other track once when shuffle is on', () => {
    const order = playOrder(6, 3, true, () => 0);
    expect(order[0]).toBe(3);
    expect([...order].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(order).not.toEqual([3, 0, 1, 2, 4, 5]);
  });

  it('is empty with no tracks and one long with one', () => {
    expect(playOrder(0, 0, true)).toEqual([]);
    expect(playOrder(1, 0, true)).toEqual([0]);
  });
});

describe('moving through the order', () => {
  it('goes to the next place, and past the end only when told to wrap', () => {
    expect(placeAfter(0, 3, false)).toBe(1);
    expect(placeAfter(2, 3, false)).toBeNull();
    expect(placeAfter(2, 3, true)).toBe(0);
    expect(placeAfter(0, 1, false)).toBeNull();
    expect(placeAfter(0, 1, true)).toBe(0);
    expect(placeAfter(0, 0, true)).toBeNull();
  });

  it('goes back one place, from the first to the last', () => {
    expect(placeBefore(2, 3)).toBe(1);
    expect(placeBefore(0, 3)).toBe(2);
    expect(placeBefore(0, 0)).toBeNull();
  });
});

describe('track time', () => {
  it('reads as minutes and seconds', () => {
    expect(clockTime(0)).toBe('0:00');
    expect(clockTime(67.48)).toBe('1:07');
    expect(clockTime(600)).toBe('10:00');
    expect(clockTime(Number.NaN)).toBe('0:00');
  });
});

describe('five quick clicks', () => {
  it('fire on the fifth click inside two seconds', () => {
    const clicked = quickClicks(5, 2000);
    expect([0, 300, 600, 900, 1200].map(clicked)).toEqual([false, false, false, false, true]);
  });

  it('do not fire on four clicks, or on five slow ones', () => {
    const four = quickClicks(5, 2000);
    expect([0, 100, 200, 300].map(four)).toEqual([false, false, false, false]);
    const slow = quickClicks(5, 2000);
    expect([0, 600, 1200, 1800, 2400].map(slow)).toEqual([false, false, false, false, false]);
  });

  it('count only the last five clicks, and start over after firing', () => {
    const clicked = quickClicks(5, 2000);
    expect([0, 5000, 5100, 5200, 5300, 5400].map(clicked)).toEqual([false, false, false, false, false, true]);
    expect([5500, 5600, 5700, 5800].map(clicked)).toEqual([false, false, false, false]);
    expect(clicked(5900)).toBe(true);
  });
});
