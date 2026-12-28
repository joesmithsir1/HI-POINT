import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { PICTURE_REF, pictureIdOf, type PanelKind, type Project, type ProjectPanel } from '../../../src/shared/api';
import { ADDABLE, canAdd, PANEL_TITLES, projectParts } from '../board';
import { useAsCurrent } from '../current-project';
import { currentView, type Placed } from '../desk';
import { DESK_OPEN_EVENT, DeskContext, type DeskHands, type DeskOffer } from '../desk-context';
import { addDeskPiece, arrangeDesk, removeDeskPiece, useDesk } from '../desk-store';
import { PLANS_PATH, START_PATH } from '../plans';
import { changeProject, putOnBoard, useProject, useProjects } from '../projects-store';
import { aiOn, useAiSettings } from '../ai-store';
import { usePhone } from '../phone';
import { navigate, useTrail } from '../router';
import { Alerts } from '../parts/Alerts';
import { Contacts } from '../parts/Contacts';
import { CopyNotices } from '../parts/CopyNotices';
import { DeskAi } from '../parts/DeskAi';
import { DeskIcon, type DeskTool } from '../parts/DeskIcon';
import { DeskPieceBody, DeskPieceTitle, deskLabel } from '../parts/DeskPieces';
import { DeskSurface, type DeskItem } from '../parts/DeskSurface';
import { HousePromotions } from '../parts/HousePromotions';
import { IdeaRolodex } from '../parts/IdeaRolodex';
import { NavIcon } from '../parts/NavIcon';
import { PhonePage } from '../parts/PhonePage';
import { NextMoves } from '../parts/NextMoves';
import { PanelBody, PanelTitle } from '../parts/ProjectPanels';
import { SaveWindow } from '../parts/SaveWindow';
import { ProjectList } from '../parts/ProjectList';
import { ProjectShapePanel } from '../parts/ProjectShapePanel';
import { SavedScenarios } from '../parts/SavedScenarios';
import { SaveMark } from '../parts/SaveMark';
import { openScreen, Screen, Screens } from '../parts/Screens';
import { SendWorkspace } from '../parts/SendWorkspace';
import { WorkLists } from '../parts/WorkLists';
import { WorkspaceSearch } from '../parts/WorkspaceSearch';
import { CalendarDrawer, JournalDrawer, SavedDrawer, TodosDrawer } from '../parts/WorkspaceDrawers';
import { WorkspaceName } from '../parts/WorkspaceName';
import { useWorkspace } from '../workspace-store';
import { MAIN_WINDOW } from '../window-names';

interface ToolSpec {
  id: DeskTool;
  label: string;
  hint: string;
  sections: string[];
}

const GATHER: ToolSpec[] = [
  { id: 'first', label: 'Do first', hint: 'What to do first, in order', sections: ['workspace-first'] },
  { id: 'ai', label: 'AI', hint: 'Helps with what is on the desk, using everything in the site', sections: [] },
  { id: 'search', label: 'Search', hint: 'Searches everything in the workspace', sections: ['workspace-search'] },
  { id: 'pins', label: 'Saved', hint: 'Words, links and pictures you kept for any project', sections: ['workspace-pins', 'workspace-pictures'] },
  { id: 'ideas', label: 'Idea cards', hint: 'The idea cards', sections: ['workspace-ideas'] },
  { id: 'contacts', label: 'Contacts', hint: 'Your contacts', sections: ['workspace-contacts'] },
  { id: 'promotions', label: 'Promotions', hint: 'Hi-Pointe promotions', sections: [] },
  { id: 'scenarios', label: 'Scenarios', hint: 'Scenarios saved from the regulations tab', sections: ['workspace-scenarios'] },
];

