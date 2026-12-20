import { useState } from 'preact/hooks';
import type { PinInput } from '../../../src/shared/api';
import { showPinDialog } from '../pin-dialog-store';
import { findPin, savePin, useWorkspace } from '../workspace-store';

export function PinButton({ item }: { item: PinInput }) {
  const { pins } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const pinned = findPin(pins, item.itemKey) !== undefined;

  async function press(): Promise<void> {
    if (pinned) {
      showPinDialog(item.itemKey);
      return;
    }
    setBusy(true);
    const saved = await savePin(item);
    setBusy(false);
    setFailed(saved === null);
    if (saved !== null) showPinDialog(item.itemKey);
  }

  return (
    <button data-hint={pinned ? 'Opens this pin to add a note or add it to a project' : 'Saves this to your workspace'}
      class={`pin-button${pinned ? ' is-pinned' : ''}`}
      type="button"
      disabled={busy}
      aria-pressed={pinned}
      aria-label={pinned ? `Pinned: ${item.title}. Open the pin.` : `Pin to the workspace: ${item.title}`}
      onClick={() => void press()}
    >
      <span class="pin-mark" aria-hidden="true" />
      {failed ? 'Not saved. Try again' : pinned ? 'Pinned' : 'Pin'}
    </button>
  );
}
