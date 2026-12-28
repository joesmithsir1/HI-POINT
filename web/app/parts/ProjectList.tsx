import { useState } from 'preact/hooks';
import { useDeskHands } from '../desk-context';
import { PutOnDesk } from './PutOnDesk';
import type { ProjectStage, ProjectSummary } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { progress } from '../cycle';
import { longDate } from '../dates';
import { PLANS_PATH, START_PATH } from '../plans';
import { addReadyProject, useProjects, useReadyProjects } from '../projects-store';
import { Link, navigate } from '../router';

const STAGE_LABEL: Record<ProjectStage, string> = { brainstorm: 'Brainstorm', plan: 'Plan', final: 'Finished' };
export function ProjectCard({ project }: { project: ProjectSummary }) {
  const hands = useDeskHands();
  const tally = progress(project.tasksDone, project.tasksTotal);
  return (
    <li class="item">
      <Link class="project-link" href={`/workspace/projects/${project.id}`}>
        <span class="project-kind">
          {project.kind === 'event' ? 'Event' : 'Project'}
          {project.eventDate !== '' && `, ${longDate(project.eventDate)}`}
        </span>
        <span class="project-link-title" style={{ viewTransitionName: `project-${project.id}` }}>
          {project.title}
        </span>
        {project.copiedFrom !== '' && (
          <span class="copy-mark">
            Copy sent by {project.copiedFrom}, {centralDate(project.createdAt)}
          </span>
        )}
        <span class="item-meta item-meta-flush">
          Stage: {STAGE_LABEL[project.stage]}. {project.ideas} ideas, {project.materials} items of material. {project.memberNames.join(', ')}. Last changed{' '}
          {centralDate(project.updatedAt)}.
        </span>
      </Link>
      {project.tasksTotal > 0 && (
        <div class="progress-row">
          <progress max={100} value={tally.percent} aria-label={`Tasks: ${tally.label}`} />
          <span>Tasks: {tally.label}</span>
        </div>
      )}
      {hands !== null && (
        <div class="item-actions">
          <PutOnDesk offer={{ kind: 'project', refKey: String(project.id), title: project.title }} />
          <Link class="button button-small" href={`/workspace/projects/${project.id}/board`} hint="Lays this project out on the desk, in place of your own desk">
            Lay it on the desk
          </Link>
        </div>
      )}
    </li>
  );
}

function ReadyProjects() {
  const { ready, reload } = useReadyProjects();
  const [status, setStatus] = useState('');
  if (ready === null || ready.length === 0) return null;
  async function add(id: number): Promise<void> {
    const created = await addReadyProject(id);
    if (created === null) return setStatus('This was not added. Try again.');
    reload();
    navigate(`/workspace/projects/${created.id}`);
  }
  return (
    <div class="ready-projects">
      <h3 class="workspace-add">Ready-made projects</h3>
      <p class="basis">Real ideas, set up with the facts from the site that bear on them. Tasks, timeline and budget start empty.</p>
      <ul class="items">
        {ready.map((project) => (
          <li class="item" key={project.id}>
            <span class="item-title">{project.title}</span>
            <span class="item-detail">{project.goal}</span>
            <span class="item-meta item-meta-flush">
              Sections: {project.sections.join(', ')}. Material: {project.materials.length} items from the site.
            </span>
            <div class="item-actions">
              {project.projectId === null ? (
                <button data-hint="Adds this project to your workspace with its sections and material, ready to work on" class="button button-small" type="button" onClick={() => void add(project.id)}>
                  Add to my workspace
                </button>
              ) : (
                <Link class="button button-small" href={`/workspace/projects/${project.projectId}`} hint="Opens your copy of this project">
                  Open my copy
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p class="form-status" role="status">
        {status}
      </p>
    </div>
  );
}

export function ProjectList() {
  const projects = useProjects();
  const active = (projects ?? []).filter((project) => !project.archived);
  const saved = (projects ?? []).filter((project) => project.archived).length;

  return (
    <section id="workspace-projects" class="plate workspace-plate project-list">
      <h2>Projects and events</h2>
      <p class="basis">Plan an event or a project from first ideas to a finished plan. Open one to work on it.</p>
      <div class="item-actions">
        <Link class="button button-solid" href={START_PATH} hint="Helps you decide what kind of project it is, how big, why, and what goes into it">
          Start a project
        </Link>
        <Link class="button" href={PLANS_PATH} hint="Opens your ideas and long-term plans">
          Ideas and long-term plans
        </Link>
      </div>
      {projects !== null && active.length === 0 && <p class="empty">No projects or events yet.</p>}
      <ul class="items">
        {active.map((project) => (
          <ProjectCard key={project.id} project={project} />
        ))}
      </ul>
      <ReadyProjects />
      <Link class="button library-link" href="/workspace/library" hint="Opens the projects and events saved to the library">
        Library: {saved} saved
      </Link>
    </section>
  );
}
