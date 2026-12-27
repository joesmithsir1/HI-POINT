import { dayAhead, dayOf, hello, outside } from '../greeting';
import { useWeather } from '../weather-store';
import { useWorkspace } from '../workspace-store';

export function Greeting({ now, name }: { now: number; name: string }) {
  const weather = useWeather();
  const { loaded, calendar } = useWorkspace();
  const { sky, ahead, sun } = outside(now, weather);
  return (
    <div class="greeting">
      <p class="greeting-hello">{hello(now, name)}</p>
      <p class="greeting-now">{[sky, ahead, sun].filter((line) => line !== null).join(' ')}</p>
      {loaded && <p class="greeting-calendar">{dayAhead(calendar, dayOf(now))}</p>}
    </div>
  );
}
