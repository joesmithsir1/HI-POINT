import { centralTime } from '../shared/central-time';
import type { SaveState } from './api';

export function saveText(saves: SaveState | null): string {
  if (saves === null) return 'Saves by itself';
  if (saves.state === 'saving') return 'Saving';
  return saves.state === 'failed' ? 'The last change was not saved' : `Saved ${centralTime(saves.at)}`;
}
