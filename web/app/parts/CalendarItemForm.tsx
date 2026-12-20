import { useState } from 'preact/hooks';
import { LIMITS, type CalendarItem, type CalendarKind } from '../../../src/shared/api';
import { addCalendarItem, updateCalendarItem } from '../workspace-store';

interface CalendarItemFormProps {
  name: string;
  defaultDate: string;
  fixedDate?: boolean;
  fixedKind?: CalendarKind;
  item?: CalendarItem;
  onDone?: () => void;
}

const KINDS: Array<[CalendarKind, string]> = [
  ['event', 'Event'],
  ['reminder', 'Reminder'],
];

export function CalendarItemForm({ name, defaultDate, fixedDate, fixedKind, item, onDone }: CalendarItemFormProps) {
  const [kind, setKind] = useState<CalendarKind>(item?.kind ?? fixedKind ?? 'event');
  const [title, setTitle] = useState(item?.title ?? '');
  const [onDate, setOnDate] = useState(item?.onDate ?? defaultDate);
  const [atTime, setAtTime] = useState(item?.atTime ?? '');
  const [note, setNote] = useState(item?.note ?? '');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const date = fixedDate && item === undefined ? defaultDate : onDate;

  async function submit(event: Event): Promise<void> {
    event.preventDefault();
    if (title.trim() === '') return setStatus('Enter a title.');
    if (date === '') return setStatus('Choose a date.');
    setBusy(true);
    const input = { kind, title, onDate: date, atTime: atTime === '' ? null : atTime, note };
    const saved = item === undefined ? await addCalendarItem(input) : await updateCalendarItem(item.id, input);
    setBusy(false);
    if (!saved) return setStatus('This was not saved. Try again.');
    setStatus('');
    if (item === undefined) {
      setTitle('');
      setAtTime('');
      setNote('');
    }
    onDone?.();
  }

  return (
    <form class="calendar-form" onSubmit={(event) => void submit(event)}>
      <div class="field">
        <label for={`${name}-title`}>Title</label>
        <input id={`${name}-title`} type="text" maxLength={LIMITS.title} value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
      </div>
      {fixedKind === undefined && (
        <div class="field">
          <span class="field-label" id={`${name}-kind`}>
            Type
          </span>
          <div class="segmented" role="group" aria-labelledby={`${name}-kind`}>
            {KINDS.map(([value, label]) => (
              <button key={value} type="button" class="segment" aria-pressed={kind === value} onClick={() => setKind(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      <div class="field-row">
        {(!fixedDate || item !== undefined) && (
          <div class="field">
            <label for={`${name}-date`}>Date</label>
            <input id={`${name}-date`} type="date" value={onDate} onInput={(event) => setOnDate(event.currentTarget.value)} />
          </div>
        )}
        <div class="field">
          <label for={`${name}-time`}>Time (optional)</label>
          <input id={`${name}-time`} type="time" value={atTime} onInput={(event) => setAtTime(event.currentTarget.value)} />
        </div>
      </div>
      <div class="field">
        <label for={`${name}-note`}>Note (optional)</label>
        <textarea id={`${name}-note`} rows={2} maxLength={LIMITS.calendarNote} value={note} onInput={(event) => setNote(event.currentTarget.value)} />
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="item-actions">
        <button data-hint="Saves this to your calendar" class="button button-solid" type="submit" disabled={busy}>
          {item === undefined ? (kind === 'reminder' ? 'Add reminder' : 'Add event') : 'Save changes'}
        </button>
        {item !== undefined && (
          <button data-hint="Closes the form without saving" class="button" type="button" onClick={onDone}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
