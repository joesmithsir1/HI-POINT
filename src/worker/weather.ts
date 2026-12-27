import { skyOf, type Weather, type WeatherDay, type WeatherHour, type WeatherReport } from '../shared/weather';
import type { Fetcher } from './ai-providers';
import { centralDay } from './daily-reads';

export const OBSERVED = 'https://api.weather.gov/stations/KSTL/observations/latest';
export const HOURLY = 'https://api.weather.gov/gridpoints/LSX/91,74/forecast/hourly';
export const SECONDS_BETWEEN_READS = 30 * 60;
export const SHOWN_FOR_SECONDS = 3 * 60 * 60;
const HOURS_KEPT = 12;
const DAYS_KEPT = 7;
const LIKELY = 50;
const DAY_FROM = 8;
const DAY_TO = 20;
const HOUR = 3600;

type Json = Record<string, unknown>;

const inside = (value: unknown): Json => (typeof value === 'object' && value !== null ? (value as Json) : {});
const numberIn = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const secondsOf = (value: unknown): number | null => {
  const at = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isNaN(at) ? null : Math.floor(at / 1000);
};

function allHours(body: unknown, now: number): WeatherHour[] {
  const periods = inside(inside(body).properties).periods;
  if (!Array.isArray(periods)) return [];
  return periods
    .flatMap((entry): WeatherHour[] => {
      const period = inside(entry);
      const at = secondsOf(period.startTime);
      const tempF = numberIn(period.temperature);
      const sky = skyOf(String(period.icon ?? ''));
      if (at === null || tempF === null || sky === null || period.temperatureUnit !== 'F') return [];
      return [{ ...sky, at, tempF: Math.round(tempF), chance: numberIn(inside(period.probabilityOfPrecipitation).value) ?? 0 }];
    })
    .filter((hour) => hour.at + HOUR > now);
}

export const readHours = (body: unknown, now: number): WeatherHour[] => allHours(body, now).slice(0, HOURS_KEPT);

export function readDays(body: unknown, now: number): WeatherDay[] {
  const days = new Map<string, WeatherHour[]>();
  for (const hour of allHours(body, now)) {
    const { date } = centralDay(hour.at);
    days.set(date, [...(days.get(date) ?? []), hour]);
  }
  return [...days].slice(0, DAYS_KEPT).map(([onDate, hours]) => {
    const light = hours.filter((hour) => centralDay(hour.at).hour >= DAY_FROM && centralDay(hour.at).hour < DAY_TO);
    const shown = light.length === 0 ? hours : light;
    const wet = shown.filter((hour) => hour.falling !== null && hour.chance >= LIKELY).sort((a, b) => b.chance - a.chance)[0];
    const { words, falling, haze } = wet ?? shown[Math.floor(shown.length / 2)]!;
    const temperatures = hours.map((hour) => hour.tempF);
    return { onDate, words, falling, haze, highF: Math.max(...temperatures), lowF: Math.min(...temperatures) };
  });
}

export function readWeatherNow(observed: unknown, hours: WeatherHour[], now: number): Weather | null {
  const properties = inside(inside(observed).properties);
  const temperature = inside(properties.temperature);
  const celsius = temperature.unitCode === 'wmoUnit:degC' ? numberIn(temperature.value) : null;
  const observedAt = secondsOf(properties.timestamp);
  const sky = skyOf(String(properties.icon ?? ''));
  if (celsius !== null && observedAt !== null && sky !== null && now - observedAt < SHOWN_FOR_SECONDS) return { ...sky, observedAt, tempF: Math.round(celsius * 1.8 + 32), hours };
  const hour = hours[0];
  if (hour === undefined || hour.at > now) return null;
  return { words: hour.words, falling: hour.falling, haze: hour.haze, observedAt: hour.at, tempF: hour.tempF, hours };
}

async function readJson(url: string, fetcher: Fetcher): Promise<unknown> {
  try {
    const response = await fetcher(url, { headers: { Accept: 'application/geo+json' }, signal: AbortSignal.timeout(8_000) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

interface Row {
  triedAt: number;
  readAt: number | null;
  report: string;
}

const savedRow = (db: D1Database): Promise<Row | null> => db.prepare('SELECT tried_at AS triedAt, read_at AS readAt, report FROM weather WHERE id = 1').first<Row>();

export async function readWeather(db: D1Database, now: number): Promise<WeatherReport> {
  const row = await savedRow(db);
  const current = row !== null && row.readAt !== null && now - row.readAt < SHOWN_FOR_SECONDS;
  return { weather: current ? (JSON.parse(row.report) as Weather) : null, stale: row === null || now - row.triedAt >= SECONDS_BETWEEN_READS };
}

export async function refreshWeather(db: D1Database, now: number, fetcher: Fetcher): Promise<void> {
  const row = await savedRow(db);
  if (row !== null && now - row.triedAt < SECONDS_BETWEEN_READS) return;
  const [observed, hourly] = await Promise.all([readJson(OBSERVED, fetcher), readJson(HOURLY, fetcher)]);
  const weather = readWeatherNow(observed, readHours(hourly, now), now);
  if (weather === null) {
    await db.prepare('INSERT INTO weather (id, tried_at) VALUES (1, ?1) ON CONFLICT (id) DO UPDATE SET tried_at = excluded.tried_at').bind(now).run();
    return;
  }
  await db
    .prepare('INSERT INTO weather (id, tried_at, read_at, report) VALUES (1, ?1, ?1, ?2) ON CONFLICT (id) DO UPDATE SET tried_at = excluded.tried_at, read_at = excluded.read_at, report = excluded.report')
    .bind(now, JSON.stringify({ ...weather, days: readDays(hourly, now) }))
    .run();
}
