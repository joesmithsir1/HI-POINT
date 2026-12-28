import { useEffect, useState } from 'preact/hooks';
import {
  LIMITS,
  TASK_STATUSES,
  type IdeaStatus,
  type Project,
  type ProjectIdea,
  type ProjectKind,
  type ProjectSection,
  type ProjectStage,
  type ProjectSummary,
  type ProjectTask,
} from '../../../src/shared/api';
import { centralDate, centralIsoDate } from '../../shared/central-time';
import { BOARD_PATH } from '../board';
import { useBarTitle } from '../bar-store';
import { useAsCurrent } from '../current-project';
import { longDate } from '../dates';
import { downloadProject, type ExportKind } from '../export/download';
import { withTransition } from '../motion';
import { isStatus, STATUS_LABEL } from '../planning';
import { sendCopy } from '../lists-store';
import { ConfirmButton } from '../parts/ConfirmButton';
import { Budget, StatusBar, Timeline } from '../parts/Planning';
import { ProjectSpace } from '../parts/ProjectSpace';
import { ProjectShapePanel } from '../parts/ProjectShapePanel';
import { ShoppingList } from '../parts/Shopping';
import { SendCopy } from '../parts/SendCopy';
import { changeProject, useAccounts, useProject, useProjectSummary } from '../projects-store';
import { Link, navigate } from '../router';
import { useWorkspace } from '../workspace-store';
import { MAIN_WINDOW } from '../window-names';
import { openBoardWindow } from '../workspace-window';

type View = 'brainstorm' | 'material' | 'plan' | 'people' | 'preview';

const STAGES: Array<[ProjectStage, string, string]> = [
  ['brainstorm', 'Brainstorm', 'Collect every idea'],
  ['plan', 'Plan', 'Write the sections and assign the tasks'],
  ['final', 'Finished', 'Ready to present'],
];

const VIEWS: Array<[View, string]> = [
  ['brainstorm', 'Brainstorm'],
  ['material', 'Material'],
  ['plan', 'Plan'],
  ['people', 'People'],
  ['preview', 'Preview'],
];

const KIND_LABEL: Record<ProjectKind, string> = { event: 'Event', project: 'Project' };

export type Change = (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown) => Promise<boolean>;

