import { useState } from 'preact/hooks';
import type { WorkspaceExtra } from '../../../src/shared/api';
import { sentText, WORKSPACE_EXTRAS } from '../lists';
import { sendWorkspace } from '../lists-store';
import { SendCopy } from './SendCopy';

export function SendWorkspace() {
  const [include, setInclude] = useState<WorkspaceExtra[]>([]);

  return (
    <section class="plate workspace-plate send-workspace">
      <h2>Send a copy of this workspace</h2>
      <p class="basis">
        The other person gets their own copy of every project and event in this workspace, every list and every pinned item. Changes they make stay in their copy. This workspace stays as it
        is. Projects saved to the library are not sent. Sending again makes another copy.
      </p>
      <fieldset class="send-extras">
        <legend>Also send</legend>
        {WORKSPACE_EXTRAS.map(([extra, label]) => (
          <label class="send-extra" key={extra}>
            <input
              type="checkbox"
              checked={include.includes(extra)}
              onChange={(event) => {
                const checked = event.currentTarget.checked;
                setInclude((current) => (checked ? [...current.filter((entry) => entry !== extra), extra] : current.filter((entry) => entry !== extra)));
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <SendCopy
        id="workspace-send"
        hint="Sends a separate copy of the projects, lists, pinned items and anything ticked to that person"
        onSend={async (accountId) => {
          const sent = await sendWorkspace(accountId, include);
          return sent === null ? null : sentText(sent);
        }}
      />
    </section>
  );
}
