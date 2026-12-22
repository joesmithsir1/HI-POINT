import { isPhone } from './phone';
import { navigate } from './router';

const WORKSPACE_WINDOW = 'hi-pointe-workspace';

function deskFeatures(): string {
  return `popup=yes,width=${Math.min(screen.availWidth, 1600)},height=${Math.min(screen.availHeight, 1000)}`;
}

export function openWorkspaceWindow(path = '/workspace'): void {
  if (isPhone()) return navigate(path);
  const opened = open(path, WORKSPACE_WINDOW, deskFeatures());
  if (opened === null) location.assign(path);
  else opened.focus();
}

export function openBoardWindow(path: string): void {
  openWorkspaceWindow(path);
}
