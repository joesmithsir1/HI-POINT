import { centralIsoDate } from '../../shared/central-time';
import { awayText, stageLabel, upcomingAlerts } from '../alerts';
import { clockLabel, longDate, weekdayName } from '../dates';
import { useProjects } from '../projects-store';
import { useWorkspace } from '../workspace-store';

export function Alerts() {
  const { loaded, calendar } = useWorkspace();
  const projects = useProjects();
  const today = centralIsoDate(Math.floor(Date.now() / 1000));
  const alerts = upcomingAlerts(calendar, projects ?? [], today);

  return (
    <section class="plate alerts" aria-labelledby="alerts-title">
      <header class="alerts-head">
        <h2 id="alerts-title">Upcoming events</h2>
        <p class="basis">Events on your calendar and your event projects, from today to 3 months out.</p>
      </header>
      {loaded && projects !== null && alerts.length === 0 && <p class="empty">No events in the next 3 months.</p>}
      {alerts.length > 0 && (
        <ul class="alert-list">
          {alerts.map((alert) => (
            <li class={`alert alert-${alert.stage}`} key={alert.key}>
              <span class="alert-stage">{stageLabel(alert.stage)}</span>
              <span class="alert-text">
                <span class="alert-title">{alert.title}</span>
                <span class="alert-when">
                  {weekdayName(alert.onDate)}, {longDate(alert.onDate)}
                  {alert.atTime !== null && ` at ${clockLabel(alert.atTime)}`}
                  {alert.project && ', event project'}
                </span>
              </span>
              <span class="alert-away">{awayText(alert.days)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