export function AddRow({ id, label, max, button, onAdd }: { id: string; label: string; max: number; button: string; onAdd: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');

  async function submit(event: Event): Promise<void> {
    event.preventDefault();
    if (text.trim() === '') return;
    if (await onAdd(text)) {
      setText('');
      setStatus('');
    } else {
      setStatus('This was not added. Try again.');
    }
  }

  return (
    <>
      <form class="add-row" onSubmit={(event) => void submit(event)}>
        <label class="visually-hidden" for={id}>
          {label}
        </label>
        <input id={id} type="text" maxLength={max} placeholder={label} value={text} onInput={(event) => setText(event.currentTarget.value)} />
        <button data-hint="Adds what you typed to this list" class="button button-solid" type="submit">
          {button}
        </button>
      </form>
      <p class="form-status" role="status">
        {status}
      </p>
    </>
  );
}

export function IdeaRow({ idea, change }: { idea: ProjectIdea; change: Change }) {
  const set = (status: IdeaStatus): void => void change('PATCH', `/ideas/${idea.id}`, { status });
  return (
    <li class="item">
      <p class="item-title">{idea.text}</p>
      <p class="item-meta item-meta-flush">
        {idea.createdBy}, {centralDate(idea.createdAt)}
      </p>
      <div class="item-actions">
        {idea.status !== 'kept' && (
          <button data-hint="Marks this idea as part of the plan" class="button button-small" type="button" onClick={() => set('kept')}>
            Keep for the plan
          </button>
        )}
        {idea.status !== 'open' && (
          <button data-hint="Returns this idea to the open ideas" class="button button-small" type="button" onClick={() => set('open')}>
            Put back with the open ideas
          </button>
        )}
        {idea.status !== 'set_aside' && (
          <button data-hint="Moves this idea out of the way without removing it" class="button button-small" type="button" onClick={() => set('set_aside')}>
            Set aside
          </button>
        )}
        <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={idea.text} onConfirm={() => void change('DELETE', `/ideas/${idea.id}`)} />
      </div>
    </li>
  );
}

function Brainstorm({ project, change }: { project: Project; change: Change }) {
  const groups: Array<[IdeaStatus, string, string]> = [
    ['open', 'Open ideas', 'No open ideas. Add the first one.'],
    ['kept', 'Kept for the plan', 'Nothing is kept yet. Keep the ideas worth planning.'],
    ['set_aside', 'Set aside', 'Nothing is set aside.'],
  ];
  return (
    <section class="plate workspace-plate">
      <h2>Brainstorm</h2>
      <p class="basis">Add every idea, then keep the ones worth planning. An idea set aside stays here and can be put back.</p>
      <AddRow id="idea-text" label="New idea" max={LIMITS.ideaText} button="Add idea" onAdd={(text) => change('POST', '/ideas', { text })} />
      {groups.map(([status, title, empty]) => {
        const ideas = project.ideaList.filter((idea) => idea.status === status);
        return (
          <div class="project-group" key={status}>
            <h3>
              {title} <span class="project-count">{ideas.length}</span>
            </h3>
            {ideas.length === 0 ? <p class="empty">{empty}</p> : (
              <ul class="items">
                {ideas.map((idea) => (
                  <IdeaRow key={idea.id} idea={idea} change={change} />
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}

export function NoteField({ id, note, onSave }: { id: string; note: string; onSave: (note: string) => Promise<boolean> }) {
  const [text, setText] = useState(note);
  const [status, setStatus] = useState('');
  return (
    <>
      <div class="field">
        <label for={id}>Note for this project</label>
        <textarea id={id} rows={2} maxLength={LIMITS.note} value={text} onInput={(event) => setText(event.currentTarget.value)} />
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      <button data-hint="Saves this note"
        class="button button-small"
        type="button"
        disabled={text === note}
        onClick={() => void onSave(text).then((saved) => setStatus(saved ? 'Note saved.' : 'The note was not saved. Try again.'))}
      >
        Save note
      </button>
    </>
  );
}

function Material({ project, change }: { project: Project; change: Change }) {
  const { pins } = useWorkspace();
  const added = new Set(project.materialList.map((item) => item.itemKey));
  const available = pins.filter((pin) => !added.has(pin.itemKey));
  return (
    <section class="plate workspace-plate">
      <h2>Material</h2>
      <p class="basis">
        Facts, numbers and tables copied from the site for use in this project. Each keeps the wording it had on the day it was added. To add one, press Save
        anywhere in the site and choose this project, or add one from your Saved shelf here.
      </p>
      {project.materialList.length === 0 ? <p class="empty">Nothing has been added yet.</p> : (
        <ul class="items">
          {project.materialList.map((item) => (
            <li class="item" key={item.id}>
              <p class="item-title">{item.title}</p>
              {item.detail !== '' && <p class="item-detail">{item.detail}</p>}
              <p class="item-meta item-meta-flush">
                Added by {item.addedBy}, {centralDate(item.createdAt)}
              </p>
              <NoteField id={`material-${item.id}`} note={item.note} onSave={(note) => change('PATCH', `/materials/${item.id}`, { note })} />
              <div class="item-actions">
                <a class="button button-small" href={item.path} target={item.path.startsWith('/') ? MAIN_WINDOW : '_blank'} rel="noopener noreferrer">
                  {item.path.startsWith('/') ? 'Open in the site' : 'Open the article'}
                </a>
                <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={item.title} onConfirm={() => void change('DELETE', `/materials/${item.id}`)} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <div class="project-group">
        <h3>
          On your Saved shelf, not in this project <span class="project-count">{available.length}</span>
        </h3>
        {available.length === 0 ? <p class="empty">None.</p> : (
          <ul class="items">
            {available.map((pin) => (
              <li class="item item-todo" key={pin.id}>
                <div>
                  <p class="item-title">{pin.title}</p>
                  {pin.detail !== '' && <p class="item-detail">{pin.detail}</p>}
                </div>
                <button data-hint="Adds this to the project"
                  class="button button-small"
                  type="button"
                  aria-label={`Add to this project: ${pin.title}`}
                  onClick={() => void change('POST', '/materials', { itemKey: pin.itemKey, title: pin.title, detail: pin.detail, path: pin.path })}
                >
                  Add
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function SectionEditor({ section, first, last, change }: { section: ProjectSection; first: boolean; last: boolean; change: Change }) {
  const [heading, setHeading] = useState(section.heading);
  const [body, setBody] = useState(section.body);
  const [status, setStatus] = useState('');
  const changed = heading !== section.heading || body !== section.body;

  async function save(): Promise<void> {
    if (heading.trim() === '') return setStatus('Enter a heading.');
    setStatus((await change('PATCH', `/sections/${section.id}`, { heading, body })) ? 'Saved.' : 'This was not saved. Try again.');
  }

  return (
    <li class="item">
      <div class="field">
        <label for={`section-heading-${section.id}`}>Heading</label>
        <input id={`section-heading-${section.id}`} type="text" maxLength={LIMITS.sectionHeading} value={heading} onInput={(event) => setHeading(event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for={`section-body-${section.id}`}>Text</label>
        <textarea id={`section-body-${section.id}`} rows={6} maxLength={LIMITS.sectionBody} value={body} onInput={(event) => setBody(event.currentTarget.value)} />
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="item-actions">
        <button data-hint="Saves this section" class="button button-small" type="button" disabled={!changed} onClick={() => void save()}>
          Save section
        </button>
        <button data-hint="Moves this section earlier" class="button button-small" type="button" disabled={first} onClick={() => void change('PATCH', `/sections/${section.id}`, { move: 'up' })}>
          Move up
        </button>
        <button data-hint="Moves this section later" class="button button-small" type="button" disabled={last} onClick={() => void change('PATCH', `/sections/${section.id}`, { move: 'down' })}>
          Move down
        </button>
        <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={section.heading} onConfirm={() => void change('DELETE', `/sections/${section.id}`)} />
      </div>
    </li>
  );
}

export function TaskRow({ task, people, change }: { task: ProjectTask; people: string[]; change: Change }) {
  const done = task.doneAt !== null;
  return (
    <li class={`item${done ? ' is-done' : ''}`}>
      <label class="item-check">
        <input type="checkbox" checked={done} onChange={(event) => void change('PATCH', `/tasks/${task.id}`, { done: event.currentTarget.checked })} />
        <span class="item-title">{task.text}</span>
      </label>
      <div class="field-row task-fields">
        <div class="field">
          <label for={`task-owner-${task.id}`}>Who</label>
          <select id={`task-owner-${task.id}`} value={task.ownerName} onChange={(event) => void change('PATCH', `/tasks/${task.id}`, { ownerName: event.currentTarget.value })}>
            <option value="">Not assigned</option>
            {[...new Set([...people, task.ownerName])].filter((name) => name !== '').map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div class="field">
          <label for={`task-due-${task.id}`}>Due</label>
          <input id={`task-due-${task.id}`} type="date" value={task.dueOn} onChange={(event) => void change('PATCH', `/tasks/${task.id}`, { dueOn: event.currentTarget.value })} />
        </div>
        <div class="field">
          <label for={`task-status-${task.id}`}>Status</label>
          <select
            id={`task-status-${task.id}`}
            class={`task-status is-${task.status}`}
            value={task.status}
            onChange={(event) => {
              if (isStatus(event.currentTarget.value)) void change('PATCH', `/tasks/${task.id}`, { status: event.currentTarget.value });
            }}
          >
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABEL[status]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div class="item-actions">
        {done && <span class="item-meta item-meta-flush">Done {centralDate(task.doneAt!)}</span>}
        <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={task.text} onConfirm={() => void change('DELETE', `/tasks/${task.id}`)} />
      </div>
    </li>
  );
}

function Plan({ project, change }: { project: Project; change: Change }) {
  const kept = project.ideaList.filter((idea) => idea.status === 'kept');
  const people = [...project.members.map((member) => member.name), ...project.partners.map((partner) => partner.name)];
  const today = centralIsoDate(Math.floor(Date.now() / 1000));
  return (
    <>
      <section class="plate workspace-plate">
        <h2>Sections</h2>
        <p class="basis">The written plan, in the order it will be presented. Each section becomes a part of the finished document.</p>
        {kept.length > 0 && (
          <details class="company-more project-kept">
            <summary>
              <span class="company-more-mark" aria-hidden="true" />
              Ideas kept for the plan: {kept.length}
            </summary>
            <ul class="project-kept-list">
              {kept.map((idea) => (
                <li key={idea.id}>{idea.text}</li>
              ))}
            </ul>
          </details>
        )}
        {project.sections.length === 0 ? <p class="empty">No sections yet. Add the first heading.</p> : (
          <ul class="items">
            {project.sections.map((section, index) => (
              <SectionEditor key={section.id} section={section} first={index === 0} last={index === project.sections.length - 1} change={change} />
            ))}
          </ul>
        )}
        <AddRow id="section-heading" label="New section heading" max={LIMITS.sectionHeading} button="Add section" onAdd={(heading) => change('POST', '/sections', { heading })} />
      </section>
      <section class="plate workspace-plate">
        <h2>Tasks</h2>
        <StatusBar tasks={project.tasks} />
        <AddRow id="task-text" label="New task" max={LIMITS.taskText} button="Add task" onAdd={(text) => change('POST', '/tasks', { text })} />
        {project.tasks.length === 0 ? <p class="empty">No tasks yet.</p> : (
          <ul class="items">
            {project.tasks.map((task) => (
              <TaskRow key={task.id} task={task} people={people} change={change} />
            ))}
          </ul>
        )}
      </section>
      <section class="plate workspace-plate">
        <h2>Timeline</h2>
        <Timeline id="project-timeline" project={project} today={today} change={change} />
      </section>
      <section class="plate workspace-plate">
        <h2>Shopping list</h2>
        <ShoppingList id="project-shopping" project={project} change={change} />
      </section>
      <section class="plate workspace-plate">
        <h2>Budget</h2>
        <Budget id="project-budget" project={project} change={change} />
      </section>
    </>
  );
}

function People({ project, change }: { project: Project; change: Change }) {
  const accounts = useAccounts();
  const candidates = accounts.filter((account) => !project.members.some((member) => member.accountId === account.id));
  const [chosen, setChosen] = useState('');
  const [partner, setPartner] = useState({ name: '', organization: '', role: '', contact: '' });
  const [status, setStatus] = useState('');

  async function addPartner(event: Event): Promise<void> {
    event.preventDefault();
    if (partner.name.trim() === '') return setStatus('Enter a name.');
    if (await change('POST', '/partners', partner)) {
      setPartner({ name: '', organization: '', role: '', contact: '' });
      setStatus('');
    } else {
      setStatus('This was not added. Try again.');
    }
  }

  const fields: Array<[keyof typeof partner, string]> = [
    ['name', 'Name'],
    ['organization', 'Organization'],
    ['role', 'Part in this project'],
    ['contact', 'Phone or email'],
  ];

  return (
    <>
      <section class="plate workspace-plate">
        <h2>People with access</h2>
        <p class="basis">These accounts can open and change this project. {project.ownerName} owns it.</p>
        <ul class="items">
          {project.members.map((member) => (
            <li class="item item-todo" key={member.accountId}>
              <p class="item-title">
                {member.name}
                {member.isOwner && <span class="project-owner">Owner</span>}
              </p>
              {!member.isOwner && (project.isOwner || member.isSelf) && (
                <ConfirmButton
                  label={member.isSelf ? 'Leave this project' : 'Remove'}
                  confirmLabel="Confirm"
                  describes={member.name}
                  onConfirm={() => void change('DELETE', `/members/${member.accountId}`)}
                />
              )}
            </li>
          ))}
        </ul>
        {candidates.length > 0 && (
          <form
            class="add-row"
            onSubmit={(event) => {
              event.preventDefault();
              if (chosen !== '') void change('POST', '/members', { accountId: Number(chosen) }).then(() => setChosen(''));
            }}
          >
            <label class="visually-hidden" for="member-account">
              Account to add
            </label>
            <select id="member-account" value={chosen} onChange={(event) => setChosen(event.currentTarget.value)}>
              <option value="">Choose an account</option>
              {candidates.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
            <button data-hint="Lets this person open and change this project" class="button button-solid" type="submit">
              Give access
            </button>
          </form>
        )}
      </section>
      <section class="plate workspace-plate">
        <h2>Send a copy</h2>
        <p class="basis">The other person gets their own copy of this project with its ideas, material, plan, tasks and partners. Changes they make stay in their copy. This project stays as it is.</p>
        <SendCopy
          id="project-send"
          hint="Sends a separate copy of this project to that person"
          onSend={async (accountId) => {
            const to = await sendCopy(`/api/projects/${project.id}/send`, accountId);
            return to === null ? null : `A copy of this project was sent to ${to}.`;
          }}
        />
      </section>
      <section class="plate workspace-plate">
        <h2>Outside partners</h2>
        <p class="basis">People and organizations working on this with you. They are listed here only and have no access to this site.</p>
        {project.partners.length === 0 ? <p class="empty">No outside partners yet.</p> : (
          <ul class="items">
            {project.partners.map((entry) => (
              <li class="item item-todo" key={entry.id}>
                <div>
                  <p class="item-title">{entry.name}</p>
                  <p class="item-detail">{[entry.organization, entry.role, entry.contact].filter((part) => part !== '').join(', ')}</p>
                </div>
                <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={entry.name} onConfirm={() => void change('DELETE', `/partners/${entry.id}`)} />
              </li>
            ))}
          </ul>
        )}
        <h3 class="workspace-add">Add an outside partner</h3>
        <form class="calendar-form" onSubmit={(event) => void addPartner(event)}>
          <div class="field-row">
            {fields.map(([key, label]) => (
              <div class="field" key={key}>
                <label for={`partner-${key}`}>{label}</label>
                <input
                  id={`partner-${key}`}
                  type="text"
                  maxLength={LIMITS.partnerField}
                  value={partner[key]}
                  onInput={(event) => setPartner({ ...partner, [key]: event.currentTarget.value })}
                />
              </div>
            ))}
          </div>
          <p class="form-status" role="status">
            {status}
          </p>
          <button data-hint="Adds this person or organization to the list" class="button button-solid" type="submit">
            Add partner
          </button>
        </form>
      </section>
    </>
  );
}

function Downloads({ project }: { project: Project }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  async function download(kind: ExportKind): Promise<void> {
    setBusy(true);
    setStatus('');
    const name = await downloadProject(project, kind);
    setBusy(false);
    setStatus(name === null ? 'The file was not made. Try again.' : `Downloaded: ${name}`);
  }

  return (
    <section class="plate workspace-plate project-downloads">
      <h2>Finished files</h2>
      <p class="basis">The plan as a Word document and as a PowerPoint presentation, made from what is in this project now.</p>
      <div class="item-actions">
        <button data-hint="Builds a Word document from this project" class="button button-solid" type="button" disabled={busy} onClick={() => void download('word')}>
          Download Word document
        </button>
        <button data-hint="Builds a PowerPoint presentation from this project" class="button button-solid" type="button" disabled={busy} onClick={() => void download('powerpoint')}>
          Download PowerPoint presentation
        </button>
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
    </section>
  );
}

export function SectionText({ body }: { body: string }) {
  return (
    <>
      {body.split(/\n{2,}/).filter((paragraph) => paragraph.trim() !== '').map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </>
  );
}

function Preview({ project }: { project: Project }) {
  const open = project.tasks.filter((task) => task.doneAt === null);
  const done = project.tasks.filter((task) => task.doneAt !== null);
  const taskLine = (task: ProjectTask): string =>
    [task.text, task.ownerName, task.dueOn === '' ? '' : `due ${longDate(task.dueOn)}`].filter((part) => part !== '').join(', ');
  return (
    <section class="plate plate-marked workspace-plate project-preview">
      <p class="project-kind">
        {KIND_LABEL[project.kind]}
        {project.eventDate !== '' && `, ${longDate(project.eventDate)}`}
      </p>
      <h2>{project.title}</h2>
      {project.goal !== '' && <p class="project-preview-goal">{project.goal}</p>}
      {project.sections.length === 0 && <p class="empty">The plan has no sections yet. Add them under Plan.</p>}
      {project.sections.map((section) => (
        <div class="project-preview-part" key={section.id}>
          <h3>{section.heading}</h3>
          {section.body.trim() === '' && <p class="empty">No text yet.</p>}
          <SectionText body={section.body} />
        </div>
      ))}
      {project.materialList.length > 0 && (
        <div class="project-preview-part">
          <h3>Supporting facts</h3>
          <ul>
            {project.materialList.map((item) => (
              <li key={item.id}>
                <strong>{item.title}</strong>
                {item.detail !== '' && `. ${item.detail}`}
                {item.note !== '' && <span class="project-preview-note">{item.note}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {project.tasks.length > 0 && (
        <div class="project-preview-part">
          <h3>
            Tasks: {done.length} of {project.tasks.length} done
          </h3>
          <ul>
            {open.map((task) => (
              <li key={task.id}>{taskLine(task)}</li>
            ))}
            {done.map((task) => (
              <li key={task.id} class="is-done">
                {taskLine(task)}, done {centralDate(task.doneAt!)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div class="project-preview-part">
        <h3>People</h3>
        <ul>
          {project.members.map((member) => (
            <li key={member.accountId}>
              {member.name}
              {member.isOwner && ', owner'}
            </li>
          ))}
          {project.partners.map((entry) => (
            <li key={entry.id}>{[entry.name, entry.organization, entry.role].filter((part) => part !== '').join(', ')}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Details({ project, change, onDone }: { project: Project; change: Change; onDone: () => void }) {
  const [title, setTitle] = useState(project.title);
  const [goal, setGoal] = useState(project.goal);
  const [kind, setKind] = useState(project.kind);
  const [eventDate, setEventDate] = useState(project.eventDate);
  const [status, setStatus] = useState('');

  async function save(event: Event): Promise<void> {
    event.preventDefault();
    if (title.trim() === '') return setStatus('Enter a title.');
    if (await change('PATCH', '', { title, goal, kind, eventDate })) onDone();
    else setStatus('This was not saved. Try again.');
  }

  return (
    <form class="plate workspace-plate calendar-form" onSubmit={(event) => void save(event)}>
      <h2>Details</h2>
      <div class="field">
        <label for="project-title">Title</label>
        <input id="project-title" type="text" maxLength={LIMITS.projectTitle} value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
      </div>
      <div class="field">
        <span class="field-label" id="project-kind">
          Type
        </span>
        <div class="segmented" role="group" aria-labelledby="project-kind">
          {(['event', 'project'] as ProjectKind[]).map((value) => (
            <button key={value} type="button" class="segment" aria-pressed={kind === value} onClick={() => setKind(value)}>
              {KIND_LABEL[value]}
            </button>
          ))}
        </div>
      </div>
      <div class="field">
        <label for="project-date">Date (optional)</label>
        <input id="project-date" type="date" value={eventDate} onInput={(event) => setEventDate(event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="project-goal">What this is for</label>
        <textarea id="project-goal" rows={4} maxLength={LIMITS.projectGoal} value={goal} onInput={(event) => setGoal(event.currentTarget.value)} />
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="item-actions">
        <button data-hint="Saves the details of this project" class="button button-solid" type="submit">
          Save details
        </button>
        <button data-hint="Closes without saving" class="button" type="button" onClick={onDone}>
          Cancel
        </button>
        {project.isOwner && (
          <ConfirmButton
            label={project.archived ? 'Move back to the workspace' : 'Save to the library'}
            confirmLabel="Confirm"
            describes={project.title}
            onConfirm={() => void change('PATCH', '', { archived: !project.archived }).then(onDone)}
          />
        )}
        {project.isOwner && (
          <ConfirmButton
            label="Delete this project"
            confirmLabel="Delete for good. This cannot be undone"
            describes={project.title}
            onConfirm={() => void change('DELETE', '').then((deleted) => deleted && navigate('/workspace'))}
          />
        )}
      </div>
    </form>
  );
}

function ProjectHead({ project, onEdit }: { project: ProjectSummary; onEdit?: () => void }) {
  return (
    <header class="workspace-head project-head">
      <Link class="button button-small project-back" href={project.archived ? '/workspace/library' : '/workspace'}>
        {project.archived ? 'Back to the library' : 'Back to the workspace'}
      </Link>
      <span class="arrows-mark" aria-hidden="true" />
      <p class="project-kind">
        {KIND_LABEL[project.kind]}
        {project.eventDate !== '' && `, ${longDate(project.eventDate)}`}
        {project.archived && ', in the library'}
      </p>
      <h1 class="project-title" style={{ viewTransitionName: `project-${project.id}` }}>
        {project.title}
      </h1>
      {project.copiedFrom !== '' && (
        <p class="copy-mark">
          Copy sent by {project.copiedFrom}, {centralDate(project.createdAt)}
        </p>
      )}
      {project.goal !== '' && <p class="project-goal">{project.goal}</p>}
      <p class="project-people">{project.memberNames.join(', ')}</p>
      {onEdit !== undefined && (
        <div class="project-head-actions">
          <button data-hint="Lays this project out on the desk, where its pieces can be moved and sized" class="button button-small button-solid" type="button" onClick={() => openBoardWindow(BOARD_PATH(project.id))}>
            Lay it out on the desk
          </button>
          <button data-hint="Changes the title, goal, dates and place" class="button button-small" type="button" onClick={onEdit}>
            Edit details
          </button>
        </div>
      )}
    </header>
  );
}

export function ProjectPage({ id }: { id: number }) {
  const { project, missing } = useProject(id);
  const summary = useProjectSummary(id);
  const [view, setView] = useState<View | null>(null);
  const [editing, setEditing] = useState(false);
  const unseen = project?.copyUnseen === true;
  useBarTitle(project?.title ?? null, 0);
  useAsCurrent(project?.id ?? null);

  useEffect(() => {
    if (unseen) void changeProject(id, 'POST', '/seen', {});
  }, [unseen]);

  if (missing) {
    return (
      <div class="workspace">
        <main class="workspace-grid project-grid" id="content">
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
      <div class="workspace">
        {summary !== null && <ProjectHead project={summary} />}
        <p class="empty project-loading">Loading the project.</p>
      </div>
    );
  }

  const change: Change = (method, path, body) => changeProject(project.id, method, path, body);
  const shown = view ?? (project.stage === 'brainstorm' ? 'brainstorm' : project.stage === 'plan' ? 'plan' : 'preview');
  const stageIndex = STAGES.findIndex(([stage]) => stage === project.stage);

  return (
    <div class="workspace project-page">
      <ProjectHead project={project} onEdit={() => setEditing(!editing)} />
      <main class="workspace-grid project-grid" id="content">
        {editing && <Details project={project} change={change} onDone={() => setEditing(false)} />}
        <ProjectSpace project={project} change={change} />
        <ProjectShapePanel project={project} change={change} />
        <ol class="stage-track" aria-label="Stage of this project">
          {STAGES.map(([stage, label, hint], index) => (
            <li key={stage} class={index < stageIndex ? 'is-past' : ''}>
              <button
                type="button"
                class="stage-step"
                aria-current={stage === project.stage ? 'step' : undefined}
                onClick={() => {
                  if (stage !== project.stage) void change('PATCH', '', { stage });
                  void withTransition(() => setView(stage === 'brainstorm' ? 'brainstorm' : stage === 'plan' ? 'plan' : 'preview'));
                }}
              >
                <span class="stage-number">{index + 1}</span>
                <span class="stage-label">{label}</span>
                <span class="stage-hint">{hint}</span>
              </button>
            </li>
          ))}
        </ol>
        <div class="segmented project-views" role="group" aria-label="Parts of this project">
          {VIEWS.map(([value, label]) => (
            <button key={value} type="button" class="segment" aria-pressed={shown === value} onClick={() => void withTransition(() => setView(value))}>
              {label}
              {value === 'brainstorm' && <span class="project-count">{project.ideas}</span>}
              {value === 'material' && <span class="project-count">{project.materials}</span>}
              {value === 'plan' && project.tasksTotal > 0 && (
                <span class="project-count">
                  {project.tasksDone}/{project.tasksTotal}
                </span>
              )}
            </button>
          ))}
        </div>
        {shown === 'brainstorm' && <Brainstorm project={project} change={change} />}
        {shown === 'material' && <Material project={project} change={change} />}
        {shown === 'plan' && <Plan project={project} change={change} />}
        {shown === 'people' && <People project={project} change={change} />}
        {shown === 'preview' && <Downloads project={project} />}
        {shown === 'preview' && <Preview project={project} />}
        <div class="tailpiece workspace-tailpiece" aria-hidden="true">
          <span class="tailpiece-arrows" />
        </div>
      </main>
    </div>
  );
}

