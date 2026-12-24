import { useEffect, useRef, useState } from 'preact/hooks';
import { PICTURE_PATH, pictureIdOf, LIMITS, type Project, type ProjectPanel } from '../../../src/shared/api';
import { centralIsoDate } from '../../shared/central-time';
import { PANEL_TITLES } from '../board';
import { currentView } from '../desk';
import { MAIN_WINDOW } from '../window-names';
import { AddRow, IdeaRow, SectionText, TaskRow, type Change } from '../pages/ProjectPage';
import { Link } from '../router';
import { Budget, StatusBar, Timeline } from './Planning';
import { ShoppingList } from './Shopping';

const NOTE_PAUSE_MS = 1200;

export function NotePanel({ panel, change }: { panel: ProjectPanel; change: Change }) {
  const [text, setText] = useState(panel.body);
  const [status, setStatus] = useState('');
  const pause = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (pause.current !== null) clearTimeout(pause.current);
    },
    [],
  );

  async function save(written: string): Promise<void> {
    if (pause.current !== null) clearTimeout(pause.current);
    pause.current = null;
    if (written === panel.body) return;
    setStatus((await change('PATCH', `/panels/${panel.id}`, { body: written })) ? 'Saved.' : 'This was not saved. Try again.');
  }

  return (
    <>
      <label class="visually-hidden" for={`panel-note-${panel.id}`}>
        Note
      </label>
      <textarea
        id={`panel-note-${panel.id}`}
        class="board-note"
        maxLength={LIMITS.panelBody}
        placeholder="Write here. It is saved when you stop typing."
        value={text}
        onInput={(event) => {
          const written = event.currentTarget.value;
          setText(written);
          setStatus('');
          if (pause.current !== null) clearTimeout(pause.current);
          pause.current = setTimeout(() => void save(written), NOTE_PAUSE_MS);
        }}
        onBlur={(event) => void save(event.currentTarget.value)}
      />
      <p class="form-status board-status" role="status">
        {status}
      </p>
    </>
  );
}

function PlanPanel({ project }: { project: Project }) {
  return (
    <>
      {project.goal !== '' && <p class="board-detail">{project.goal}</p>}
      {project.sections.length === 0 && <p class="empty">Nothing is written yet.</p>}
      {project.sections.map((section, index) => (
        <details class="company-more plan-part" key={section.id} open={index === 0}>
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            {section.heading}
          </summary>
          <div class="project-preview-part">
            <SectionText body={section.body} />
          </div>
        </details>
      ))}
      <Link class="button button-small" href={`/workspace/projects/${project.id}`} hint="Opens the project page, where the plan is written">
        Change the plan
      </Link>
    </>
  );
}

function TasksPanel({ panel, project, change }: { panel: ProjectPanel; project: Project; change: Change }) {
  const people = [...project.members.map((member) => member.name), ...project.partners.map((partner) => partner.name)];
  return (
    <>
      <StatusBar tasks={project.tasks} />
      <AddRow id={`panel-${panel.id}-task`} label="New task" max={LIMITS.taskText} button="Add task" onAdd={(text) => change('POST', '/tasks', { text })} />
      {project.tasks.length === 0 ? <p class="empty">No tasks yet.</p> : (
        <ul class="items">
          {project.tasks.map((task) => (
            <TaskRow key={task.id} task={task} people={people} change={change} />
          ))}
        </ul>
      )}
    </>
  );
}

function IdeasPanel({ panel, project, change }: { panel: ProjectPanel; project: Project; change: Change }) {
  const shown = project.ideaList.filter((idea) => idea.status !== 'set_aside');
  const aside = project.ideaList.length - shown.length;
  return (
    <>
      <AddRow id={`panel-${panel.id}-idea`} label="New idea" max={LIMITS.ideaText} button="Add idea" onAdd={(text) => change('POST', '/ideas', { text })} />
      {shown.length === 0 ? <p class="empty">No ideas yet.</p> : (
        <ul class="items">
          {shown.map((idea) => (
            <IdeaRow key={idea.id} idea={idea} change={change} />
          ))}
        </ul>
      )}
      {aside > 0 && <p class="basis">{aside} set aside. They are on the project page.</p>}
    </>
  );
}

