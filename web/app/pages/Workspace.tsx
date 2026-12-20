import { useState } from 'preact/hooks';
import { LIMITS, type Pin, type Todo } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import logo from '../../shared/hi-pointe-logo.webp';
import { progress } from '../cycle';
import { addTodo, removePin, removeTodo, updatePin, updateTodo, useWorkspace } from '../workspace-store';
import { MAIN_WINDOW } from '../workspace-window';

function Progress({ done, total }: { done: number; total: number }) {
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
        <button class="button button-small" type="button" disabled={note === pin.note} onClick={() => void saveNote()}>
          Save note
        </button>
        <a class="button button-small" href={pin.path} target={MAIN_WINDOW}>
          Open in the site
        </a>
        <button class="button button-small" type="button" onClick={() => void removePin(pin.id)}>
          Remove
        </button>
      </div>
    </li>
  );
}

function TodoItem({ todo }: { todo: Todo }) {
  const done = todo.doneAt !== null;
  return (
    <li class={`item item-todo${done ? ' is-done' : ''}`}>
      <label class="item-check">
        <input type="checkbox" checked={done} onChange={(event) => void updateTodo(todo.id, { done: event.currentTarget.checked })} />
        <span class="item-title">{todo.text}</span>
      </label>
      <button class="button button-small" type="button" aria-label={`Remove: ${todo.text}`} onClick={() => void removeTodo(todo.id)}>
        Remove
      </button>
    </li>
  );
}

export function Workspace() {
  const { loaded, failed, pins, todos } = useWorkspace();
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
    <div class="workspace">
      <header class="masthead">
        <div class="crest masthead-crest">
          <img src={logo} alt="Hi-Pointe Cannabis" width="960" height="484" />
        </div>
        <h1 class="workspace-title">Workspace</h1>
      </header>
      <main class="workspace-grid" id="content">
        {failed && !loaded && <p class="notice">The workspace did not load. Reload this page.</p>}
        <section class="plate workspace-plate">
          <h2>Pinned items</h2>
          {pins.length > 0 && <Progress done={pins.filter((pin) => pin.doneAt !== null).length} total={pins.length} />}
          {loaded && pins.length === 0 && <p class="empty">Nothing is pinned yet. Use the Pin button on any item in the site.</p>}
          <ul class="items">
            {pins.map((pin) => (
              <PinItem key={pin.id} pin={pin} />
            ))}
          </ul>
        </section>
        <section class="plate workspace-plate">
          <h2>To-do list</h2>
          <form class="add-row" onSubmit={(event) => void add(event)}>
            <label class="visually-hidden" for="todo-text">
              New to-do
            </label>
            <input id="todo-text" type="text" maxLength={LIMITS.todoText} placeholder="New to-do" value={text} onInput={(event) => setText(event.currentTarget.value)} />
            <button class="button button-solid" type="submit">
              Add
            </button>
          </form>
          <p class="form-status" role="status">
            {status}
          </p>
          {todos.length > 0 && <Progress done={todos.filter((todo) => todo.doneAt !== null).length} total={todos.length} />}
          {loaded && todos.length === 0 && <p class="empty">No to-dos yet.</p>}
          <ul class="items">
            {todos.map((todo) => (
              <TodoItem key={todo.id} todo={todo} />
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
