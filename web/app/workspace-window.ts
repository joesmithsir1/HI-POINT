export const MAIN_WINDOW = 'hi-pointe-main';
const WORKSPACE_WINDOW = 'hi-pointe-workspace';

export function openWorkspaceWindow(path = '/workspace'): void {
  const opened = open(path, WORKSPACE_WINDOW, 'popup=yes,width=560,height=860');
  if (opened === null) location.assign(path);
  else opened.focus();
}

const BOARD_WINDOW = 'hi-pointe-board';

export function openBoardWindow(path: string): void {
  const opened = open(path, BOARD_WINDOW, 'popup=yes,width=1280,height=860');
  if (opened === null) location.assign(path);
  else opened.focus();
}

