import { useState } from 'preact/hooks';
import type { CalendarItem } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { clockLabel, longDate } from '../dates';
import { removeCalendarItem, updateCalendarItem } from '../workspace-store';
import { CalendarItemForm } from './CalendarItemForm';
import { ConfirmButton } from './ConfirmButton';

interface CalendarItemRowProps {
  item: CalendarItem;
  today: string;
  showDate?: boolean;
}

export function CalendarItemRow({ item, today, showDate }: CalendarItemRowProps) {
  const [editing, setEditing] = useState(false);
  const done = item.doneAt !== null;
  const overdue = item.kind === 'reminder' && !done && item.onDate < today;

  if (editing) {
    return (
      <li class="item">
        <CalendarItemForm name={`edit-${item.id}`} defaultDate={item.onDate} item={item} onDone={() => setEditing(false)} />
      </li>
    );
  }

  const when = [showDate ? longDate(item.onDate) : '', item.atTime === null ? '' : clockLabel(item.atTime)].filter((part) => part !== '').join(' at ');

  return (
    <li class={`item${done ? ' is-done' : ''}${overdue ? ' is-overdue' : ''}`}>
      {item.kind === 'reminder' ? (
        <label class="item-check">
          <input type="checkbox" checked={done} onChange={(event) => void updateCalendarItem(item.id, { done: event.currentTarget.checked })} />
          <span class="item-title">{item.title}</span>
        </label>
      ) : (
        <p class="item-title">{item.title}</p>
      )}
      <p class={`item-meta${item.kind === 'reminder' ? '' : ' item-meta-flush'}`}>
        {item.kind === 'reminder' ? 'Reminder' : 'Event'}
        {when !== '' && `, ${when}`}
        {overdue && ', overdue'}
      </p>
      {item.note !== '' && <p class={`item-note${item.kind === 'reminder' ? '' : ' item-meta-flush'}`}>{item.note}</p>}
      {item.copiedFrom !== '' && (
        <p class="copy-mark copy-mark-row">
          Copy sent by {item.copiedFrom}, {centralDate(item.createdAt)}
        </p>
      )}
      <div class="item-actions">
        <button data-hint="Changes or removes this item" class="button button-small" type="button" aria-label={`Edit: ${item.title}`} onClick={() => setEditing(true)}>
          Edit
        </button>
        <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={item.title} onConfirm={() => void removeCalendarItem(item.id)} />
      </div>
    </li>
  );
}
