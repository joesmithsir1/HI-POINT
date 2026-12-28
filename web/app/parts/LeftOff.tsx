import { recentProjects } from '../ahead';
import { dayName, dayOf } from '../greeting';
import { useProjects } from '../projects-store';
import { openWorkspaceWindow } from '../workspace-window';
import { FirstLink } from './FirstLink';

export function LeftOff({ today }: { today: string }) {
  const projects = useProjects();
  const recent = recentProjects(projects ?? []);
  return (
    <section class="plate home-card" aria-labelledby="left-off-title">
      <h2 id="left-off-title">Where you left off</h2>
      {projects !== null && recent.length === 0 && (
        <>
          <p class="home-card-empty">Your workspace is empty, and ready when you are.</p>
          <FirstLink />
        </>
      )}
      <ul class="home-rows">
        {recent.map((project) => (
          <li key={project.id}>
            <span class="home-row-when">{dayName(dayOf(project.updatedAt), today)}</span>
            <button class="home-row-title" type="button" data-hint="Opens this project in your workspace" onClick={() => openWorkspaceWindow(`/workspace/projects/${project.id}`)}>
              {project.title}
            </button>
          </li>
        ))}
      </ul>
      <button class="home-card-more" type="button" data-hint="Opens your workspace in its own window" onClick={() => openWorkspaceWindow()}>
        Your workspace
      </button>
    </section>
  );
}
