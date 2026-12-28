import { openWorkspaceWindow } from '../workspace-window';

export const FIRST_PATH = '/workspace#workspace-first';

export function FirstLink() {
  return (
    <button class="button button-small first-link" type="button" data-hint="Opens the list of what to do first, in the workspace" onClick={() => openWorkspaceWindow(FIRST_PATH)}>
      What to do first
    </button>
  );
}
