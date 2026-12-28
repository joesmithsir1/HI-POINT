import type { PinInput } from '../../../src/shared/api';
import { askWhere, useSaving } from '../save-store';
import { findPin, useWorkspace } from '../workspace-store';

export function PinButton({ item }: { item: PinInput }) {
  const { pins } = useWorkspace();
  const { savedKeys } = useSaving();
  const saved = findPin(pins, item.itemKey) !== undefined || savedKeys.has(item.itemKey);
  return (
    <button
      data-hint={saved ? 'Already saved. Press to put it somewhere else too' : 'Asks where to save this'}
      class={`pin-button${saved ? ' is-pinned' : ''}`}
      type="button"
      aria-label={`${saved ? 'Saved' : 'Save'}: ${item.title}`}
      onClick={() => askWhere({ title: item.title, item, drawing: null })}
    >
      <span class="pin-mark" aria-hidden="true" />
      {saved ? 'Saved' : 'Save'}
    </button>
  );
}
