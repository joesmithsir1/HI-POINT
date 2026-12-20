import { sentText } from '../lists';
import { sendWorkspace } from '../lists-store';
import { SendCopy } from './SendCopy';

export function SendWorkspace() {
  return (
    <section class="plate workspace-plate send-workspace">
      <h2>Send a copy of this workspace</h2>
      <p class="basis">
        The other person gets their own copy of every project and event in this workspace, every list and every pinned item. Changes they make stay in their copy. This workspace stays as it
        is. Projects saved to the library, to-dos, reminders, the schedule and the journal are not sent. Sending again makes another copy.
      </p>
      <SendCopy
        id="workspace-send"
        hint="Sends a separate copy of the projects, lists and pinned items to that person"
        onSend={async (accountId) => {
          const sent = await sendWorkspace(accountId);
          return sent === null ? null : sentText(sent);
        }}
      />
    </section>
  );
}
