import { useEffect, useRef, useState } from 'preact/hooks';
import { PICTURE_PATH, pictureIdOf, LIMITS, type PanelKind, type PanelRect, type Project, type ProjectPanel } from '../../../src/shared/api';
import { centralIsoDate } from '../../shared/central-time';
import { ADDABLE, NUDGES, PANEL_TITLES, boardRows, canAdd, changed, dragged, nudge, place, stacked, type Nudge, type Placed } from '../board';
import { ConfirmButton } from '../parts/ConfirmButton';
import { changeProject, useProject } from '../projects-store';
import { Link } from '../router';
import { MAIN_WINDOW } from '../workspace-window';
import { AddRow, IdeaRow, TaskRow, type Change } from './ProjectPage';
import { Budget, StatusBar, Timeline } from '../parts/Planning';
import { ShoppingList } from '../parts/Shopping';

interface Drag {
  id: number;
  mode: 'move' | 'size';
  start: PanelRect;
  fromX: number;
  fromY: number;
  columnPx: number;
  rowPx: number;
}

const NOTE_PAUSE_MS = 1200;

function NotePanel({ panel, change }: { panel: ProjectPanel; change: Change }) {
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
                data-hint="Puts this one item on the board as its own panel"
                class="button button-small"
                type="button"
                aria-label={`Put on the board: ${item.title}`}
                onClick={() => void change('POST', '/panels', { kind: 'material', refKey: item.itemKey, title: item.title.slice(0, LIMITS.panelTitle) })}
              >
                Put on the board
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

function PanelBody({ panel, project, change }: { panel: ProjectPanel; project: Project; change: Change }) {
  if (panel.kind === 'note') return <NotePanel panel={panel} change={change} />;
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

function PanelTitle({ panel, change }: { panel: ProjectPanel; change: Change }) {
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

export function BoardPage({ id }: { id: number }) {
  const { project, missing } = useProject(id);
  const [preview, setPreview] = useState<Placed[] | null>(null);
  const [status, setStatus] = useState('');
  const grid = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const unseen = project?.copyUnseen === true;

  useEffect(() => {
    if (unseen) void changeProject(id, 'POST', '/seen', {});
  }, [unseen]);

  if (missing) {
    return (
      <div class="workspace board">
        <main class="board-main" id="content">
          <p class="notice">This project does not exist, or this account has no access to it.</p>
          <Link class="button" href="/workspace">
            Back to the workspace
          </Link>
        </main>
      </div>
    );
  }
  if (project === null) {
    return (
      <div class="workspace board">
        <p class="empty project-loading">Loading the board.</p>
      </div>
    );
  }

  const change: Change = (method, path, body) => changeProject(project.id, method, path, body);
  const saved: Placed[] = project.panels.map(({ id: panelId, col, row, width, height }) => ({ id: panelId, col, row, width, height }));
  const shown = preview ?? saved;
  const rectOf = (panelId: number): Placed => shown.find((placed) => placed.id === panelId) ?? saved.find((placed) => placed.id === panelId)!;

  async function commit(next: Placed[]): Promise<void> {
    const moved = changed(saved, next);
    if (moved.length === 0) {
      setPreview(null);
      return;
    }
    setPreview(next);
    const ok = await change('POST', '/layout', { panels: moved });
    setPreview(null);
    setStatus(ok ? '' : 'The arrangement was not saved. Try again.');
  }

  function begin(event: PointerEvent, panelId: number, mode: 'move' | 'size'): void {
    if (event.button !== 0 || grid.current === null || !matchMedia('(min-width: 700px)').matches) return;
    if (mode === 'move' && (event.target as HTMLElement).closest('input, button, a, details, summary') !== null) return;
    const styles = getComputedStyle(grid.current);
    const gap = Number.parseFloat(styles.columnGap) || 0;
    const rowPx = (Number.parseFloat(styles.gridAutoRows) || 44) + gap;
    const columnPx = (grid.current.clientWidth + gap) / 12;
    drag.current = { id: panelId, mode, start: rectOf(panelId), fromX: event.clientX, fromY: event.clientY, columnPx, rowPx };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function during(event: PointerEvent): void {
    const active = drag.current;
    if (active === null) return;
    setPreview(place(saved, active.id, dragged(active.start, event.clientX - active.fromX, event.clientY - active.fromY, active.columnPx, active.rowPx, active.mode)));
  }

  function finish(): void {
    if (drag.current === null) return;
    drag.current = null;
    void commit(preview ?? saved);
  }

  function step(panelId: number, action: Nudge): void {
    void commit(place(saved, panelId, nudge(rectOf(panelId), action)));
  }

  function add(kind: PanelKind): void {
    void change('POST', '/panels', { kind }).then((ok) => setStatus(ok ? '' : 'The panel was not added. Try again.'));
  }

  const ordered = stacked(project.panels.map((panel) => ({ ...panel, ...rectOf(panel.id) })));

  return (
    <div class="workspace board">
      <header class="board-head">
        <div class="board-head-text">
          <p class="project-kind">Board</p>
          <h1 class="board-title">{project.title}</h1>
        </div>
        <div class="board-add" role="group" aria-label="Add a panel">
          <span class="board-add-label">Add a panel</span>
          {ADDABLE.filter((kind) => canAdd(kind, project.panels)).map((kind) => (
            <button key={kind} data-hint={`Adds a panel to the board: ${PANEL_TITLES[kind]}`} class="button button-small" type="button" onClick={() => add(kind)}>
              {PANEL_TITLES[kind]}
            </button>
          ))}
        </div>
        <Link class="button button-small" href={`/workspace/projects/${project.id}`}>
          Open the project page
        </Link>
      </header>
      <main class="board-main" id="content">
        <p class="form-status board-status" role="status">
          {status}
        </p>
        {project.panels.length === 0 && <p class="empty board-empty">This board is empty. Add a panel from the row at the top, then drag it by its top edge to move it and by its lower right corner to size it.</p>}
        <div class="board-grid" ref={grid} style={{ gridTemplateRows: `repeat(${boardRows(shown)}, var(--board-row))` }}>
          {ordered.map((panel) => (
            <section
              class={`plate board-panel${drag.current?.id === panel.id ? ' is-moving' : ''}`}
              key={panel.id}
              aria-label={panel.title === '' ? PANEL_TITLES[panel.kind] : panel.title}
              style={{ gridColumn: `${panel.col} / span ${panel.width}`, gridRow: `${panel.row} / span ${panel.height}` }}
            >
              <header class="board-panel-head" onPointerDown={(event) => begin(event, panel.id, 'move')} onPointerMove={during} onPointerUp={finish} onPointerCancel={finish}>
                <PanelTitle panel={panel} change={change} />
                <details class="board-arrange">
                  <summary data-hint="Moves and sizes this panel one step at a time">Arrange</summary>
                  <div class="board-arrange-steps" role="group" aria-label="Move and size this panel">
                    {NUDGES.map(([action, label]) => (
                      <button key={action} class="button button-small" type="button" data-hint={`${label}, by one step`} onClick={() => step(panel.id, action)}>
                        {label}
                      </button>
                    ))}
                  </div>
                </details>
                <ConfirmButton
                  label="Remove"
                  confirmLabel="Confirm remove"
                  describes={`the panel ${panel.title === '' ? PANEL_TITLES[panel.kind] : panel.title}. What it shows stays in the project`}
                  onConfirm={() => void change('DELETE', `/panels/${panel.id}`)}
                />
              </header>
              <div class="board-panel-body">
                <PanelBody panel={panel} project={project} change={change} />
              </div>
              <span class="board-size" aria-hidden="true" onPointerDown={(event) => begin(event, panel.id, 'size')} onPointerMove={during} onPointerUp={finish} onPointerCancel={finish} />
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