const PLAN: ToolSpec[] = [
  { id: 'plans', label: 'Plans', hint: 'Opens your ideas and long-term plans', sections: [] },
  { id: 'projects', label: 'Projects', hint: 'Projects and events', sections: ['workspace-projects'] },
  { id: 'lists', label: 'Lists', hint: 'Your work lists', sections: ['workspace-lists'] },
  { id: 'todos', label: 'To-dos', hint: 'Your to-do list', sections: ['workspace-todos'] },
  { id: 'calendar', label: 'Calendar', hint: 'Reminders and your schedule', sections: ['workspace-reminders', 'workspace-schedule'] },
  { id: 'journal', label: 'Journal', hint: 'Your journal', sections: ['workspace-journal'] },
  { id: 'alerts', label: 'Due dates', hint: 'Upcoming events and due dates', sections: [] },
  { id: 'send', label: 'Send', hint: 'Sends a copy of your workspace to someone', sections: ['workspace-send'] },
];

const SPACE: ToolSpec = { id: 'space', label: 'Project', hint: 'Opens the project, with its picture and its spots', sections: [] };
const MINE: ToolSpec = { id: 'mine', label: 'Yours', hint: 'Your lists, to-dos, calendar and the rest, which are not part of this project', sections: [] };
const PERSONAL: DeskTool[] = ['first', 'search'];

const PANELS: ToolSpec = { id: 'panels', label: 'Pieces', hint: 'Puts the plan, the tasks, the budget and the other pieces of this project on the desk', sections: [] };

const TOOL_TITLES: Record<DeskTool, string> = {
  first: 'What to do first',
  ai: 'AI',
  search: 'Search the workspace',
  pins: 'Saved',
  ideas: 'Idea cards',
  space: 'The project',
  mine: 'Yours, not this project’s',
  contacts: 'Contacts',
  promotions: 'Hi-Pointe promotions',
  scenarios: 'Scenarios',
  panels: 'This project',
  plans: 'Ideas and long-term plans',
  projects: 'Projects and events',
  lists: 'Lists',
  todos: 'To-do list',
  calendar: 'Calendar',
  journal: 'Journal',
  alerts: 'Upcoming events and due dates',
  send: 'Send a copy',
};

function DrawerBody({ tool, project, onOpen }: { tool: DeskTool; project: Project | null; onOpen: (tool: DeskTool) => void }) {
  switch (tool) {
    case 'first':
      return <NextMoves />;
    case 'ai':
      return <DeskAi project={project} />;
    case 'search':
      return <WorkspaceSearch />;
    case 'pins':
      return <SavedDrawer />;
    case 'ideas':
      return <IdeaRolodex />;
    case 'contacts':
      return <Contacts />;
    case 'promotions':
      return <HousePromotions compact />;
    case 'scenarios':
      return <SavedScenarios />;
    case 'panels':
      return project === null ? null : <ProjectTools project={project} />;
    case 'plans':
    case 'space':
      return null;
    case 'mine':
      return <Yours onOpen={onOpen} />;
    case 'projects':
      return <ProjectList />;
    case 'lists':
      return <WorkLists />;
    case 'todos':
      return <TodosDrawer />;
    case 'calendar':
      return <CalendarDrawer />;
    case 'journal':
      return <JournalDrawer />;
    case 'alerts':
      return <Alerts />;
    case 'send':
      return <SendWorkspace />;
  }
}

const YOURS: ToolSpec[] = [...GATHER.filter((tool) => PERSONAL.includes(tool.id)), ...PLAN];

function Yours({ onOpen }: { onOpen: (tool: DeskTool) => void }) {
  return (
    <div class="front-reference desk-yours">
      {YOURS.map((tool) => (
        <button key={tool.id} class="front-app" type="button" data-hint={tool.hint} onClick={() => onOpen(tool.id)}>
          <DeskIcon tool={tool.id} />
          <span>{tool.label}</span>
        </button>
      ))}
    </div>
  );
}

