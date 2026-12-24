import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, type AreaEvent, type AreaEventInput } from '../../../src/shared/api';
import { addAreaEvent, removeAreaEvent, saveAreaEvent } from '../area-events-store';
import { ConfirmButton } from './ConfirmButton';

export type EventEdit = { kind: 'new' } | { kind: 'edit'; event: AreaEvent };

const BLANK: AreaEventInput = { name: '', held: '', startsOn: '', endsOn: '', place: '', attendance: '', audience: '', about: '', organizer: '', cost: '', link: '', source: '', cannabis: false };

type TextField = Exclude<keyof AreaEventInput, 'cannabis'>;

const TEXT_FIELDS: Array<[TextField, string]> = [
  ['held', 'When it is held, in words'],
  ['place', 'Where'],
  ['attendance', 'Attendance'],
  ['audience', 'Who attends'],
  ['about', 'What it is'],
  ['organizer', 'Organizer'],
  ['cost', 'Cost'],
  ['link', 'Link, starting with https://'],
  ['source', 'Source'],
];

function Form({ event, onClose }: { event?: AreaEvent; onClose: () => void }) {
  const [input, setInput] = useState<AreaEventInput>(() => (event === undefined ? BLANK : { ...BLANK, ...Object.fromEntries(Object.keys(BLANK).map((key) => [key, event[key as keyof AreaEventInput]])) }));
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const change = (key: TextField, value: string): void => setInput((current) => ({ ...current, [key]: value }));

  async function submit(submitted: Event): Promise<void> {
    submitted.preventDefault();
    if (input.name.trim() === '') return setStatus('Enter the name of the event.');
    if (input.endsOn !== '' && input.startsOn === '') return setStatus('Enter the first day before the last day.');
    if (input.endsOn !== '' && input.endsOn < input.startsOn) return setStatus('The last day must not be before the first day.');
    if (input.link !== '' && !/^https:\/\/\S+$/.test(input.link)) return setStatus('The link must start with https://');
    setBusy(true);
    const saved = event === undefined ? await addAreaEvent(input) : await saveAreaEvent(event.id, input);
    setBusy(false);
    if (saved) onClose();
    else setStatus('This was not saved. Try again.');
  }

  async function remove(): Promise<void> {
    if (event === undefined) return;
    setBusy(true);
    const removed = await removeAreaEvent(event.id);
    setBusy(false);
    if (removed) onClose();
    else setStatus('This was not removed. Try again.');
  }

  return (
    <form onSubmit={(submitted) => void submit(submitted)}>
      <div class="field">
        <label for="event-name">Event</label>
        <input id="event-name" type="text" maxLength={LIMITS.listText} value={input.name} onInput={(typed) => change('name', typed.currentTarget.value)} />
      </div>
      <div class="field-row">
        <div class="field">
          <label for="event-starts">First day (optional)</label>
          <input id="event-starts" type="date" value={input.startsOn} onInput={(typed) => change('startsOn', typed.currentTarget.value)} />
        </div>
        <div class="field">
          <label for="event-ends">Last day (optional)</label>
          <input id="event-ends" type="date" value={input.endsOn} onInput={(typed) => change('endsOn', typed.currentTarget.value)} />
        </div>
      </div>
      <label class="item-check">
        <input type="checkbox" checked={input.cannabis} onChange={(changed) => setInput({ ...input, cannabis: changed.currentTarget.checked })} />
        This is a cannabis event
      </label>
      {TEXT_FIELDS.map(([key, label]) => (
        <div class="field" key={key}>
          <label for={`event-${key}`}>{label} (optional)</label>
          <input id={`event-${key}`} type="text" maxLength={LIMITS.listText} value={input[key]} onInput={(typed) => change(key, typed.currentTarget.value)} />
        </div>
      ))}
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="sheet-actions">
        <button data-hint="Saves the change with your name and the date" class="button button-solid" type="submit" disabled={busy}>
          Save
        </button>
        <button data-hint="Closes without saving" class="button" type="button" onClick={onClose}>
          Cancel
        </button>
        {event !== undefined && <ConfirmButton label="Remove this event" confirmLabel="Confirm removal" describes={event.name} onConfirm={() => void remove()} />}
      </div>
    </form>
  );
}

export function AreaEventEditor({ edit, onClose }: { edit: EventEdit | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (edit !== null && !element.open) element.showModal();
    if (edit === null && element.open) element.close();
  }, [edit]);

  return (
    <dialog class="sheet company-editor" ref={dialog} aria-labelledby="event-editor-title" onClose={onClose}>
      {edit !== null && (
        <div class="sheet-body">
          <h2 id="event-editor-title">{edit.kind === 'new' ? 'Add an event' : 'Edit this event'}</h2>
          <p class="basis">The wording you replace or remove is kept on record, with your name and the date.</p>
          <Form key={edit.kind === 'edit' ? edit.event.id : 'new'} event={edit.kind === 'edit' ? edit.event : undefined} onClose={onClose} />
        </div>
      )}
    </dialog>
  );
}
