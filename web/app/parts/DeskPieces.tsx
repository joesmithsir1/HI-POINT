import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, PICTURE_PATH, SCENARIO_LISTS, type DeskPiece, type ProjectStage } from '../../../src/shared/api';
import { centralIsoDate } from '../../shared/central-time';
import { headline, phoneHref } from '../contacts';
import { useContacts } from '../contacts-store';
import { progress } from '../cycle';
import { changeDeskNote } from '../desk-store';
import { scheduleText } from '../house-promotions';
import { useHousePromotions } from '../house-promotions-store';
import { useIdeaDeck } from '../idea-cards-store';
import { changeLists, useLists } from '../lists-store';
import { usePictures } from '../pictures-store';
import { useProjects } from '../projects-store';
import { itemsIn, LIST_TITLES, listProgress, SAVED_PATH, scenarioOf, scenarioTitle } from '../regulations/scenario';
import { Link } from '../router';
import { useScenarios } from '../scenarios-store';
import { remindersDue, useWorkspace } from '../workspace-store';
import { MAIN_WINDOW } from '../workspace-window';
import { CalendarItemRow } from './CalendarItemRow';
import { Progress, TodoAdd, TodoItem } from './WorkspaceDrawers';

const NOTE_PAUSE_MS = 1200;
const STAGE_LABEL: Record<ProjectStage, string> = { brainstorm: 'Brainstorm', plan: 'Plan', final: 'Finished' };

function Gone() {
  return <p class="empty">This is no longer in the workspace. Take it off the desk.</p>;
}

function Loading() {
  return <p class="empty">Loading.</p>;
}

function NotePiece({ piece }: { piece: DeskPiece }) {
  const [text, setText] = useState(piece.body);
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
    if (written === piece.body) return;
    setStatus((await changeDeskNote(piece.id, { body: written })) ? '' : 'The note was not saved. Try again.');
  }

  return (
    <>
      <label class="visually-hidden" for={`desk-note-${piece.id}`}>
        Note
      </label>
      <textarea
        id={`desk-note-${piece.id}`}
        class="board-note"
        maxLength={LIMITS.panelBody}
        placeholder="Write here."
        value={text}
        onInput={(event) => {
          const written = event.currentTarget.value;
          setText(written);
          if (pause.current !== null) clearTimeout(pause.current);
          pause.current = setTimeout(() => void save(written), NOTE_PAUSE_MS);
        }}
        onBlur={() => void save(text)}
      />
      <p class="form-status board-status" role="status">
        {status}
      </p>
    </>
  );
}

function PinPiece({ piece }: { piece: DeskPiece }) {
  const { loaded, pins } = useWorkspace();
  const pin = pins.find((entry) => String(entry.id) === piece.refKey);
  if (pin === undefined) return loaded ? <Gone /> : <Loading />;
  return (
    <>
      {pin.detail !== '' && <p class="board-detail">{pin.detail}</p>}
      {pin.note !== '' && <p class="board-item-note">{pin.note}</p>}
      {pin.path.startsWith('/') ? (
        <a class="button button-small" href={pin.path} target={MAIN_WINDOW}>
          Open in the site
        </a>
      ) : (
        <a class="button button-small" href={pin.path} target="_blank" rel="noopener noreferrer">
          Open the article
        </a>
      )}
    </>
  );
}

