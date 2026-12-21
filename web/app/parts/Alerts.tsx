import { centralIsoDate } from '../../shared/central-time';
import { awayText, stageLabel, upcomingAlerts, type EventAlert } from '../alerts';
import { clockLabel, longDate, weekdayName } from '../dates';
import { useDeadlines, useProjects } from '../projects-store';
import { useWorkspace } from '../workspace-store';
import { openWorkspaceWindow } from '../workspace-window';

const ALERTS_SHOWN = 6;

function AlertRow({ alert }: { alert: EventAlert }) {
  return (
    <li class={`alert alert-${alert.stage}`}>
      <span class="alert-stage">{stageLabel(alert.stage)}</span>
      <span class="alert-text">
        <span class="alert-title">{alert.title}</span>
        <span class="alert-when">
          {weekdayName(alert.onDate)}, {longDate(alert.onDate)}
          {alert.atTime !== null && ` at ${clockLabel(alert.atTime)}`}
          {alert.project && ', event project'}
          {alert.deadline !== null && `, ${alert.deadline === 'task' ? 'task due' : 'milestone'} in ${alert.projectTitle}`}
        </span>
      </span>
      <span class="alert-away">{awayText(alert.days)}</span>
      {alert.projectId !== null && (
        <button data-hint="Opens the project in the workspace window" class="button button-small alert-open" type="button" onClick={() => openWorkspaceWindow(`/workspace/projects/${alert.projectId}`)}>
          Open
        </button>
      )}
    </li>
  );
}

export function Alerts() {
  const { loaded, calendar } = useWorkspace();
  const projects = useProjects();
  const today = centralIsoDate(Math.floor(Date.now() / 1000));
  const deadlines = useDeadlines();
  const alerts = upcomingAlerts(calendar, projects ?? [], today, deadlines ?? []);

  return (
    <section class="plate alerts" aria-labelledby="alerts-title">
      <header class="alerts-head">
        <h2 id="alerts-title">Upcoming events and due dates</h2>
        <p class="basis">Events on your calendar, your event projects, and the open tasks and milestones in your projects, from today to 3 months out. A late task or milestone stays here until it is done.</p>
      </header>
      {loaded && projects !== null && deadlines !== null && alerts.length === 0 && <p class="empty">No events or due dates in the next 3 months.</p>}
      {alerts.length > 0 && (
        <ul class="alert-list">
          {alerts.slice(0, ALERTS_SHOWN).map((alert) => (
            <AlertRow key={alert.key} alert={alert} />
          ))}
        </ul>
      )}
      {alerts.length > ALERTS_SHOWN && (
        <details class="company-more alert-more">
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            Later: {alerts.length - ALERTS_SHOWN} more, through {longDate(alerts[alerts.length - 1]!.onDate)}
          </summary>
          <ul class="alert-list">
            {alerts.slice(ALERTS_SHOWN).map((alert) => (
              <AlertRow key={alert.key} alert={alert} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
