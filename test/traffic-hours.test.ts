import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Project, Traffic, TrafficHourRow } from '../src/shared/api';
import { chartPoints, chosenDays, dailyByWeekday, hourName, hourly, peaks, rushHours } from '../web/app/traffic-hours';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const flat = (value: number): number[] => Array(24).fill(value) as number[];
const row = (direction: 'Eastbound' | 'Westbound', weekday: number, days: number, sums: number[]): TrafficHourRow => ({ direction, weekday, days, vehicleSums: sums });

describe('traffic by hour', () => {
  it('names each hour as a span a reader knows', () => {
    expect([0, 7, 11, 12, 15, 23].map(hourName)).toEqual(['Midnight to 1 AM', '7 AM to 8 AM', '11 AM to noon', 'Noon to 1 PM', '3 PM to 4 PM', '11 PM to midnight']);
  });

  it('weights each day by the days counted when days are put together', () => {
    const rows = [row('Eastbound', 1, 2, flat(400)), row('Eastbound', 2, 1, flat(500)), row('Westbound', 1, 4, flat(40)), row('Eastbound', 6, 5, flat(1000))];
    expect(hourly(rows, 'Eastbound', 'weekdays')).toEqual({ hours: flat(300), days: 3 });
    expect(hourly(rows, 'Eastbound', 6)).toEqual({ hours: flat(200), days: 5 });
    expect(hourly(rows, 'Westbound', 6)).toBeNull();
    expect(chosenDays('weekdays')).toEqual([1, 2, 3, 4, 5]);
    expect(chosenDays(7)).toEqual([7]);
  });

  it('finds the busiest morning and afternoon hour, and the hours close to the busiest', () => {
    const hours = flat(10);
    hours[7] = 100;
    hours[8] = 95;
    hours[16] = 90;
    hours[17] = 120;
    expect(peaks(hours)).toEqual({ morning: 7, afternoon: 17 });
    expect(rushHours(hours, 0.75)).toEqual([7, 8, 16, 17]);
    expect(rushHours(flat(0), 0.9)).toEqual([]);
    const noon = flat(10);
    noon[12] = 50;
    expect(peaks(noon)).toEqual({ morning: 0, afternoon: 12 });
    expect(chartPoints([0, 50, ...flat(0).slice(2)], 100, 240, 100).split(' ').slice(0, 2)).toEqual(['5,100', '15,50']);
  });
});

describe('the counter on the site', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let token: string;
  let traffic: Traffic;

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    site = createSite(database.db);
    await addAccount(database.db, 'gm', 'correct-horse-battery');
    token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    traffic = (await (await site.signedIn(token, '/api/traffic')).json()) as Traffic;
  });

  afterAll(async () => {
    await database.close();
  });

  it('serves 314 days of 2025 from both directions of the I-64 counter', () => {
    const counter = traffic.counter!;
    expect(counter).toMatchObject({ road: 'I-64', place: '0.6 miles west of McKnight Road', milesFromStore: 3.7, stations: '006002 eastbound, 006004 westbound', firstDay: '2025-01-11', lastDay: '2025-12-30', days: 314, monthsMissing: '' });
    expect(counter.rows).toHaveLength(14);
    for (const direction of ['Eastbound', 'Westbound']) expect(counter.rows.filter((entry) => entry.direction === direction).reduce((sum, entry) => sum + entry.days, 0)).toBe(314);
    expect(counter.rows.every((entry) => entry.vehicleSums.length === 24)).toBe(true);
  });

  it('shows the morning and afternoon rush on weekdays', () => {
    const rows = traffic.counter!.rows;
    const east = hourly(rows, 'Eastbound', 'weekdays')!;
    const west = hourly(rows, 'Westbound', 'weekdays')!;
    expect([east.days, peaks(east.hours), east.hours[7], east.hours[16]]).toEqual([223, { morning: 7, afternoon: 16 }, 6471, 6379]);
    expect([peaks(west.hours), west.hours[7], west.hours[15]]).toEqual([{ morning: 7, afternoon: 15 }, 6326, 6299]);
    expect(dailyByWeekday(rows).map((day) => day.vehicles)).toEqual([156045, 167717, 169124, 170037, 167910, 135041, 108829]);
  });

  it('puts the same figures in the ready-made project, and updates copies nobody has changed', async () => {
    const template = await database.db.prepare('SELECT sections FROM ready_projects WHERE id = 1').first<{ sections: string }>();
    const hours = (JSON.parse(template!.sections) as Array<{ heading: string; body: string }>)[2]!;
    expect(hours.heading).toBe('The hours');
    expect(hours.body).toContain('from 7 AM to 8 AM, 6,471 vehicles, and from 4 PM to 5 PM, 6,379 vehicles');
    expect(hours.body).toContain('from 7 AM to 8 AM, 6,326 vehicles, and from 3 PM to 4 PM, 6,299 vehicles');
    expect(hours.body).toContain('Monday 156,045. Tuesday 167,717. Wednesday 169,124. Thursday 170,037. Friday 167,910. Saturday 135,041. Sunday 108,829.');

    site.now = 1_800_000_000;
    const made = (await (await site.signedIn(token, '/api/ready-projects/1', write('POST', {}))).json()) as Project;
    const old = readFileSync(join(ROOT, 'migrations/0062_traffic_by_hour.sql'), 'utf8').match(/AND body = '((?:[^']|'')*)'/)![1]!.replace(/''/g, "'");
    const section = made.sections.find((entry) => entry.heading === 'The hours')!;
    const other = made.sections.find((entry) => entry.heading === 'The idea')!;
    await database.db.batch([
      database.db.prepare('UPDATE project_sections SET body = ?2 WHERE id = ?1').bind(section.id, old),
      database.db.prepare("UPDATE project_sections SET body = 'My own words' WHERE id = ?1").bind(other.id),
    ]);
    for (const file of ['0062_traffic_by_hour.sql', '0063_traffic_march.sql']) {
      const update = readFileSync(join(ROOT, 'migrations', file), 'utf8').split(/;\s*(?:\r?\n|$)/).find((statement) => statement.includes('UPDATE project_sections'))!;
      await database.db.prepare(update).run();
    }
    const after = (await (await site.signedIn(token, `/api/projects/${made.id}`)).json()) as Project;
    expect(after.sections.find((entry) => entry.id === section.id)!.body).toBe(hours.body);
    expect(after.sections.find((entry) => entry.id === other.id)!.body).toBe('My own words');
  });
});
