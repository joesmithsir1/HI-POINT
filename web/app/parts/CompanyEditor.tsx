import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, type CompanyChapter, type CompanyItem } from '../../../src/shared/api';
import { addCompanyItem, removeCompanyItem, saveCompanyItem, saveCompanyPoint } from '../company-store';
import { longDate } from '../dates';
import { ConfirmButton } from './ConfirmButton';

export type CompanyEdit = { kind: 'item'; chapter: CompanyChapter; item: CompanyItem } | { kind: 'new'; chapter: CompanyChapter } | { kind: 'point'; chapter: CompanyChapter };

function heading(edit: CompanyEdit): string {
  const noun = edit.chapter.kind === 'timeline' ? 'event' : 'fact';
  if (edit.kind === 'point') return `Edit the summary of ${edit.chapter.title}`;
  return edit.kind === 'item' ? `Edit this ${noun}` : `Add ${noun === 'event' ? 'an event' : 'a fact'} to ${edit.chapter.title}`;
}

function PointForm({ chapter, onClose }: { chapter: CompanyChapter; onClose: () => void }) {
  const [point, setPoint] = useState(chapter.point);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: Event): Promise<void> {
    event.preventDefault();
    if (point.trim() === '') return setStatus('Enter the summary.');
    setBusy(true);
    const saved = await saveCompanyPoint(chapter.slug, point);
    setBusy(false);
    if (saved) onClose();
    else setStatus('This was not saved. Try again.');
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <div class="field">
        <label for="company-point">Summary shown at the top of the chapter and on its card</label>
        <textarea id="company-point" rows={4} maxLength={LIMITS.companyPoint} value={point} onInput={(event) => setPoint(event.currentTarget.value)} />
      </div>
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
      </div>
    </form>
  );
}

function ItemForm({ chapter, item, onClose }: { chapter: CompanyChapter; item?: CompanyItem; onClose: () => void }) {
  const dated = chapter.kind === 'timeline';
  const [label, setLabel] = useState(item?.label ?? '');
  const [happenedOn, setHappenedOn] = useState(item?.happenedOn ?? '');
  const [value, setValue] = useState(item?.value ?? '');
  const [detail, setDetail] = useState(item?.detail ?? '');
  const [source, setSource] = useState(item?.source ?? '');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  function chooseDate(date: string): void {
    if (label.trim() === '' || (happenedOn !== '' && label === longDate(happenedOn))) setLabel(date === '' ? '' : longDate(date));
    setHappenedOn(date);
  }

  async function submit(event: Event): Promise<void> {
    event.preventDefault();
    if (dated && happenedOn === '') return setStatus('Choose the date.');
    if (label.trim() === '') return setStatus(dated ? 'Enter the date as it should be written.' : 'Enter a label.');
    if (value.trim() === '') return setStatus(dated ? 'Enter what happened.' : 'Enter the fact.');
    setBusy(true);
    const input = { label, value, detail, source, happenedOn: dated ? happenedOn : '' };
    const saved = item === undefined ? await addCompanyItem(chapter.slug, input) : await saveCompanyItem(item.id, input);
    setBusy(false);
    if (saved) onClose();
    else setStatus('This was not saved. Try again.');
  }

  async function remove(): Promise<void> {
    if (item === undefined) return;
    setBusy(true);
    const removed = await removeCompanyItem(item.id);
    setBusy(false);
    if (removed) onClose();
    else setStatus('This was not removed. Try again.');
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      {dated ? (
        <div class="field-row">
          <div class="field">
            <label for="company-date">Date, used to place it in order</label>
            <input id="company-date" type="date" value={happenedOn} onInput={(event) => chooseDate(event.currentTarget.value)} />
          </div>
          <div class="field">
            <label for="company-label">Date as written on the page</label>
            <input id="company-label" type="text" maxLength={LIMITS.companyLabel} value={label} onInput={(event) => setLabel(event.currentTarget.value)} />
          </div>
        </div>
      ) : (
        <div class="field">
          <label for="company-label">Label</label>
          <input id="company-label" type="text" maxLength={LIMITS.companyLabel} value={label} onInput={(event) => setLabel(event.currentTarget.value)} />
        </div>
      )}
      <div class="field">
        <label for="company-value">{dated ? 'What happened' : 'Fact'}</label>
        <textarea id="company-value" rows={3} maxLength={LIMITS.companyValue} value={value} onInput={(event) => setValue(event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="company-detail">More detail (optional)</label>
        <textarea id="company-detail" rows={5} maxLength={LIMITS.companyDetail} value={detail} onInput={(event) => setDetail(event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="company-source">Source (optional)</label>
        <input id="company-source" type="text" maxLength={LIMITS.companySource} value={source} onInput={(event) => setSource(event.currentTarget.value)} />
      </div>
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
        {item !== undefined && (
          <ConfirmButton label={dated ? 'Remove this event' : 'Remove this fact'} confirmLabel="Confirm removal" describes={item.label} onConfirm={() => void remove()} />
        )}
      </div>
    </form>
  );
}

export function CompanyEditor({ edit, onClose }: { edit: CompanyEdit | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (edit !== null && !element.open) element.showModal();
    if (edit === null && element.open) element.close();
  }, [edit]);

  return (
    <dialog class="sheet company-editor" ref={dialog} aria-labelledby="company-editor-title" onClose={onClose}>
      {edit !== null && (
        <div class="sheet-body">
          <h2 id="company-editor-title">{heading(edit)}</h2>
          <p class="basis">The wording you replace or remove is kept on record, with your name and the date.</p>
          {edit.kind === 'point' ? (
            <PointForm chapter={edit.chapter} onClose={onClose} />
          ) : (
            <ItemForm chapter={edit.chapter} item={edit.kind === 'item' ? edit.item : undefined} onClose={onClose} />
          )}
        </div>
      )}
    </dialog>
  );
}
