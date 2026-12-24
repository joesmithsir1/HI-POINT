import { useState } from 'preact/hooks';
import { LIMITS, type JournalEntry, type Pin, type Todo } from '../../../src/shared/api';
import { centralDate, centralIsoDate } from '../../shared/central-time';
import { progress } from '../cycle';
import { longDate, weekdayName } from '../dates';
import { Calendar } from './Calendar';
import { CalendarItemForm } from './CalendarItemForm';
import { CalendarItemRow } from './CalendarItemRow';
import { ConfirmButton } from './ConfirmButton';
import { PutOnDesk } from './PutOnDesk';
import { SaveLink } from './SaveLink';
import { UseInProject } from './UseInProject';
import { addMaterial, putOnBoard } from '../projects-store';
import {
  addJournalEntry,
  addTodo,
  removeJournalEntry,
  removePin,
  removeTodo,
  updateJournalEntry,
  updatePin,
  updateTodo,
  useWorkspace,
} from '../workspace-store';
import { MAIN_WINDOW } from '../window-names';

export function Progress({ done, total }: { done: number; total: number }) {
  const { label, percent } = progress(done, total);
  return (
    <div class="progress-row">
      <progress max={100} value={percent} aria-label={label} />
      <span>{label}</span>
    </div>
  );
}

function PinItem({ pin }: { pin: Pin }) {
  const [note, setNote] = useState(pin.note);
  const [status, setStatus] = useState('');
  const done = pin.doneAt !== null;
  const item = { itemKey: pin.itemKey, title: pin.title, detail: pin.detail, path: pin.path };

  async function saveNote(): Promise<void> {
    setStatus((await updatePin(pin.id, { note })) ? 'Note saved.' : 'The note was not saved. Try again.');
  }

  return (
    <li class={`item${done ? ' is-done' : ''}`}>
      <label class="item-check">
        <input type="checkbox" checked={done} onChange={(event) => void updatePin(pin.id, { done: event.currentTarget.checked })} />
        <span class="item-title">{pin.title}</span>
      </label>
      {pin.detail !== '' && <p class="item-detail">{pin.detail}</p>}
      {pin.copiedFrom !== '' && (
        <p class="copy-mark copy-mark-row">
          Copy sent by {pin.copiedFrom}, {centralDate(pin.createdAt)}
        </p>
      )}
      <p class="item-meta">
        Pinned {centralDate(pin.createdAt)}
        {pin.doneAt !== null && `, done ${centralDate(pin.doneAt)}`}
      </p>
      <div class="field">
        <label for={`note-${pin.id}`}>Note</label>
        <textarea id={`note-${pin.id}`} rows={3} maxLength={LIMITS.note} value={note} onInput={(event) => setNote(event.currentTarget.value)} />
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="item-actions">
        <button data-hint="Saves the note on this pin" class="button button-small" type="button" disabled={note === pin.note} onClick={() => void saveNote()}>
          Save note
        </button>
        {pin.path.startsWith('/') ? (
          <a class="button button-small" href={pin.path} target={MAIN_WINDOW}>
            Open in the site
          </a>
        ) : (
          <a class="button button-small" href={pin.path} target="_blank" rel="noopener noreferrer">
            Open the article
          </a>
        )}
        <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={pin.title} onConfirm={() => void removePin(pin.id)} />
      </div>
      <PutOnDesk offer={{ kind: 'pin', refKey: String(pin.id), title: pin.title, pin: item }} />
      <UseInProject
        id={`pin-project-${pin.id}`}
        uses={[
          { label: 'Add to project', hint: 'Adds this to the project chosen', board: false, done: (project) => `Added to ${project}.`, run: (projectId) => addMaterial(projectId, item) },
          { label: 'Lay out on its desk', hint: 'Adds this to the project chosen and puts it on that project’s desk', board: true, done: (project) => `On the desk of ${project}.`, run: (projectId) => putOnBoard(projectId, item) },
        ]}
      />
    </li>
  );
}

