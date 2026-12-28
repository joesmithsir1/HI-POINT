import { useEffect, useRef, useState } from 'preact/hooks';
import { currentProjectId, lastOpenedFirst } from '../current-project';
import { START_PATH } from '../plans';
import { useProjects } from '../projects-store';
import { askWhere, clearDone, saveIt, undoSave, useSaving, type SaveAs, type SaveTo } from '../save-store';
import { openWorkspaceWindow } from '../workspace-window';

const SHOWN_FIRST = 4;
const WAYS: Array<[SaveAs, string]> = [
  ['words', 'Words'],
  ['picture', 'Picture'],
];

export function SaveWindow() {
  const { asked, done } = useSaving();
  const dialog = useRef<HTMLDialogElement>(null);
  const [as, setAs] = useState<SaveAs>('words');
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const current = currentProjectId();
  const projects = lastOpenedFirst(useProjects() ?? [], current);
  const shown = all ? projects : projects.slice(0, SHOWN_FIRST);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (asked !== null && !element.open) {
      setAs(asked.item === null ? 'picture' : 'words');
      setAll(false);
      setBusy(false);
      setStatus('');
      element.showModal();
    }
    if (asked === null && element.open) element.close();
  }, [asked]);

  useEffect(() => {
    if (done === null) return;
    const timer = setTimeout(clearDone, 9000);
    return () => clearTimeout(timer);
  }, [done]);

  async function choose(to: SaveTo): Promise<void> {
    if (asked === null || busy) return;
    setBusy(true);
    setStatus(as === 'picture' ? 'Making the picture.' : 'Saving.');
    const before = to.kind === 'project' ? (projects.find((project) => project.id === to.id)?.materials ?? 0) : 0;
    const problem = await saveIt(asked, as, to, before);
    setBusy(false);
    setStatus(problem ?? '');
    if (problem === null && to.kind === 'new') openWorkspaceWindow(START_PATH);
  }

  return (
    <>
      <dialog class="sheet save-window" ref={dialog} aria-labelledby="save-window-title" onClose={() => askWhere(null)}>
        {asked !== null && (
          <div class="sheet-body">
            <h2 id="save-window-title">Where does this go?</h2>
            <p class="save-what">{asked.title}</p>
            {asked.item !== null && asked.drawing !== null && (
              <div class="segmented save-ways" role="group" aria-label="Save as">
                {WAYS.map(([id, label]) => (
                  <button key={id} type="button" class="segment" aria-pressed={as === id} onClick={() => setAs(id)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            <div class="save-places">
              {shown.map((project) => (
                <button key={project.id} class="save-place" type="button" disabled={busy} data-hint="Saves this to the project" onClick={() => void choose({ kind: 'project', id: project.id, title: project.title })}>
                  {project.title}
                  {project.id === current && <span class="save-place-note">You had this open last</span>}
                </button>
              ))}
              {shown.length < projects.length && (
                <button class="save-more" type="button" data-hint="Shows your other projects" onClick={() => setAll(true)}>
                  Other projects
                </button>
              )}
              <button class="save-place is-quiet" type="button" disabled={busy} data-hint="Starts a project with this already in it" onClick={() => void choose({ kind: 'new' })}>
                Start a new project with it
              </button>
              {asked.shelved !== true && (
                <button class="save-place is-quiet" type="button" disabled={busy} data-hint="Puts this on your Saved shelf" onClick={() => void choose({ kind: 'any' })}>
                  Keep it for any project
                </button>
              )}
            </div>
            <p class="form-status" role="status">
              {status}
            </p>
            <div class="sheet-actions">
              <button data-hint="Closes this without saving" class="button" type="button" onClick={() => askWhere(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </dialog>
      <div class="save-done" role="status" data-on={done === null ? undefined : ''}>
        {done !== null && (
          <>
            <span>{done.text}</span>
            {done.undo !== null && (
              <button type="button" data-hint="Takes back what was just saved" onClick={() => void undoSave()}>
                Undo
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}
