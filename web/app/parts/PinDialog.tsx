import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS } from '../../../src/shared/api';
import { showPinDialog, usePinDialogItem } from '../pin-dialog-store';
import { BOARD_PATH } from '../board';
import { GRAB_PROJECT_KEY } from '../grab';
import { addMaterial, putOnBoard, useProjects } from '../projects-store';
import { findPin, removePin, updatePin, useWorkspace } from '../workspace-store';
import { openBoardWindow, openWorkspaceWindow } from '../workspace-window';

function rememberedProject(): string {
  try {
    return localStorage.getItem(GRAB_PROJECT_KEY) ?? '';
  } catch {
    return '';
  }
}

export function PinDialog() {
  const itemKey = usePinDialogItem();
  const { pins } = useWorkspace();
  const pin = itemKey === null ? undefined : findPin(pins, itemKey);
  const dialog = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const [projectId, setProjectId] = useState(rememberedProject);
  const [boardOf, setBoardOf] = useState<number | null>(null);
  const projects = (useProjects() ?? []).filter((project) => !project.archived);
  const chosen = projects.find((candidate) => String(candidate.id) === projectId);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (pin !== undefined && !element.open) {
      setNote(pin.note);
      setStatus('');
      setBoardOf(null);
      element.showModal();
    }
    if (pin === undefined && element.open) element.close();
  }, [pin?.id]);

  async function saveNote(): Promise<void> {
    if (pin === undefined) return;
    setStatus((await updatePin(pin.id, { note })) ? 'Note saved.' : 'The note was not saved. Try again.');
  }

  function choose(value: string): void {
    setProjectId(value);
    setBoardOf(null);
    try {
      localStorage.setItem(GRAB_PROJECT_KEY, value);
    } catch {
      return;
    }
  }

  async function addToProject(): Promise<void> {
    if (pin === undefined || chosen === undefined) return setStatus('Choose a project first.');
    const added = await addMaterial(chosen.id, { itemKey: pin.itemKey, title: pin.title, detail: pin.detail, path: pin.path });
    setStatus(added ? `Added to ${chosen.title}.` : 'This was not added to the project. Try again.');
  }

  async function toBoard(): Promise<void> {
    if (pin === undefined || chosen === undefined) return setStatus('Choose a project first.');
    const placed = await putOnBoard(chosen.id, { itemKey: pin.itemKey, title: pin.title, detail: pin.detail, path: pin.path });
    setBoardOf(placed ? chosen.id : null);
    setStatus(placed ? `On the board of ${chosen.title}.` : 'This was not put on the board. Try again.');
  }

  async function remove(): Promise<void> {
    if (pin === undefined) return;
    if (await removePin(pin.id)) showPinDialog(null);
    else setStatus('The pin was not removed. Try again.');
  }

  return (
    <dialog class="sheet pin-dialog" ref={dialog} aria-labelledby="pin-dialog-title" onClose={() => showPinDialog(null)}>
      {pin !== undefined && (
        <form method="dialog" class="sheet-body" onSubmit={(event) => event.preventDefault()}>
          <h2 id="pin-dialog-title">Pinned to the workspace</h2>
          <div class="pin-summary">
            <p class="pin-summary-title">{pin.title}</p>
            {pin.detail !== '' && <p class="pin-summary-detail">{pin.detail}</p>}
          </div>
          <div class="field">
            <label for="pin-note">Note (optional)</label>
            <textarea id="pin-note" rows={4} maxLength={LIMITS.note} value={note} onInput={(event) => setNote(event.currentTarget.value)} />
          </div>
          {projects.length > 0 && (
            <div class="field pin-project">
              <label for="pin-project">Use in a project or event</label>
              <div class="add-row">
                <select id="pin-project" value={chosen === undefined ? '' : projectId} onChange={(event) => choose(event.currentTarget.value)}>
                  <option value="">Choose a project</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.title}
                    </option>
                  ))}
                </select>
                <button data-hint="Adds this pin to the project chosen" class="button" type="button" onClick={() => void addToProject()}>
                  Add to project
                </button>
                <button data-hint="Adds this pin to the project chosen and puts it on that project’s board" class="button" type="button" onClick={() => void toBoard()}>
                  Put on its board
                </button>
                {boardOf !== null && (
                  <button data-hint="Opens that project’s board in its own window" class="button" type="button" onClick={() => openBoardWindow(BOARD_PATH(boardOf))}>
                    Open the board
                  </button>
                )}
              </div>
            </div>
          )}
          <p class="form-status" role="status">
            {status}
          </p>
          <div class="sheet-actions">
            <button data-hint="Saves the note on this pin" class="button button-solid" type="button" onClick={() => void saveNote()}>
              Save note
            </button>
            <button data-hint="Opens your workspace in its own window" class="button" type="button" onClick={() => openWorkspaceWindow()}>
              Open workspace
            </button>
            <button data-hint="Removes this pin from your workspace" class="button" type="button" onClick={() => void remove()}>
              Remove pin
            </button>
            <button data-hint="Closes this pin" class="button" type="button" onClick={() => showPinDialog(null)}>
              Close
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