export function TodoItem({ todo }: { todo: Todo }) {
  const done = todo.doneAt !== null;
  return (
    <li class={`item item-todo${done ? ' is-done' : ''}`}>
      <label class="item-check">
        <input type="checkbox" checked={done} onChange={(event) => void updateTodo(todo.id, { done: event.currentTarget.checked })} />
        <span class="item-title">
          {todo.text}
          {todo.copiedFrom !== '' && <span class="copy-mark copy-mark-row">Copy sent by {todo.copiedFrom}, {centralDate(todo.createdAt)}</span>}
        </span>
      </label>
      <button data-hint="Removes this to-do" class="button button-small" type="button" aria-label={`Remove: ${todo.text}`} onClick={() => void removeTodo(todo.id)}>
        Remove
      </button>
    </li>
  );
}

function JournalItem({ entry }: { entry: JournalEntry }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(entry.text);
  const [status, setStatus] = useState('');

  async function save(): Promise<void> {
    if (text.trim() === '') return setStatus('Write something, or remove the entry.');
    if (await updateJournalEntry(entry.id, text)) {
      setStatus('');
      setEditing(false);
    } else {
      setStatus('The entry was not saved. Try again.');
    }
  }

  return (
    <li class="item">
      <p class="item-date">
        {weekdayName(entry.entryDate)}, {longDate(entry.entryDate)}
      </p>
      {editing ? (
        <div class="field">
          <label for={`journal-${entry.id}`}>Entry</label>
          <textarea id={`journal-${entry.id}`} rows={5} maxLength={LIMITS.journalText} value={text} onInput={(event) => setText(event.currentTarget.value)} />
        </div>
      ) : (
        <p class="journal-text">{entry.text}</p>
      )}
      {entry.copiedFrom !== '' && (
        <p class="copy-mark copy-mark-row">
          Copy sent by {entry.copiedFrom}, {centralDate(entry.createdAt)}
        </p>
      )}
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="item-actions">
        {editing ? (
          <>
            <button data-hint="Saves the change to this entry" class="button button-small" type="button" onClick={() => void save()}>
              Save entry
            </button>
            <button data-hint="Closes without saving"
              class="button button-small"
              type="button"
              onClick={() => {
                setText(entry.text);
                setEditing(false);
              }}
            >
              Cancel
            </button>
          </>
        ) : (
          <button data-hint="Changes this journal entry" class="button button-small" type="button" aria-label={`Edit the entry for ${longDate(entry.entryDate)}`} onClick={() => setEditing(true)}>
            Edit
          </button>
        )}
        <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={`entry for ${longDate(entry.entryDate)}`} onConfirm={() => void removeJournalEntry(entry.id)} />
      </div>
    </li>
  );
}

