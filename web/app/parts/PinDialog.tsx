import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS } from '../../../src/shared/api';
import { showPinDialog, usePinDialogItem } from '../pin-dialog-store';
import { findPin, removePin, updatePin, useWorkspace } from '../workspace-store';
import { openWorkspaceWindow } from '../workspace-window';

export function PinDialog() {
  const itemKey = usePinDialogItem();
  const { pins } = useWorkspace();
  const pin = itemKey === null ? undefined : findPin(pins, itemKey);
  const dialog = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (pin !== undefined && !element.open) {
      setNote(pin.note);
      setStatus('');
      element.showModal();
    }
    if (pin === undefined && element.open) element.close();
  }, [pin?.id]);

  async function saveNote(): Promise<void> {
    if (pin === undefined) return;
    setStatus((await updatePin(pin.id, { note })) ? 'Note saved.' : 'The note was not saved. Try again.');
  }

  async function remove(): Promise<void> {
    if (pin === undefined) return;
    if (await removePin(pin.id)) showPinDialog(null);
    else setStatus('The pin was not removed. Try again.');
  }

  return (
    <dialog class="sheet pin-dialog" ref={dialog} aria-labelledby="pin-dialog-title" onClose={() => showPinDialog(null)}>
      {pin !== undefined && (
        <form method="dialog" class="sheet-body" onSubmit={(event) => event.preventDefault()}>
          <h2 id="pin-dialog-title">Pinned to the workspace</h2>
          <div class="pin-summary">
            <p class="pin-summary-title">{pin.title}</p>
            {pin.detail !== '' && <p class="pin-summary-detail">{pin.detail}</p>}
          </div>
          <div class="field">
            <label for="pin-note">Note (optional)</label>
            <textarea id="pin-note" rows={4} maxLength={LIMITS.note} value={note} onInput={(event) => setNote(event.currentTarget.value)} />
          </div>
          <p class="form-status" role="status">
            {status}
          </p>
          <div class="sheet-actions">
            <button class="button button-solid" type="button" onClick={() => void saveNote()}>
              Save note
            </button>
            <button class="button" type="button" onClick={openWorkspaceWindow}>
              Open workspace
            </button>
            <button class="button" type="button" onClick={() => void remove()}>
              Remove pin
            </button>
            <button class="button" type="button" onClick={() => showPinDialog(null)}>
              Close
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
