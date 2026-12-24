import { useState } from 'preact/hooks';
import { useMenuFit } from '../competitors-store';
import { moveProject, nextMoves, openMoves, type OpenMove } from '../next-moves';
import { createProject, useProjects } from '../projects-store';
import { MAIN_WINDOW } from '../window-names';
import { openWorkspaceWindow } from '../workspace-window';

export function useOpenMoves(): OpenMove[] | null {
  const fit = useMenuFit();
  const projects = useProjects();
  return fit === null || projects === null ? null : openMoves(nextMoves(fit), projects);
}

function Row({ move, project }: OpenMove) {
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
      <div class="next-move-text">
        <h3>
          <a href={move.path} target={MAIN_WINDOW}>
            {move.title}
          </a>
        </h3>
        <p>{move.why}</p>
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
  const open = useOpenMoves();
  if (open === null || open.length === 0) return null;
  return (
    <section class="plate plate-marked next-moves" aria-labelledby="next-moves-title">
      <h2 id="next-moves-title">Do these first</h2>
      <ol>
        {open.map(({ move, project }) => (
          <Row key={move.id} move={move} project={project} />
        ))}
      </ol>
    </section>
  );
}
