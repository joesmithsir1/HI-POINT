export const MAIN_WINDOW = 'hi-pointe-main';
const WORKSPACE_WINDOW = 'hi-pointe-workspace';

export function openWorkspaceWindow(path = '/workspace'): void {
  const opened = open(path, WORKSPACE_WINDOW, 'popup=yes,width=560,height=860');
  if (opened === null) location.assign(path);
  else opened.focus();
}
