import { useState } from 'preact/hooks';
import { useDeskHands } from '../desk-context';
import { PutOnDesk } from './PutOnDesk';
import { LIMITS, type ProjectKind, type ProjectStage, type ProjectSummary } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { progress } from '../cycle';
import { longDate } from '../dates';
import { addReadyProject, createProject, useProjects, useReadyProjects } from '../projects-store';
import { Link, navigate } from '../router';

const STAGE_LABEL: Record<ProjectStage, string> = { brainstorm: 'Brainstorm', plan: 'Plan', final: 'Finished' };
const KINDS: Array<[ProjectKind, string]> = [
  ['event', 'Event'],
  ['project', 'Project'],
];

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
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<ProjectKind>('event');
  const [eventDate, setEventDate] = useState('');
  const [status, setStatus] = useState('');
  const active = (projects ?? []).filter((project) => !project.archived);
  const saved = (projects ?? []).filter((project) => project.archived).length;

  async function start(event: Event): Promise<void> {
    event.preventDefault();
    if (title.trim() === '') return setStatus('Enter a title.');
    const created = await createProject({ kind, title, goal: '', eventDate });
    if (created === null) return setStatus('This was not started. Try again.');
    navigate(`/workspace/projects/${created.id}`);
  }

  const form = (
    <form class="calendar-form" onSubmit={(event) => void start(event)}>
      <div class="field">
        <label for="new-project-title">Title</label>
        <input id="new-project-title" type="text" maxLength={LIMITS.projectTitle} value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
      </div>
      <div class="field-row">
        <div class="field">
          <span class="field-label" id="new-project-kind">
            Type
          </span>
          <div class="segmented" role="group" aria-labelledby="new-project-kind">
            {KINDS.map(([value, label]) => (
              <button key={value} type="button" class="segment" aria-pressed={kind === value} onClick={() => setKind(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div class="field">
          <label for="new-project-date">Date (optional)</label>
          <input id="new-project-date" type="date" value={eventDate} onInput={(event) => setEventDate(event.currentTarget.value)} />
        </div>
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      <button data-hint="Starts a project or event with this title" class="button button-solid" type="submit">
        Start
      </button>
    </form>
  );

  return (
    <section id="workspace-projects" class="plate workspace-plate project-list">
      <h2>Projects and events</h2>
      <p class="basis">Plan an event or a project from first ideas to a finished plan. Open one to work on it.</p>
      {projects !== null && active.length === 0 && <p class="empty">No projects or events yet. Start the first one below.</p>}
      <ul class="items">
        {active.map((project) => (
          <ProjectCard key={project.id} project={project} />
        ))}
      </ul>
      <ReadyProjects />
      <Link class="button library-link" href="/workspace/library" hint="Opens the projects and events saved to the library">
        Library: {saved} saved
      </Link>
      {active.length === 0 ? (
        <>
          <h3 class="workspace-add">Start a project or event</h3>
          {form}
        </>
      ) : (
        <details class="company-more project-start">
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            Start a project or event
          </summary>
          {form}
        </details>
      )}
    </section>
  );
}