function MaterialsPanel({ project, change }: { project: Project; change: Change }) {
  const onBoard = new Set(project.panels.filter((panel) => panel.kind === 'material').map((panel) => panel.refKey));
  if (project.materialList.length === 0) return <p class="empty">Nothing has been saved to this project yet. Pin an item anywhere in the site and choose this project.</p>;
  return (
    <ul class="items">
      {project.materialList.map((item) => (
        <li class="item" key={item.id}>
          <p class="item-title">{item.title}</p>
          {item.detail !== '' && <p class="item-detail">{item.detail}</p>}
          <div class="item-actions">
            {!onBoard.has(item.itemKey) && (
              <button
                data-hint="Puts this one item on the desk as its own piece"
                class="button button-small"
                type="button"
                aria-label={`Put on the desk: ${item.title}`}
                onClick={() => void change('POST', '/panels', { kind: 'material', refKey: item.itemKey, title: item.title.slice(0, LIMITS.panelTitle), view: currentView() })}
              >
                Put on the desk
              </button>
            )}
            <a class="button button-small" href={item.path} target={item.path.startsWith('/') ? MAIN_WINDOW : '_blank'} rel="noopener noreferrer">
              {item.path.startsWith('/') ? 'Open in the site' : 'Open the article'}
            </a>
          </div>
        </li>
      ))}
    </ul>
  );
}

function MaterialPanel({ panel, project }: { panel: ProjectPanel; project: Project }) {
  const item = project.materialList.find((candidate) => candidate.itemKey === panel.refKey);
  if (item === undefined) return <p class="empty">This item was removed from the project.</p>;
  return (
    <>
      {item.detail !== '' && <p class="board-detail">{item.detail}</p>}
      {item.note !== '' && <p class="board-item-note">{item.note}</p>}
      <a class="button button-small" href={item.path} target={item.path.startsWith('/') ? MAIN_WINDOW : '_blank'} rel="noopener noreferrer">
        {item.path.startsWith('/') ? 'Open in the site' : 'Open the article'}
      </a>
    </>
  );
}

function PicturePanel({ panel }: { panel: ProjectPanel }) {
  const id = pictureIdOf(panel.refKey);
  const [missing, setMissing] = useState(false);
  if (id === null || missing) return <p class="empty">This picture was removed.</p>;
  return <img class="board-picture" src={PICTURE_PATH(id)} alt={panel.title} draggable={false} onError={() => setMissing(true)} />;
}

function PeoplePanel({ project }: { project: Project }) {
  return (
    <>
      <ul class="board-people">
        {project.members.map((member) => (
          <li key={`member-${member.accountId}`}>
            <span class="item-title">{member.name}</span>
            <span class="item-meta item-meta-flush">{member.isOwner ? 'Owner of this project' : 'Has access to this project'}</span>
          </li>
        ))}
        {project.partners.map((partner) => (
          <li key={`partner-${partner.id}`}>
            <span class="item-title">{partner.name}</span>
            <span class="item-meta item-meta-flush">{[partner.organization, partner.role, partner.contact].filter((part) => part !== '').join(', ')}</span>
          </li>
        ))}
      </ul>
      <p class="basis">People are added and changed on the project page.</p>
    </>
  );
}

export function PanelBody({ panel, project, change }: { panel: ProjectPanel; project: Project; change: Change }) {
  if (panel.kind === 'note') return <NotePanel panel={panel} change={change} />;
  if (panel.kind === 'plan') return <PlanPanel project={project} />;
  if (panel.kind === 'tasks') return <TasksPanel panel={panel} project={project} change={change} />;
  if (panel.kind === 'ideas') return <IdeasPanel panel={panel} project={project} change={change} />;
  if (panel.kind === 'materials') return <MaterialsPanel project={project} change={change} />;
  if (panel.kind === 'material') return <MaterialPanel panel={panel} project={project} />;
  if (panel.kind === 'shopping') return <ShoppingList id={`panel-${panel.id}-shopping`} project={project} change={change} />;
  if (panel.kind === 'picture') return <PicturePanel panel={panel} />;
  if (panel.kind === 'timeline') return <Timeline id={`panel-${panel.id}-timeline`} project={project} today={centralIsoDate(Math.floor(Date.now() / 1000))} change={change} />;
  if (panel.kind === 'budget') return <Budget id={`panel-${panel.id}-budget`} project={project} change={change} />;
  return <PeoplePanel project={project} />;
}

export function PanelTitle({ panel, change }: { panel: ProjectPanel; change: Change }) {
  const [text, setText] = useState(panel.title);
  if (panel.kind !== 'note') return <h2 class="board-panel-title">{panel.title === '' ? PANEL_TITLES[panel.kind] : panel.title}</h2>;
  return (
    <>
      <label class="visually-hidden" for={`panel-title-${panel.id}`}>
        Title of this note
      </label>
      <input
        id={`panel-title-${panel.id}`}
        class="board-panel-title board-title-input"
        type="text"
        maxLength={LIMITS.panelTitle}
        placeholder="Note"
        value={text}
        onInput={(event) => setText(event.currentTarget.value)}
        onBlur={(event) => {
          const written = event.currentTarget.value;
          if (written !== panel.title) void change('PATCH', `/panels/${panel.id}`, { title: written });
        }}
      />
    </>
  );
}
