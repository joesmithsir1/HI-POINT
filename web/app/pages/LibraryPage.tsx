import { useState } from 'preact/hooks';
import type { ProjectSummary } from '../../../src/shared/api';
import { libraryShelves } from '../lists';
import { ProjectCard } from '../parts/ProjectList';
import { copyProject, useProjects } from '../projects-store';
import { Link, navigate } from '../router';

function Saved({ project }: { project: ProjectSummary }) {
  const [status, setStatus] = useState('');

  async function startFrom(): Promise<void> {
    const copy = await copyProject(project.id);
    if (copy === null) return setStatus('A new one was not started. Try again.');
    navigate(`/workspace/projects/${copy.id}`);
  }

  return (
    <li class="library-entry">
      <ul class="items">
        <ProjectCard project={project} />
      </ul>
      <button data-hint="Makes a new copy in the workspace. The saved one stays in the library" class="button button-small" type="button" onClick={() => void startFrom()}>
        Start a new one from this
      </button>
      <p class="form-status" role="status">
        {status}
      </p>
    </li>
  );
}

export function LibraryPage() {
  const projects = useProjects();
  const shelves = libraryShelves(projects ?? []);
  const total = shelves.reduce((sum, shelf) => sum + shelf.projects.length, 0);

  return (
    <div class="workspace">
      <header class="workspace-head project-head">
        <Link class="button button-small project-back" href="/workspace">
          Back to the workspace
        </Link>
        <span class="arrows-mark" aria-hidden="true" />
        <h1 class="workspace-title">Library</h1>
        <p class="project-goal">Finished and set-aside projects and events are kept here. Open one to read it, to move it back to the workspace, or to start a new one from it.</p>
      </header>
      <main class="workspace-grid library-grid" id="content">
        {projects !== null && total === 0 && (
          <p class="empty">Nothing is saved to the library yet. Open a project, choose Edit details, then Save to the library.</p>
        )}
        {shelves
          .filter((shelf) => shelf.projects.length > 0)
          .map((shelf) => (
            <section class="plate workspace-plate" key={shelf.title}>
              <h2>
                {shelf.title}: {shelf.projects.length}
              </h2>
              <ul class="library-shelf">
                {shelf.projects.map((project) => (
                  <Saved key={project.id} project={project} />
                ))}
              </ul>
            </section>
          ))}
        <div class="tailpiece workspace-tailpiece" aria-hidden="true">
          <span class="tailpiece-arrows" />
        </div>
      </main>
    </div>
  );
}
