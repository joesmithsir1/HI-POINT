import { useEffect, useState } from 'preact/hooks';
import type { Weather, WeatherReport } from '../../src/shared/weather';
import { api } from './api';

const LOOK_AGAIN_MS = 15 * 60 * 1000;

let weather: Weather | null = null;
let lookedAt = 0;
const listeners = new Set<() => void>();

function keep(report: WeatherReport | null): void {
  if (report === null) return;
  weather = report.weather;
  for (const listener of listeners) listener();
}

async function look(): Promise<void> {
  if (document.hidden || Date.now() - lookedAt < LOOK_AGAIN_MS) return;
  lookedAt = Date.now();
  const saved = (await api<WeatherReport>('GET', '/api/weather')).data;
  keep(saved);
  if (saved?.stale) keep((await api<WeatherReport>('POST', '/api/weather/refresh')).data);
}

export function useWeather(): Weather | null {
  const [value, setValue] = useState(weather);
  useEffect(() => {
    const update = (): void => setValue(weather);
    const again = (): void => void look();
    listeners.add(update);
    update();
    again();
    const timer = setInterval(again, 60_000);
    document.addEventListener('visibilitychange', again);
    return () => {
      listeners.delete(update);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', again);
    };
  }, []);
  return value;
}
