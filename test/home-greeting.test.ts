import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { CalendarItem, CityEvent, NewsReport, ProjectSummary, Team } from '../src/shared/api';
import type { Weather } from '../src/shared/weather';
import { newestStories, recentProjects, soonest, weekAhead } from '../web/app/ahead';
import { dayAhead, dayName, hello, outside } from '../web/app/greeting';
import { sceneOf } from '../web/app/scenes';
import { MAIN_SECTIONS, REFERENCE_SECTIONS } from '../web/app/sections';
import { nextSunChange } from '../web/app/sky';

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const at = (iso: string): number => Date.parse(iso) / 1000;
const NOON = at('2026-12-27T12:20:00-06:00');

describe('sunrise and sunset in St. Louis', () => {
  it('come when the U.S. Naval Observatory says they do, within a minute and a half', () => {
    const close = (found: number, said: string): void => expect(Math.abs(found - at(said))).toBeLessThanOrEqual(90);
    expect(nextSunChange(NOON).kind).toBe('sunset');
    close(nextSunChange(NOON).at, '2026-12-27T16:47:00-06:00');
    close(nextSunChange(at('2026-12-27T03:00:00-06:00')).at, '2026-12-27T07:18:00-06:00');
  });

  it('gives the same minute all day', () => {
    const times = [0, 1, 2, 3, 3.9].map((hours) => outside(NOON + hours * 3600, null).sun);
    expect(new Set(times)).toEqual(new Set(['Sunset at 4:47 PM.']));
  });
});

describe('the greeting', () => {
  const weather = (extra: Partial<Weather> = {}): Weather => ({ words: 'mostly sunny', falling: null, haze: false, observedAt: NOON, tempF: 46, hours: [], ...extra });
  const rain = (after: number, chance: number): Weather['hours'][number] => ({ at: at('2026-12-27T12:00:00-06:00') + after * 3600, tempF: 40, chance, words: 'rain', falling: 'rain', haze: false });

  it('greet by the time of day in St. Louis and by first name', () => {
    expect([0, 5, 11, 12, 16, 17].map((hour) => hello(at('2026-12-27T00:30:00-06:00') + hour * 3600, 'Tim Kosuge'))).toEqual(['Good evening, Tim', 'Good morning, Tim', 'Good morning, Tim', 'Good afternoon, Tim', 'Good afternoon, Tim', 'Good evening, Tim']);
    expect(hello(NOON, '')).toBe('Good afternoon');
  });

  it('mention rain or snow only when it is likely and has not started', () => {
    expect(outside(NOON, weather())).toEqual({ sky: '46° and mostly sunny.', ahead: null, sun: 'Sunset at 4:47 PM.' });
    expect(outside(NOON, weather({ hours: [rain(3, 20), rain(5, 60)] })).ahead).toBe('Rain likely around 5 PM.');
    expect(outside(NOON, weather({ falling: 'rain', hours: [rain(5, 60)] })).ahead).toBeNull();
    expect(outside(NOON, null)).toMatchObject({ sky: null, ahead: null });
  });

  it('say what is on the calendar today, or that nothing is', () => {
    const item = (title: string, atTime: string | null, extra: Partial<CalendarItem> = {}): CalendarItem => ({ id: 1, kind: 'event', title, onDate: '2026-12-27', atTime, note: '', createdAt: 0, doneAt: null, copiedFrom: '', ...extra }) as CalendarItem;
    expect(dayAhead([], '2026-12-27')).toBe('Nothing on your calendar today.');
    expect(dayAhead([item('Later', '16:00'), item('First', '09:30'), item('Done', '08:00', { doneAt: 5 }), item('Other day', null, { onDate: '2026-12-28' })], '2026-12-27')).toBe('On your calendar today: First at 9:30 AM, and 1 more.');
  });
});

