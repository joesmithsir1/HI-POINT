import { useEffect, useState } from 'preact/hooks';
import { saveState, watchSaves } from '../api';
import { saveText } from '../save-text';

export function SaveMark() {
  const [saves, setSaves] = useState(saveState);
  useEffect(() => watchSaves(() => setSaves(saveState())), []);
  return (
    <p class={`desk-save is-${saves?.state ?? 'saved'}`} role="status">
      {saveText(saves)}
    </p>
  );
}
