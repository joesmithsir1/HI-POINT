export const MAIN_WINDOW = 'hi-pointe-main';
const WORKSPACE_WINDOW = 'hi-pointe-workspace';

export function openWorkspaceWindow(): void {
  const opened = open('/workspace', WORKSPACE_WINDOW, 'popup=yes,width=560,height=860');
  if (opened === null) location.assign('/workspace');
  else opened.focus();
}
