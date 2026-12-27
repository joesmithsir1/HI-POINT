export type Falling = 'rain' | 'snow' | 'ice' | 'storm' | null;

export interface SkyState {
  words: string;
  falling: Falling;
  haze: boolean;
}

export interface WeatherHour extends SkyState {
  at: number;
  tempF: number;
  chance: number;
}

export interface WeatherDay extends SkyState {
  onDate: string;
  highF: number;
  lowF: number;
}

export interface Weather extends SkyState {
  observedAt: number;
  tempF: number;
  hours: WeatherHour[];
  days?: WeatherDay[];
}

export interface WeatherReport {
  weather: Weather | null;
  stale: boolean;
}

const CLEAR: Record<string, [day: string, night: string]> = {
  skc: ['sunny', 'clear'],
  few: ['mostly sunny', 'mostly clear'],
  sct: ['partly cloudy', 'partly cloudy'],
  bkn: ['mostly cloudy', 'mostly cloudy'],
  ovc: ['cloudy', 'cloudy'],
  hot: ['hot', 'hot'],
  cold: ['cold', 'cold'],
};

const FALLING: Array<[RegExp, string, Exclude<Falling, null>]> = [
  [/^(tsra|tornado|hurricane|tropical_storm)/, 'thunderstorms', 'storm'],
  [/^blizzard$/, 'a blizzard', 'snow'],
  [/^(rain_snow|snow_sleet|snow_fzra)$/, 'a wintry mix', 'snow'],
  [/^snow$/, 'snow', 'snow'],
  [/^(rain_)?(sleet|fzra)$/, 'freezing rain', 'ice'],
  [/^rain/, 'rain', 'rain'],
];

const HAZE: Record<string, string> = { fog: 'fog', haze: 'haze', smoke: 'smoke', dust: 'dust' };

export function skyOf(icon: string): SkyState | null {
  const match = /\/(day|night)\/([a-z_]+)/.exec(icon);
  if (match === null) return null;
  const day = match[1] === 'day';
  const code = match[2]!.replace(/^wind_/, '');
  for (const [pattern, words, falling] of FALLING) if (pattern.test(code)) return { words, falling, haze: false };
  if (HAZE[code] !== undefined) return { words: HAZE[code], falling: null, haze: true };
  const clear = CLEAR[code];
  return clear === undefined ? null : { words: day ? clear[0] : clear[1], falling: null, haze: false };
}

export function skyWords(tempF: number, sky: SkyState): string {
  return `${tempF}° ${sky.falling !== null || sky.haze ? 'with' : 'and'} ${sky.words}`;
}
