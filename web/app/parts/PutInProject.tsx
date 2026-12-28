import { useDeskHands } from '../desk-context';
import { askWhere, type SaveAsk } from '../save-store';

export function PutInProject({ ask }: { ask: SaveAsk }) {
  if (useDeskHands()?.inProject === true) return null;
  return (
    <button data-hint="Asks which project to put this in" class="button button-small" type="button" onClick={() => askWhere({ ...ask, shelved: true })}>
      Put in a project
    </button>
  );
}
