import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { skyOf, skyWords, type WeatherReport } from '../src/shared/weather';
import { HOURLY, OBSERVED, readDays, readHours, readWeather, readWeatherNow, refreshWeather, SECONDS_BETWEEN_READS, SHOWN_FOR_SECONDS } from '../src/worker/weather';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write } from './support/site';

const NOW = Date.UTC(2026, 11, 27, 18, 20) / 1000;
const icon = (code: string, part = 'day'): string => `https://api.weather.gov/icons/land/${part}/${code}?size=medium`;
const observed = (celsius: number | null, code = 'few', at = NOW - 1500): unknown => ({ properties: { timestamp: new Date(at * 1000).toISOString(), icon: icon(code), temperature: { unitCode: 'wmoUnit:degC', value: celsius } } });
const hour = (from: number, code: string, chance: number | null, temperature = 46): unknown => ({ startTime: new Date((NOW - 1200 + from * 3600) * 1000).toISOString(), temperature, temperatureUnit: 'F', icon: icon(code), probabilityOfPrecipitation: { value: chance } });
const hourly = (...periods: unknown[]): unknown => ({ properties: { periods } });

function answering(answers: Record<string, unknown>): { fetcher: (url: string, init: RequestInit) => Promise<Response>; calls: Array<[string, string | null]> } {
  const calls: Array<[string, string | null]> = [];
  return {
    calls,
    fetcher: async (url, init) => {
      calls.push([url, new Headers(init.headers).get('User-Agent')]);
      return url in answers ? Response.json(answers[url]) : new Response('no', { status: 500 });
    },
  };
}

describe('the sky words', () => {
  it('come from the weather service’s own picture of the sky, day and night', () => {
    expect(['skc', 'few', 'sct', 'bkn', 'ovc', 'wind_bkn', 'rain_showers,60', 'tsra_sct,40', 'snow', 'fog'].map((code) => skyOf(icon(code))!.words)).toEqual(['sunny', 'mostly sunny', 'partly cloudy', 'mostly cloudy', 'cloudy', 'mostly cloudy', 'rain', 'thunderstorms', 'snow', 'fog']);
    expect(skyOf(icon('skc', 'night'))!.words).toBe('clear');
    expect(['rain_fzra', 'rain_sleet', 'fzra', 'rain_snow', 'blizzard'].map((code) => skyOf(icon(code))!.falling)).toEqual(['ice', 'ice', 'ice', 'snow', 'snow']);
    expect(skyOf('')).toBeNull();
    expect(skyOf(icon('unheard_of'))).toBeNull();
  });

  it('read as a sentence', () => {
    expect(skyWords(46, skyOf(icon('few'))!)).toBe('46° and mostly sunny');
    expect(skyWords(58, skyOf(icon('rain'))!)).toBe('58° with rain');
  });
});

describe('reading the weather', () => {
  it('takes the measured temperature, and the hours from this one on', () => {
    const hours = readHours(hourly(hour(-1, 'skc', 0), hour(0, 'few', 0), hour(5, 'rain', 70, 41)), NOW);
    expect(hours.map((entry) => [entry.tempF, entry.words, entry.chance])).toEqual([[46, 'mostly sunny', 0], [41, 'rain', 70]]);
    expect(readWeatherNow(observed(7.8), hours, NOW)).toMatchObject({ tempF: 46, words: 'mostly sunny', hours });
  });

  it('uses the forecast for this hour when nothing was measured, and says nothing when there is neither', () => {
    const hours = readHours(hourly(hour(0, 'ovc', 10, 44)), NOW);
    expect(readWeatherNow(observed(null), hours, NOW)).toMatchObject({ tempF: 44, words: 'cloudy' });
    expect(readWeatherNow(observed(7.8, 'few', NOW - SHOWN_FOR_SECONDS), hours, NOW)).toMatchObject({ tempF: 44 });
    expect(readWeatherNow(null, readHours(hourly(hour(2, 'ovc', 10)), NOW), NOW)).toBeNull();
    expect(readWeatherNow({ properties: 'broken' }, readHours('broken', NOW), NOW)).toBeNull();
  });
});

describe('the week’s weather', () => {
  it('gives each St. Louis day its high, its low and rain only when it is likely in daylight', () => {
    const days = readDays(hourly(...Array.from({ length: 72 }, (_unused, index) => hour(index, index === 24 ? 'rain' : 'few', index === 24 ? 70 : 0, 30 + (index % 24)))), NOW);
    expect(days.map((day) => day.onDate)).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30']);
    expect(days.map((day) => day.falling)).toEqual([null, 'rain', null, null]);
    expect([days[1]!.highF, days[1]!.lowF]).toEqual([53, 30]);
    expect(readDays('broken', NOW)).toEqual([]);
    expect(readDays(hourly(...Array.from({ length: 240 }, (_unused, index) => hour(index, 'few', 0))), NOW)).toHaveLength(7);
  });
});

describe('the saved weather', () => {
  let database: LocalDatabase;
  beforeAll(async () => {
    database = await openLocalDatabase();
  });
  afterAll(() => database.close());
  beforeEach(async () => {
    await clearTables(database.db);
    await database.db.prepare('DELETE FROM weather').run();
  });

  it('is read at most every 30 minutes, and kept when a later read fails, until it is too old to show', async () => {
    expect(await readWeather(database.db, NOW)).toEqual({ weather: null, stale: true });
    const good = answering({ [OBSERVED]: observed(7.8), [HOURLY]: hourly(hour(0, 'few', 0)) });
    await refreshWeather(database.db, NOW, good.fetcher);
    await refreshWeather(database.db, NOW + SECONDS_BETWEEN_READS - 1, good.fetcher);
    expect(good.calls.map(([url]) => url).sort()).toEqual([HOURLY, OBSERVED].sort());
    expect(await readWeather(database.db, NOW + 60)).toMatchObject({ weather: { tempF: 46 }, stale: false });
    const later = NOW + SECONDS_BETWEEN_READS;
    expect((await readWeather(database.db, later)).stale).toBe(true);
    await refreshWeather(database.db, later, answering({}).fetcher);
    expect(await readWeather(database.db, later)).toMatchObject({ weather: { tempF: 46 }, stale: false });
    expect((await readWeather(database.db, NOW + SHOWN_FOR_SECONDS)).weather).toBeNull();
  });

  it('is given to a signed-in person, who can ask for a newer one', async () => {
    const outside = answering({ [OBSERVED]: observed(0, 'snow'), [HOURLY]: hourly() });
    const site = createSite(database.db);
    site.env.FETCH = outside.fetcher as never;
    site.now = NOW;
    await addAccount(database.db, 'gm', 'correct-horse-battery');
    const token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
    expect(((await (await site.signedIn(token, '/api/weather')).json()) as WeatherReport).stale).toBe(true);
    const response = await site.signedIn(token, '/api/weather/refresh', write('POST', {}));
    expect(response.status).toBe(200);
    expect((await response.json()) as WeatherReport).toMatchObject({ weather: { tempF: 32, falling: 'snow' }, stale: false });
    expect(outside.calls.map(([, name]) => name)).toEqual(['HiPointe/1.0', 'HiPointe/1.0']);
    expect((await site.signedIn(token, '/api/weather/refresh', write('PATCH', {}))).status).toBe(405);
  });
});