function JournalForm({ today }: { today: string }) {
  const [entryDate, setEntryDate] = useState(today);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');

  async function add(event: Event): Promise<void> {
    event.preventDefault();
    if (text.trim() === '') return setStatus('Write the entry first.');
    if (entryDate === '') return setStatus('Choose a date.');
    if (await addJournalEntry(entryDate, text)) {
      setText('');
      setStatus('');
    } else {
      setStatus('The entry was not added. Try again.');
    }
  }

  return (
    <form class="calendar-form" onSubmit={(event) => void add(event)}>
      <div class="field">
        <label for="journal-date">Date</label>
        <input id="journal-date" type="date" value={entryDate} onInput={(event) => setEntryDate(event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="journal-text">Entry</label>
        <textarea id="journal-text" rows={4} maxLength={LIMITS.journalText} value={text} onInput={(event) => setText(event.currentTarget.value)} />
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      <button data-hint="Adds this to your journal" class="button button-solid" type="submit">
        Add entry
      </button>
    </form>
  );
}

function today(): string {
  return centralIsoDate(Math.floor(Date.now() / 1000));
}

export function PinsDrawer() {
  const { loaded, pins } = useWorkspace();
  return (
    <section id="workspace-pins" class="plate workspace-plate">
      <h2>Pinned items and links</h2>
      <SaveLink />
      {pins.length > 0 && <Progress done={pins.filter((pin) => pin.doneAt !== null).length} total={pins.length} />}
      {loaded && pins.length === 0 && <p class="empty">Nothing is pinned yet. Use Grab or a Pin button in the site, or paste a link here.</p>}
      <ul class="items">
        {pins.map((pin) => (
          <PinItem key={pin.id} pin={pin} />
        ))}
      </ul>
    </section>
  );
}

export function TodoAdd() {
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');

  async function add(event: Event): Promise<void> {
    event.preventDefault();
    if (text.trim() === '') return;
    if (await addTodo(text)) {
      setText('');
      setStatus('');
    } else {
      setStatus('The to-do was not added. Try again.');
    }
  }

  return (
    <>
      <form class="add-row" onSubmit={(event) => void add(event)}>
        <label class="visually-hidden" for="todo-text">
          New to-do
        </label>
        <input id="todo-text" type="text" maxLength={LIMITS.todoText} placeholder="New to-do" value={text} onInput={(event) => setText(event.currentTarget.value)} />
        <button data-hint="Adds this to your to-do list" class="button button-solid" type="submit">
          Add
        </button>
      </form>
      <p class="form-status" role="status">
        {status}
      </p>
    </>
  );
}

export function TodosDrawer() {
  const { loaded, todos } = useWorkspace();
  return (
    <section id="workspace-todos" class="plate workspace-plate">
      <h2>To-do list</h2>
      <PutOnDesk offer={{ kind: 'todos', refKey: '', title: 'To-do list' }} />
      <TodoAdd />
      {todos.length > 0 && <Progress done={todos.filter((todo) => todo.doneAt !== null).length} total={todos.length} />}
      {loaded && todos.length === 0 && <p class="empty">No to-dos yet.</p>}
      <ul class="items">
        {todos.map((todo) => (
          <TodoItem key={todo.id} todo={todo} />
        ))}
      </ul>
    </section>
  );
}

export function CalendarDrawer() {
  const { loaded, calendar } = useWorkspace();
  const day = today();
  const reminders = calendar.filter((item) => item.kind === 'reminder');
  const upcoming = calendar.filter((item) => item.kind === 'event' && item.onDate >= day);
  return (
    <>
      <Calendar key={day} today={day} />
      <PutOnDesk offer={{ kind: 'schedule', refKey: '', title: 'Schedule and reminders' }} />
      <section id="workspace-reminders" class="plate workspace-plate">
        <h2>Reminders</h2>
        {reminders.length > 0 && <Progress done={reminders.filter((item) => item.doneAt !== null).length} total={reminders.length} />}
        {loaded && reminders.length === 0 && <p class="empty">No reminders yet.</p>}
        <ul class="items">
          {reminders.map((item) => (
            <CalendarItemRow key={item.id} item={item} today={day} showDate />
          ))}
        </ul>
        <h3 class="workspace-add">Add a reminder</h3>
        <CalendarItemForm name="reminder" defaultDate={day} fixedKind="reminder" />
      </section>
      <section id="workspace-schedule" class="plate workspace-plate">
        <h2>Schedule</h2>
        {loaded && upcoming.length === 0 && <p class="empty">No events from today forward.</p>}
        <ul class="items">
          {upcoming.map((item) => (
            <CalendarItemRow key={item.id} item={item} today={day} showDate />
          ))}
        </ul>
        <h3 class="workspace-add">Add an event</h3>
        <CalendarItemForm name="event" defaultDate={day} fixedKind="event" />
      </section>
    </>
  );
}

export function JournalDrawer() {
  const { loaded, journal } = useWorkspace();
  return (
    <section id="workspace-journal" class="plate workspace-plate">
      <h2>Journal</h2>
      <JournalForm today={today()} />
      {loaded && journal.length === 0 && <p class="empty">No journal entries yet.</p>}
      <ul class="items">
        {journal.map((entry) => (
          <JournalItem key={entry.id} entry={entry} />
        ))}
      </ul>
    </section>
  );
}