function ContactPiece({ piece }: { piece: DeskPiece }) {
  const { contacts } = useContacts();
  if (contacts === null) return <Loading />;
  const contact = contacts.find((entry) => String(entry.id) === piece.refKey);
  if (contact === undefined) return <Gone />;
  const phone = phoneHref(contact.phone);
  return (
    <>
      {headline(contact) !== '' && <p class="board-detail">{headline(contact)}</p>}
      <dl class="desk-facts">
        {contact.phone !== '' && (
          <div>
            <dt>Phone</dt>
            <dd>{phone === '' ? contact.phone : <a href={phone}>{contact.phone}</a>}</dd>
          </div>
        )}
        {contact.email !== '' && (
          <div>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${contact.email}`}>{contact.email}</a>
            </dd>
          </div>
        )}
      </dl>
      {contact.note !== '' && <p class="board-item-note">{contact.note}</p>}
    </>
  );
}

function IdeaPiece({ piece }: { piece: DeskPiece }) {
  const deck = useIdeaDeck();
  if (deck === null) return <Loading />;
  const card = deck.cards.find((entry) => String(entry.id) === piece.refKey);
  if (card === undefined) return <Gone />;
  return (
    <>
      <p class="desk-kicker">{card.theme}</p>
      <p class="board-detail">{card.idea}</p>
      {card.basis !== '' && <p class="board-item-note">{card.basis}</p>}
    </>
  );
}

function PicturePiece({ piece }: { piece: DeskPiece }) {
  const { pictures } = usePictures();
  if (pictures === null) return <Loading />;
  const picture = pictures.find((entry) => String(entry.id) === piece.refKey);
  if (picture === undefined) return <Gone />;
  return <img class="board-picture" src={PICTURE_PATH(picture.id)} alt={picture.title} draggable={false} />;
}

function ListPiece({ piece }: { piece: DeskPiece }) {
  const lists = useLists();
  if (lists === null) return <Loading />;
  const list = lists.find((entry) => String(entry.id) === piece.refKey);
  if (list === undefined) return <Gone />;
  const done = list.items.filter((item) => item.doneAt !== null).length;
  return (
    <>
      {list.items.length > 0 && <Progress done={done} total={list.items.length} />}
      {list.items.length === 0 && <p class="empty">This list has no entries yet. Add them from Lists at the edge of the desk.</p>}
      <ul class="items desk-checks">
        {list.items.map((item) => (
          <li key={item.id} class={`item${item.doneAt === null ? '' : ' is-done'}`}>
            <label class="item-check">
              <input type="checkbox" checked={item.doneAt !== null} onChange={(event) => void changeLists('PATCH', `/${list.id}/items/${item.id}`, { done: event.currentTarget.checked })} />
              <span class="item-title">{item.name}</span>
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}

function ScenarioPiece({ piece }: { piece: DeskPiece }) {
  const { scenarios } = useScenarios();
  if (scenarios === null) return <Loading />;
  const saved = scenarios.find((entry) => String(entry.id) === piece.refKey);
  if (saved === undefined) return <Gone />;
  return (
    <>
      <p class="desk-kicker">{scenarioTitle(scenarioOf(saved)) || 'Scenario'}</p>
      <ul class="desk-lines">
        {SCENARIO_LISTS.map((list) => (
          <li key={list}>
            {LIST_TITLES[list].title}: {listProgress(itemsIn(saved.items, list))}
          </li>
        ))}
      </ul>
      <a class="button button-small" href={SAVED_PATH(saved.id)} target={MAIN_WINDOW}>
        Open the scenario
      </a>
    </>
  );
}

function PromotionPiece({ piece }: { piece: DeskPiece }) {
  const { report } = useHousePromotions();
  if (report === null) return <Loading />;
  const promotion = report.promotions.find((entry) => String(entry.id) === piece.refKey);
  if (promotion === undefined) return <Gone />;
  const schedule = scheduleText(promotion);
  return (
    <>
      <p class="offer-gives">{promotion.gives}</p>
      {schedule !== '' && <p class="offer-when">{schedule}</p>}
      {promotion.who !== '' && <p class="offer-who">For: {promotion.who}</p>}
      {promotion.rules !== '' && <p class="board-item-note">{promotion.rules}</p>}
    </>
  );
}

function ProjectPiece({ piece }: { piece: DeskPiece }) {
  const projects = useProjects();
  if (projects === null) return <Loading />;
  const project = projects.find((entry) => String(entry.id) === piece.refKey);
  if (project === undefined) return <Gone />;
  const tally = progress(project.tasksDone, project.tasksTotal);
  return (
    <>
      <p class="desk-kicker">
        {project.kind === 'event' ? 'Event' : 'Project'}. Stage: {STAGE_LABEL[project.stage]}
      </p>
      {project.goal !== '' && <p class="board-detail">{project.goal}</p>}
      {project.tasksTotal > 0 && (
        <div class="progress-row">
          <progress max={100} value={tally.percent} aria-label={`Tasks: ${tally.label}`} />
          <span>Tasks: {tally.label}</span>
        </div>
      )}
      <div class="item-actions">
        <Link class="button button-small" href={`/workspace/projects/${project.id}/board`} hint="Lays this project out on the desk, in place of your own desk">
          Lay it on the desk
        </Link>
        <Link class="button button-small" href={`/workspace/projects/${project.id}`} hint="Opens the full project page">
          Open the project page
        </Link>
      </div>
    </>
  );
}

function TodosPiece() {
  const { loaded, todos } = useWorkspace();
  return (
    <>
      <TodoAdd />
      {todos.length > 0 && <Progress done={todos.filter((todo) => todo.doneAt !== null).length} total={todos.length} />}
      {loaded && todos.length === 0 && <p class="empty">No to-dos yet.</p>}
      <ul class="items">
        {todos.map((todo) => (
          <TodoItem key={todo.id} todo={todo} />
        ))}
      </ul>
    </>
  );
}

function SchedulePiece() {
  const { loaded, calendar } = useWorkspace();
  const today = centralIsoDate(Math.floor(Date.now() / 1000));
  const due = remindersDue(calendar, today);
  const upcoming = calendar.filter((item) => item.kind === 'event' && item.onDate >= today);
  return (
    <>
      <h3 class="desk-subhead">Reminders due</h3>
      {loaded && due.length === 0 && <p class="empty">No reminders due.</p>}
      <ul class="items">
        {due.map((item) => (
          <CalendarItemRow key={item.id} item={item} today={today} showDate />
        ))}
      </ul>
      <h3 class="desk-subhead">Events from today forward</h3>
      {loaded && upcoming.length === 0 && <p class="empty">No events from today forward.</p>}
      <ul class="items">
        {upcoming.map((item) => (
          <CalendarItemRow key={item.id} item={item} today={today} showDate />
        ))}
      </ul>
    </>
  );
}

export function DeskPieceBody({ piece }: { piece: DeskPiece }) {
  switch (piece.kind) {
    case 'note':
      return <NotePiece piece={piece} />;
    case 'pin':
      return <PinPiece piece={piece} />;
    case 'contact':
      return <ContactPiece piece={piece} />;
    case 'idea':
      return <IdeaPiece piece={piece} />;
    case 'picture':
      return <PicturePiece piece={piece} />;
    case 'list':
      return <ListPiece piece={piece} />;
    case 'scenario':
      return <ScenarioPiece piece={piece} />;
    case 'promotion':
      return <PromotionPiece piece={piece} />;
    case 'project':
      return <ProjectPiece piece={piece} />;
    case 'todos':
      return <TodosPiece />;
    case 'schedule':
      return <SchedulePiece />;
  }
}

export const KIND_LABELS: Record<DeskPiece['kind'], string> = {
  note: 'Note',
  pin: 'Pinned item',
  contact: 'Contact',
  idea: 'Idea card',
  picture: 'Picture',
  list: 'List',
  scenario: 'Scenario',
  promotion: 'Promotion',
  project: 'Project',
  todos: 'To-do list',
  schedule: 'Schedule and reminders',
};

function useLiveTitle(piece: DeskPiece): string {
  const { pins } = useWorkspace();
  const { contacts } = useContacts();
  const deck = useIdeaDeck();
  const { pictures } = usePictures();
  const lists = useLists();
  const { scenarios } = useScenarios();
  const { report } = useHousePromotions();
  const projects = useProjects();
  const same = (id: number): boolean => String(id) === piece.refKey;
  const live: Record<DeskPiece['kind'], string | undefined> = {
    note: piece.title,
    pin: pins.find((entry) => same(entry.id))?.title,
    contact: contacts?.find((entry) => same(entry.id))?.name,
    idea: deck?.cards.find((entry) => same(entry.id))?.title,
    picture: pictures?.find((entry) => same(entry.id))?.title,
    list: lists?.find((entry) => same(entry.id))?.title,
    scenario: scenarios?.find((entry) => same(entry.id))?.title,
    promotion: report?.promotions.find((entry) => same(entry.id))?.name,
    project: projects?.find((entry) => same(entry.id))?.title,
    todos: KIND_LABELS.todos,
    schedule: KIND_LABELS.schedule,
  };
  const title = live[piece.kind] ?? piece.title;
  return title === '' ? KIND_LABELS[piece.kind] : title;
}

export function deskLabel(piece: DeskPiece): string {
  return piece.kind === 'note' && piece.title === '' ? KIND_LABELS.note : piece.title === '' ? KIND_LABELS[piece.kind] : piece.title;
}

export function DeskPieceTitle({ piece }: { piece: DeskPiece }) {
  const title = useLiveTitle(piece);
  const [draft, setDraft] = useState(piece.title);
  if (piece.kind !== 'note') {
    return (
      <>
        {title !== KIND_LABELS[piece.kind] && <span class="desk-kind">{KIND_LABELS[piece.kind]}</span>}
        <h2 class="board-panel-title">{title}</h2>
      </>
    );
  }
  return (
    <>
      <label class="visually-hidden" for={`desk-note-title-${piece.id}`}>
        Name of this note
      </label>
      <input
        id={`desk-note-title-${piece.id}`}
        class="board-panel-title board-title-input"
        type="text"
        maxLength={LIMITS.panelTitle}
        placeholder="Note"
        value={draft}
        onInput={(event) => setDraft(event.currentTarget.value)}
        onBlur={() => {
          if (draft.trim() !== piece.title) void changeDeskNote(piece.id, { title: draft.trim() });
        }}
      />
    </>
  );
}