function ProjectTools({ project }: { project: Project }) {
  const [status, setStatus] = useState('');
  function add(kind: (typeof ADDABLE)[number]): void {
    void changeProject(project.id, 'POST', '/panels', { kind, view: currentView() }).then((ok) => setStatus(ok ? `${PANEL_TITLES[kind]} is on the desk.` : 'This was not added. Try again.'));
  }
  return (
    <>
    <ProjectShapePanel project={project} change={(method, path, body) => changeProject(project.id, method, path, body)} />
    <section class="plate workspace-plate desk-project-tools">
      <h2>Put on the desk</h2>
      <p class="basis">Each part of the project can sit on the desk once. Notes can be added as often as needed. Everything in the tools on the left has its own Add to this project button.</p>
      <div class="desk-add-grid" role="group" aria-label="Parts of the project">
        {ADDABLE.map((kind) => (
          <button key={kind} data-hint={`Puts this part of the project on the desk: ${PANEL_TITLES[kind]}`} class="button" type="button" disabled={!canAdd(kind, project.panels)} onClick={() => add(kind)}>
            {PANEL_TITLES[kind]}
          </button>
        ))}
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      <a class="button button-small" href={`/workspace/projects/${project.id}`} data-hint="Opens the full project page" onClick={(event) => (event.preventDefault(), navigate(`/workspace/projects/${project.id}`))}>
        Open the project page
      </a>
    </section>
    </>
  );
}

function Rail({ side, tools, open, onOpen }: { side: 'left' | 'right'; tools: ToolSpec[]; open: DeskTool | null; onOpen: (tool: DeskTool) => void }) {
  return (
    <nav class={`desk-rail is-${side}`} aria-label={side === 'left' ? 'Tools to gather from' : 'Tools to plan with'}>
      {tools.map((tool) => (
        <button
          key={tool.id}
          id={`desk-tool-${tool.id}`}
          data-hint={tool.hint}
          class="desk-tool"
          type="button"
          aria-expanded={open === tool.id}
          aria-controls="desk-drawer"
          onClick={() => onOpen(tool.id)}
        >
          <DeskIcon tool={tool.id} />
          <span class="desk-tool-label">{tool.label}</span>
        </button>
      ))}
    </nav>
  );
}

function Drawer({ tool, side, onClose, children }: { tool: DeskTool; side: 'left' | 'right'; onClose: () => void; children: ComponentChildren }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('.desk-drawer-close')?.focus();
  }, [tool]);
  return (
    <div id="desk-drawer" ref={panel} class={`desk-drawer is-${side}`} data-single={tool === 'calendar' || tool === 'promotions' || tool === 'panels' ? undefined : ''} role="dialog" aria-modal="false" aria-labelledby="desk-drawer-title">
      <header class="desk-drawer-head">
        <DeskIcon tool={tool} />
        <h2 id="desk-drawer-title">{TOOL_TITLES[tool]}</h2>
        <button data-hint="Folds this tool back into the edge of the desk" class="button button-small desk-drawer-close" type="button" onClick={onClose}>
          Close
        </button>
      </header>
      <div class="desk-drawer-body">{children}</div>
    </div>
  );
}

const wholePart = (kind: PanelKind): ProjectPanel => ({ id: 0, kind, refKey: '', title: '', body: '', col: 1, row: 1, width: 4, height: 4, x: 0, y: 0, w: 360, h: 240, z: 0 });

interface FrameProps {
  name: string;
  title: string;
  projectId: number | null;
  project: Project | null;
  hands: DeskHands | null;
  noteReady: boolean;
  pieces: number;
  onNewNote: () => Promise<boolean>;
  children: ComponentChildren;
}

