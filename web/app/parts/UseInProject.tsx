import { useState } from 'preact/hooks';
import { BOARD_PATH } from '../board';
import { GRAB_PROJECT_KEY } from '../grab';
import { useProjects } from '../projects-store';
import { openBoardWindow } from '../workspace-window';

export interface ProjectUse {
  label: string;
  hint: string;
  done: (title: string) => string;
  run: (projectId: number) => Promise<boolean>;
  board: boolean;
}

function remembered(): string {
  try {
    return localStorage.getItem(GRAB_PROJECT_KEY) ?? '';
  } catch {
    return '';
  }
}

export function UseInProject({ id, uses }: { id: string; uses: ProjectUse[] }) {
  const projects = (useProjects() ?? []).filter((project) => !project.archived);
  const [projectId, setProjectId] = useState(remembered);
  const [status, setStatus] = useState('');
  const [boardOf, setBoardOf] = useState<number | null>(null);
  const chosen = projects.find((candidate) => String(candidate.id) === projectId);

  function choose(value: string): void {
    setProjectId(value);
    setBoardOf(null);
    try {
      localStorage.setItem(GRAB_PROJECT_KEY, value);
    } catch {
      return;
    }
  }

  async function press(use: ProjectUse): Promise<void> {
    if (chosen === undefined) return setStatus('Choose a project first.');
    const worked = await use.run(chosen.id);
    setBoardOf(worked && use.board ? chosen.id : null);
    setStatus(worked ? use.done(chosen.title) : 'This was not done. Try again.');
  }

  if (projects.length === 0) return <p class="basis">Start a project to use this in one.</p>;
  return (
    <div class="use-in-project">
      <div class="add-row">
        <label class="visually-hidden" for={id}>
          Project to use this in
        </label>
        <select id={id} value={chosen === undefined ? '' : projectId} onChange={(event) => choose(event.currentTarget.value)}>
          <option value="">Choose a project</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.title}
            </option>
          ))}
        </select>
        {uses.map((use) => (
          <button key={use.label} data-hint={use.hint} class="button button-small" type="button" onClick={() => void press(use)}>
            {use.label}
          </button>
        ))}
        {boardOf !== null && (
          <button data-hint="Opens that project’s board in its own window" class="button button-small" type="button" onClick={() => openBoardWindow(BOARD_PATH(boardOf))}>
            Open the board
          </button>
        )}
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
    </div>
  );
}
