import { useEffect, useRef, useState } from 'preact/hooks';
import { HOUSE_PROMOTION_KINDS, LIMITS, type HousePromotion, type HousePromotionKind } from '../../../src/shared/api';
import { WEEKDAYS } from '../dates';
import { KIND_TITLES } from '../house-promotions';
import { addHousePromotion, removeHousePromotion, saveHousePromotion } from '../house-promotions-store';
import { ConfirmButton } from './ConfirmButton';

export type PromotionEdit = { kind: 'new' } | { kind: 'edit'; promotion: HousePromotion };

function Form({ promotion, onClose }: { promotion?: HousePromotion; onClose: () => void }) {
  const [kind, setKind] = useState<HousePromotionKind>(promotion?.kind ?? 'schedule');
  const [name, setName] = useState(promotion?.name ?? '');
  const [gives, setGives] = useState(promotion?.gives ?? '');
  const [who, setWho] = useState(promotion?.who ?? '');
  const [days, setDays] = useState(promotion?.days ?? '');
  const [startsAt, setStartsAt] = useState(promotion?.startsAt ?? '');
  const [endsAt, setEndsAt] = useState(promotion?.endsAt ?? '');
  const [rules, setRules] = useState(promotion?.rules ?? '');
  const [source, setSource] = useState(promotion?.source ?? '');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  function toggleDay(day: number): void {
    const key = String(day);
    setDays(days.includes(key) ? days.replace(key, '') : [...days, key].sort().join(''));
  }

  async function submit(event: Event): Promise<void> {
    event.preventDefault();
    if (name.trim() === '') return setStatus('Enter the name of the promotion.');
    if (gives.trim() === '') return setStatus('Enter what the promotion gives.');
    if ((startsAt === '') !== (endsAt === '')) return setStatus('Enter both a start time and an end time, or neither.');
    if (startsAt !== '' && endsAt <= startsAt) return setStatus('The end time must be after the start time.');
    if (startsAt !== '' && days === '') return setStatus('Choose the days these hours apply to.');
    setBusy(true);
    const input = { kind, name, gives, who, days, startsAt, endsAt, rules, source };
    const saved = promotion === undefined ? await addHousePromotion(input) : await saveHousePromotion(promotion.id, input);
    setBusy(false);
    if (saved) onClose();
    else setStatus('This was not saved. Try again.');
  }

  async function remove(): Promise<void> {
    if (promotion === undefined) return;
    setBusy(true);
    const removed = await removeHousePromotion(promotion.id);
    setBusy(false);
    if (removed) onClose();
    else setStatus('This was not removed. Try again.');
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <div class="field">
        <span class="field-label" id="promotion-kind">
          Group
        </span>
        <div class="segmented offer-choices" role="group" aria-labelledby="promotion-kind">
          {HOUSE_PROMOTION_KINDS.map((value) => (
            <button key={value} type="button" class="segment" aria-pressed={kind === value} onClick={() => setKind(value)}>
              {KIND_TITLES[value]}
            </button>
          ))}
        </div>
      </div>
      <div class="field">
        <label for="promotion-name">Name</label>
        <input id="promotion-name" type="text" maxLength={LIMITS.promotionName} value={name} onInput={(event) => setName(event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="promotion-gives">What it gives</label>
        <input id="promotion-gives" type="text" maxLength={LIMITS.promotionGives} value={gives} onInput={(event) => setGives(event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="promotion-who">Who it is for (optional)</label>
        <input id="promotion-who" type="text" maxLength={LIMITS.promotionWho} value={who} onInput={(event) => setWho(event.currentTarget.value)} />
      </div>
      <div class="field">
        <span class="field-label" id="promotion-days">
          Days it runs. Choose none if it is not tied to a day
        </span>
        <div class="segmented offer-days" role="group" aria-labelledby="promotion-days">
          {WEEKDAYS.map((weekday, day) => (
            <button key={weekday} type="button" class="segment" aria-pressed={days.includes(String(day))} aria-label={weekday} onClick={() => toggleDay(day)}>
              {weekday.slice(0, 3)}
            </button>
          ))}
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="promotion-starts">Starts at (optional)</label>
          <input id="promotion-starts" type="time" value={startsAt} onInput={(event) => setStartsAt(event.currentTarget.value)} />
        </div>
        <div class="field">
          <label for="promotion-ends">Ends at (optional)</label>
          <input id="promotion-ends" type="time" value={endsAt} onInput={(event) => setEndsAt(event.currentTarget.value)} />
        </div>
      </div>
      <div class="field">
        <label for="promotion-rules">Rules (optional)</label>
        <textarea id="promotion-rules" rows={4} maxLength={LIMITS.promotionRules} value={rules} onInput={(event) => setRules(event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="promotion-source">Source (optional)</label>
        <input id="promotion-source" type="text" maxLength={LIMITS.companySource} value={source} onInput={(event) => setSource(event.currentTarget.value)} />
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
        {promotion !== undefined && <ConfirmButton label="Remove this promotion" confirmLabel="Confirm removal" describes={promotion.name} onConfirm={() => void remove()} />}
      </div>
    </form>
  );
}

export function HousePromotionEditor({ edit, onClose }: { edit: PromotionEdit | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (edit !== null && !element.open) element.showModal();
    if (edit === null && element.open) element.close();
  }, [edit]);

  return (
    <dialog class="sheet company-editor" ref={dialog} aria-labelledby="promotion-editor-title" onClose={onClose}>
      {edit !== null && (
        <div class="sheet-body">
          <h2 id="promotion-editor-title">{edit.kind === 'new' ? 'Add a promotion' : 'Edit this promotion'}</h2>
          <p class="basis">The wording you replace or remove is kept on record, with your name and the date.</p>
          <Form key={edit.kind === 'edit' ? edit.promotion.id : 'new'} promotion={edit.kind === 'edit' ? edit.promotion : undefined} onClose={onClose} />
        </div>
      )}
    </dialog>
  );
}