function DeskFrame({ name, title, projectId, project, hands, noteReady, pieces, onNewNote, children }: FrameProps) {
  const projects = useProjects();
  const [open, setOpen] = useState<DeskTool | null>(null);
  const [status, setStatus] = useState('');
  const ai = aiOn(useAiSettings());
  const phone = usePhone();
  const trail = useTrail();
  const left = GATHER.filter((tool) => (ai || tool.id !== 'ai') && (projectId === null || !PERSONAL.includes(tool.id)));
  const right = projectId === null ? PLAN : [SPACE, PANELS, MINE];
  const yours = projectId === null ? [] : YOURS;
  const all = [...left, ...right, ...yours];
  const parts = project === null ? [] : projectParts(project);
  const side: 'left' | 'right' = open !== null && left.some((tool) => tool.id === open) ? 'left' : 'right';

  function close(): void {
    const was = open;
    setOpen(null);
    if (was !== null) document.getElementById(`desk-tool-${was}`)?.focus();
  }

  function toggle(tool: DeskTool): void {
    if (tool === 'plans') return navigate(PLANS_PATH);
    if (tool === 'space') return navigate(`/workspace/projects/${projectId}`);
    setOpen((current) => (current === tool ? null : tool));
  }

  function openSection(id: string): boolean {
    const clean = id.replace(/^#/, '');
    const tool = all.find((entry) => entry.sections.includes(clean));
    if (tool === undefined) return false;
    if (phone) openScreen(trail, 0, tool.id);
    else setOpen(tool.id);
    setTimeout(() => document.getElementById(clean)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    return true;
  }

  useEffect(() => {
    if (location.hash !== '') openSection(location.hash);
  }, []);

  useEffect(() => {
    const listen = (event: Event): void => {
      if (openSection(String((event as CustomEvent).detail))) event.preventDefault();
    };
    const escape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close();
    };
    addEventListener(DESK_OPEN_EVENT, listen);
    addEventListener('keydown', escape);
    return () => {
      removeEventListener(DESK_OPEN_EVENT, listen);
      removeEventListener('keydown', escape);
    };
  });

  const groups =
    projectId === null
      ? [
          { title: 'Gather', tools: left },
          { title: 'Plan', tools: right },
        ]
      : [
          { title: 'For this project', tools: [SPACE, PANELS, ...left] },
          { title: 'Yours, not this project’s', tools: yours },
        ];
  const current = projectId === null ? 'mine' : String(projectId);
  const choices = (projects ?? []).filter((entry) => !entry.archived);

  const picker = (
    <>
      <label class="visually-hidden" for="desk-choice">
        What is on the desk
      </label>
      <select
        id="desk-choice"
        class="desk-choice"
        value={current}
        onChange={(event) => {
          const value = event.currentTarget.value;
          navigate(value === 'mine' ? '/workspace' : projectId === null ? `/workspace/projects/${value}` : `/workspace/projects/${value}/board`);
        }}
      >
        <option value="mine">My desk</option>
        {choices.map((entry) => (
          <option key={entry.id} value={String(entry.id)}>
            {entry.title}
          </option>
        ))}
      </select>
      {project !== null && <WorkspaceName key={project.id} project={project} />}
    </>
  );
  const newNote = (
    <>
      <button data-hint="Helps you decide what kind of project it is, how big, why, and what goes into it" class="button" type="button" onClick={() => navigate(START_PATH)}>
        Start a project
      </button>
      <button data-hint="Puts a blank note on the desk" class="button button-solid" type="button" disabled={!noteReady} onClick={() => void onNewNote().then((ok) => setStatus(ok ? '' : 'The note was not added. Try again.'))}>
        New note
      </button>
      <p class="form-status desk-bar-status" role="status">
        {status}
      </p>
    </>
  );

  if (phone) {
    return (
      <DeskContext.Provider value={hands}>
        <PhonePage tab="workspace" title={title} root={projectId === null}>
          <h1 class="visually-hidden">{title}</h1>
          <Screens
            menu={(show) => (
              <div class="phone-desk">
                <CopyNotices onOpen={navigate} />
                <div class="phone-desk-top">{picker}</div>
                <button data-hint="Helps you decide what kind of project it is, how big, why, and what goes into it" class="button button-solid phone-start" type="button" onClick={() => navigate(START_PATH)}>
                  Start a project
                </button>
                {parts.length > 0 && (
                  <ul class="screen-menu is-rows" aria-label="Parts of this project">
                    {parts.map(({ kind, detail }) => (
                      <li key={kind}>
                        <button class="screen-link" type="button" onClick={() => show(`part-${kind}`)}>
                          <span class="screen-link-title">{PANEL_TITLES[kind]}</span>
                          <span class="screen-link-detail">{detail}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <button class="today-tile phone-desk-open" type="button" onClick={() => show('desk')}>
                  <span class="today-tile-title">
                    <NavIcon id="workspace" />
                    On the desk
                  </span>
                  <span class="today-tile-figure">{pieces}</span>
                  <span class="today-tile-detail">{pieces === 1 ? 'piece' : 'pieces'} gathered. Open to read, move and add notes</span>
                </button>
                {groups.map(({ title: heading, tools }) => (
                  <section key={heading} aria-label={heading}>
                    <h2 class="phone-heading">{heading}</h2>
                    <div class="front-reference">
                      {tools.map((tool) => (
                        <button key={tool.id} class="front-app" type="button" onClick={() => (tool.id === 'plans' || tool.id === 'space' ? toggle(tool.id) : show(tool.id))}>
                          <DeskIcon tool={tool.id} />
                          <span>{tool.label}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          >
            <Screen id="desk" title="On the desk">
              <div class="phone-desk-bar">
                <SaveMark />
                {newNote}
              </div>
              {children}
            </Screen>
            {project !== null &&
              parts.map(({ kind }) => (
                <Screen key={kind} id={`part-${kind}`} title={PANEL_TITLES[kind]}>
                  <section class="plate workspace-plate">
                    <PanelBody panel={wholePart(kind)} project={project} change={(method, path, body) => changeProject(project.id, method, path, body)} />
                  </section>
                </Screen>
              ))}
            {all.filter((tool) => !['plans', 'space', 'mine'].includes(tool.id)).map((tool) => (
              <Screen key={tool.id} id={tool.id} title={TOOL_TITLES[tool.id]}>
                <div class="phone-tool">
                  <DrawerBody tool={tool.id} project={project} onOpen={toggle} />
                </div>
              </Screen>
            ))}
          </Screens>
        </PhonePage>
      </DeskContext.Provider>
    );
  }

  return (
    <DeskContext.Provider value={hands}>
      <div class={`desk${open === null ? '' : ` has-drawer is-${side}-open`}`}>
        <header class="desk-bar">
          <a class="neon" href="/" target={MAIN_WINDOW} aria-label="Hi-Pointe Cannabis, Home" data-hint="Opens the main site">
            <span class="neon-word" aria-hidden="true">
              HI-POINTE
            </span>
          </a>
          <div class="desk-bar-text">
            <p class="desk-owner">{name}</p>
            <h1 class="desk-title">{title}</h1>
          </div>
          <SaveMark />
          {picker}
          {newNote}
        </header>
        <div class="desk-notices">
          <CopyNotices onOpen={navigate} />
        </div>
        <Rail side="left" tools={left} open={open} onOpen={toggle} />
        <main class="desk-main" id="content" onPointerDown={(event) => open !== null && (event.target as HTMLElement).closest('.desk-drawer') === null && setOpen(null)}>
          <span class="desk-ghost" aria-hidden="true" />
          {children}
          {open !== null && (
            <Drawer tool={open} side={side} onClose={close}>
              <DrawerBody tool={open} project={project} onOpen={toggle} />
            </Drawer>
          )}
        </main>
        <Rail side="right" tools={right} open={open} onOpen={toggle} />
        <SaveWindow />
      </div>
    </DeskContext.Provider>
  );
}

function MyDesk({ name }: { name: string }) {
  const desk = useDesk();
  const { failed, loaded } = useWorkspace();
  const hands: DeskHands = {
    inProject: false,
    can: () => true,
    placed: (offer) => desk?.pieces.some((piece) => piece.kind === offer.kind && piece.refKey === offer.refKey) === true,
    place: (offer) => addDeskPiece({ kind: offer.kind, refKey: offer.refKey, title: offer.title }),
  };
  const items: DeskItem[] = (desk?.pieces ?? []).map((piece) => ({
    id: piece.id,
    place: { x: piece.x, y: piece.y, w: piece.w, h: piece.h, z: piece.z },
    label: deskLabel(piece),
    kind: piece.kind,
    head: <DeskPieceTitle piece={piece} />,
    body: <DeskPieceBody piece={piece} />,
  }));
  return (
    <DeskFrame name={name} title="Workspace" projectId={null} project={null} hands={hands} noteReady={desk !== null} pieces={items.length} onNewNote={() => addDeskPiece({ kind: 'note' })}>
      {desk === null ? (
        <p class="empty desk-notice">{failed && !loaded ? 'The desk did not load. Reload this page.' : 'Loading the desk.'}</p>
      ) : (
        <DeskSurface
          items={items}
          empty={
            <>
              <h2>The desk is clear.</h2>
              <p>Open a tool at the edge of the desk and put what you need on the desk: a project, a list, a contact, a picture, an idea card, the to-do list. Start a note from the top. Drag a piece by its top edge and size it from its lower right corner.</p>
            </>
          }
          onArrange={arrangeDesk}
          onRemove={(id) => void removeDeskPiece(id)}
        />
      )}
    </DeskFrame>
  );
}

function ProjectDesk({ name, projectId }: { name: string; projectId: number }) {
  const { project, missing } = useProject(projectId);
  const unseen = project?.copyUnseen === true;

  useEffect(() => {
    if (unseen) void changeProject(projectId, 'POST', '/seen', {});
  }, [unseen]);

  useAsCurrent(project?.id ?? null);

  const change = (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> => changeProject(projectId, method, path, body);
  const hands: DeskHands | null =
    project === null
      ? null
      : {
          inProject: true,
          can: (offer) => offer.kind === 'picture' || offer.pin !== undefined,
          placed: (offer: DeskOffer) =>
            offer.kind === 'picture'
              ? project.panels.some((panel) => panel.kind === 'picture' && pictureIdOf(panel.refKey) === Number(offer.refKey))
              : offer.kind === 'contact'
                ? project.partners.some((partner) => partner.name === offer.title)
                : project.panels.some((panel) => panel.kind === 'material' && panel.refKey === offer.pin?.itemKey),
          place: async (offer: DeskOffer) => {
            if (offer.kind === 'contact') {
              if (offer.partner === undefined || !(await change('POST', '/partners', offer.partner))) return false;
              return project.panels.some((panel) => panel.kind === 'partners') || change('POST', '/panels', { kind: 'partners', view: currentView() });
            }
            if (offer.kind === 'picture') {
              const picture = { kind: 'picture', refKey: PICTURE_REF(Number(offer.refKey)), title: offer.title };
              return (await change('POST', '/things', { ...picture, spot: null })) && change('POST', '/panels', { ...picture, view: currentView() });
            }
            const worked = await putOnBoard(projectId, offer.pin!, currentView());
            const spot = offer.kind === 'promotion' ? project.spots.find((entry) => entry.kind === 'promotion') : undefined;
            if (worked && spot !== undefined) await change('POST', '/things', { kind: 'material', refKey: offer.pin!.itemKey, title: offer.pin!.title, detail: offer.pin!.detail, spot: spot.spot });
            return worked;
          },
        };

  let surface: ComponentChildren;
  if (missing) {
    surface = <p class="notice desk-notice">This project does not exist, or this account has no access to it.</p>;
  } else if (project === null) {
    surface = <p class="empty desk-notice">Loading the project.</p>;
  } else {
    const items: DeskItem[] = project.panels.map((panel) => ({
      id: panel.id,
      place: { x: panel.x, y: panel.y, w: panel.w, h: panel.h, z: panel.z },
      label: panel.title === '' ? PANEL_TITLES[panel.kind] : panel.title,
      kind: panel.kind,
      head: <PanelTitle panel={panel} change={change} />,
      body: <PanelBody panel={panel} project={project} change={change} />,
    }));
    surface = (
      <DeskSurface
        items={items}
        empty={
          <>
            <h2>Nothing from {project.title} is on the desk yet.</h2>
            <p>Open Project at the edge of the desk to put its tasks, ideas, timeline or budget here, or start a note from the top. Drag a piece by its top edge and size it from its lower right corner.</p>
          </>
        }
        onArrange={(moved: Placed[]) => change('POST', '/layout', { pieces: moved })}
        onRemove={(id) => void change('DELETE', `/panels/${id}`)}
      />
    );
  }

  return (
    <DeskFrame
      name={name}
      title={project?.title ?? 'Project'}
      projectId={projectId}
      project={project}
      hands={hands}
      noteReady={project !== null}
      pieces={project?.panels.length ?? 0}
      onNewNote={() => change('POST', '/panels', { kind: 'note', view: currentView() })}
    >
      {surface}
    </DeskFrame>
  );
}

export function DeskPage({ name, projectId }: { name: string; projectId?: number }) {
  return projectId === undefined ? <MyDesk name={name} /> : <ProjectDesk key={projectId} name={name} projectId={projectId} />;
}
