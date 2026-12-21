import { useState } from 'preact/hooks';
import { LIMITS } from '../../../src/shared/api';
import { linkPin } from '../outside';
import { findPin, savePin, useWorkspace } from '../workspace-store';

export function SaveLink() {
  const { pins } = useWorkspace();
  const [address, setAddress] = useState('');
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState('');

  async function save(event: Event): Promise<void> {
    event.preventDefault();
    const pin = linkPin(address, title);
    if (pin === null) return setStatus('Paste a web address, such as https://www.example.com/page. An address that starts with http:// is not kept.');
    if (findPin(pins, pin.itemKey) !== undefined) return setStatus('That link is already saved below.');
    if ((await savePin(pin)) === null) return setStatus('The link was not saved. Try again.');
    setAddress('');
    setTitle('');
    setStatus(`Saved: ${pin.title}`);
  }

  return (
    <form class="save-link" onSubmit={(event) => void save(event)}>
      <div class="field">
        <label for="link-address">Save a link or an article. Paste its address</label>
        <input id="link-address" type="text" inputMode="url" maxLength={LIMITS.path} placeholder="https://" value={address} onInput={(event) => setAddress(event.currentTarget.value)} />
      </div>
      <div class="add-row">
        <label class="visually-hidden" for="link-title">
          Name for the link (optional)
        </label>
        <input id="link-title" type="text" maxLength={LIMITS.title} placeholder="Name for it (optional)" value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
        <button data-hint="Saves the address to your pinned items, where it can go into a project or onto a board" class="button button-small button-solid" type="submit">
          Save the link
        </button>
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
    </form>
  );
}
