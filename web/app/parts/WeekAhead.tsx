import { weekAhead } from '../ahead';
import { longDate, weekdayName } from '../dates';
import { Link } from '../router';
import { useTeams } from '../teams-store';
import { useWeather } from '../weather-store';
import { useWorkspace } from '../workspace-store';
import { useCityEvents } from './InStLouis';
import { SkyIcon } from './SkyIcon';

export function WeekAhead({ today }: { today: string }) {
  const { teams } = useTeams();
  const { calendar } = useWorkspace();
  const events = useCityEvents();
  const weather = useWeather();
  const days = weekAhead(teams ?? [], events, calendar, today);
  return (
    <section class="plate week-ahead" aria-labelledby="week-ahead-title">
      <header class="section-plate-head">
        <h2 id="week-ahead-title">Your week in St. Louis</h2>
        <Link class="home-card-more" href="/st-louis-events">
          Every event
        </Link>
      </header>
      <ol class="week-days">
        {days.map((day) => {
          const sky = weather?.days?.find((each) => each.onDate === day.onDate);
          return (
            <li key={day.onDate} class={day.onDate === today ? 'is-today' : undefined}>
              <p class="week-day">
                <time datetime={day.onDate} title={longDate(day.onDate)}>
                  {day.onDate === today ? 'Today' : weekdayName(day.onDate).slice(0, 3)}
                </time>
                <span>{Number(day.onDate.slice(8))}</span>
              </p>
              {sky !== undefined && (
                <p class="week-sky" title={sky.words}>
                  <SkyIcon sky={sky} />
                  <span class="visually-hidden">{sky.words}. High and low: </span>
                  <span>
                    <b>{day.onDate === today ? Math.max(sky.highF, weather!.tempF) : sky.highF}°</b> {sky.lowF}°
                  </span>
                </p>
              )}
              <ul>
                {day.things.map((thing) => (
                  <li key={thing.key} class={`is-${thing.kind}`}>
                    <span>{thing.title}</span>
                    <small>{thing.detail}</small>
                  </li>
                ))}
              </ul>
              {day.more > 0 && <p class="week-more">{day.more} more</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
