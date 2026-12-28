import { useMemo, useState } from 'preact/hooks';
import { centralIsoDate } from '../../shared/central-time';
import { useBestTargets } from '../best-targets-store';
import { useMenuFit } from '../competitors-store';
import { useCustomerGroups } from '../customer-groups-store';
import { moveProject, nextMoves, openMoves, RANKS, type OpenMove } from '../next-moves';
import { occasions } from '../open-hours';
import { createProject, useProjects } from '../projects-store';
import { everydayMoves } from '../target-moves';
import { useTeams } from '../teams-store';
import { useTraffic } from '../traffic-store';
import { MAIN_WINDOW } from '../window-names';
import { openWorkspaceWindow } from '../workspace-window';

function useOpenMoves(): { open: OpenMove[] | null; failed: boolean } {
  const fit = useMenuFit();
  const projects = useProjects();
  const { groups, failed: groupsFailed } = useCustomerGroups();
  const { found, failed: foundFailed } = useBestTargets();
  const { traffic, failed: trafficFailed } = useTraffic();
  const { teams } = useTeams();
  const ready = fit !== null && projects !== null && groups !== null && found !== null && (traffic !== null || trafficFailed);
  const moves = useMemo(() => (ready ? nextMoves(fit, everydayMoves({ groups, found, traffic, games: occasions(teams ?? [], [], centralIsoDate(Math.floor(Date.now() / 1000))) })) : null), [ready, fit, groups, found, traffic, teams]);
  return { open: moves === null || projects === null ? null : openMoves(moves, projects), failed: groupsFailed || foundFailed };
}

function Row({ move, project, place }: OpenMove & { place: number }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function start(): Promise<void> {
    setBusy(true);
    const created = await createProject(moveProject(move));
    setBusy(false);
    setStatus(created === null ? 'The project was not started. Try again.' : '');
  }
  return (
    <li class="next-move">
      <span class="next-move-place" aria-hidden="true">
        {place}
      </span>
      <div class="next-move-text">
        <h4>{move.title}</h4>
        <details class="company-more">
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            Why, and how to do it
          </summary>
          <div class="company-more-body">
            <p>{move.why}</p>
            <ol class="move-steps">
              {move.tasks.map((task) => (
                <li key={task}>{task}</li>
              ))}
            </ol>
            <a href={move.path} target={MAIN_WINDOW}>
              See the figures behind it
            </a>
          </div>
        </details>
        {project !== null && project.tasksTotal > 0 && (
          <p class="next-move-done">
            <progress value={project.tasksDone} max={project.tasksTotal} aria-label={`${move.title}: tasks done`} />
            {project.tasksDone} of {project.tasksTotal} tasks done
          </p>
        )}
        {status !== '' && (
          <p class="notice" role="status">
            {status}
          </p>
        )}
      </div>
      {project === null ? (
        <button data-hint="Makes a project with these steps in your workspace" class="button button-small" type="button" disabled={busy} onClick={() => void start()}>
          Start
        </button>
      ) : (
        <button data-hint="Opens this in the workspace window" class="button button-small" type="button" onClick={() => openWorkspaceWindow(`/workspace/projects/${project.id}`)}>
          Open
        </button>
      )}
    </li>
  );
}

export function NextMoves() {
  const { open, failed } = useOpenMoves();
  if (failed) return <p class="notice">The list did not load. Reload this page.</p>;
  if (open === null) return <p class="empty">Putting the list in order.</p>;
  return (
    <section class="plate plate-marked next-moves" id="workspace-first" aria-labelledby="next-moves-title">
      <h2 id="next-moves-title">What to do first</h2>
      <p class="basis">In order, from the menus, the market and what is known about customers. Nothing here lowers a price. Start one and it becomes a project. Archive the project and it leaves the list.</p>
      {open.length === 0 && <p class="empty">Everything on the list has been done.</p>}
      {RANKS.map((rank) => {
        const mine = open.filter(({ move }) => move.rank === rank.id);
        return mine.length === 0 ? null : (
          <section key={rank.id} aria-label={rank.label}>
            <h3 class="next-moves-rank">{rank.label}</h3>
            <ol>
              {mine.map((each) => (
                <Row key={each.move.id} {...each} place={open.indexOf(each) + 1} />
              ))}
            </ol>
          </section>
        );
      })}
    </section>
  );
}