describe('the lists on Home', () => {
  it('hold the soonest, the newest and the last worked on', () => {
    const row = (key: string, onDate: string) => ({ key, onDate, title: key, detail: '' });
    expect(soonest([row('game', '2026-12-27'), row('late', '2027-04-01')], [row('a', '2026-12-27'), row('b', '2026-12-28')]).map((entry) => entry.key)).toEqual(['game', 'a', 'b']);
    const project = (id: number, updatedAt: number, archived = false): ProjectSummary => ({ id, updatedAt, archived }) as ProjectSummary;
    expect(recentProjects([project(1, 5), project(2, 9), project(3, 10, true), project(4, 1), project(5, 7)]).map((entry) => entry.id)).toEqual([2, 5, 1]);
    const story = (id: number, publishedAt: number) => ({ id, publishedAt, title: '', url: '', source: '' });
    expect(newestStories({ missouri: [story(1, 2)], national: [story(2, 9), story(3, 8), story(4, 7)], sources: [], stale: false } as NewsReport).map((entry) => entry.id)).toEqual([2, 3, 4, 1]);
  });

  it('name the day the way a person would', () => {
    expect(['2026-12-27', '2026-12-28', '2027-01-02'].map((day) => dayName(day, '2026-12-27'))).toEqual(['Today', 'Tomorrow', 'Sat, January 2']);
  });
});

describe('the week ahead', () => {
  const event = (name: string, startsOn: string, extra: Partial<CityEvent> = {}): CityEvent => ({ key: name, name, place: 'Zoo', startsOn, endsOn: startsOn, nearStore: true, ...extra }) as CityEvent;
  const team = { key: 'blues', name: 'Blues', games: [{ id: 1, onDate: '2026-12-29', atTime: '19:00', opponent: 'Rangers', home: true, teamScore: null, opponentScore: null }, { id: 2, onDate: '2026-12-30', atTime: null, opponent: 'Stars', home: false, teamScore: null, opponentScore: null }] } as unknown as Team;
  const mine = { id: 4, title: 'Call the grower', onDate: '2026-12-29', atTime: '09:00', doneAt: null } as CalendarItem;

  it('puts your calendar first, then home games, then events near the store, two a day', () => {
    const week = weekAhead([team], [event('Lights', '2026-12-29'), event('Far', '2026-12-29', { nearStore: false }), event('Started', '2026-12-26', { endsOn: '2026-12-28' }), event('Over', '2026-12-26'), event('Months', '2026-12-27', { endsOn: '2027-05-01' })], [mine], '2026-12-27');
    expect(week.map((day) => day.onDate)).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(week[2]).toMatchObject({ things: [{ kind: 'calendar', title: 'Call the grower', detail: '9:00 AM' }, { kind: 'game', title: 'Blues vs. Rangers', detail: '7:00 PM' }], more: 1 });
    expect(week[0]!.things.map((thing) => thing.title)).toEqual(['Started']);
    expect(week[3]!.things).toEqual([]);
  });
});

describe('Forest Park behind the pages', () => {
  const css = read('web/app/styles/ghosts.css');

  it('is three small pictures', () => {
    for (const scene of ['basin', 'museum', 'history']) {
      expect(css).toContain(`park-${scene}.webp`);
      expect(statSync(join(ROOT, `web/shared/art/park-${scene}.webp`)).size).toBeLessThan(240_000);
    }
  });

  it('is one picture at the top of a page, and none behind the skyline at the foot', () => {
    for (const id of [...MAIN_SECTIONS, ...REFERENCE_SECTIONS].map((section) => section.id).concat('ai-chat', '')) expect(css).toContain(`[data-scene='${sceneOf(id)}']`);
    for (const page of ['Shell', 'parts/PhonePage']) {
      const text = read(`web/app/${page}.tsx`);
      expect(text.match(/class="ghost [^>]*>/g)).toHaveLength(1);
      expect(text).toMatch(/ghost-top" data-scene=\{topScene\}/);
    }
    expect(css.match(/park-[a-z]+\.webp/g)).toHaveLength(3);
  });

  it('stays faint, and Home has one panel with one skyline in it, the logo’s own', () => {
    const home = read('web/app/pages/Home.tsx');
    expect(home.match(/<section class="plate/g)).toHaveLength(1);
    for (const page of [home, read('web/app/pages/PhoneHome.tsx')]) expect(page).not.toMatch(/skyline|CityWindow/);
    for (const [, faint] of css.matchAll(/opacity: ([\d.]+);/g)) expect(Number(faint)).toBeLessThanOrEqual(0.34);
  });

  it('sits behind the content and takes no taps', () => {
    expect(css).toMatch(/\.ghost \{[^}]*z-index: -1;[^}]*pointer-events: none;/);
    expect(read('web/app/pages/Home.tsx')).toContain('letterhead-ghost');
  });
});
