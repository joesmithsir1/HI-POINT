import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, type Picture, type PinInput } from '../../../src/shared/api';
import { grabbed } from '../grab';
import { grabOuter, grabSource, grabTarget, pictureTarget } from '../grab-dom';
import { pictureOf } from '../grab-picture';
import { shrinkPicture } from '../picture-shrink';
import { keepPicture, usePictures } from '../pictures-store';
import { showPinDialog } from '../pin-dialog-store';
import { savePin } from '../workspace-store';
import { openWorkspaceWindow } from '../workspace-window';
import { PictureCard } from './Pictures';

const OVER = 'data-grab-over';
type SaveAs = 'words' | 'picture';
const WAYS: Array<[SaveAs, string, string]> = [
  ['words', 'Words', 'Saves what it says as a pin, with a link back to this page'],
  ['picture', 'Picture', 'Saves a picture of exactly what you click: a chart, a map, a table or a card'],
];

function itemAt(target: Element): PinInput | null {
  let item: PinInput | null = null;
  for (let from: Element | null = target; from !== null && item === null; from = grabOuter(from)) item = grabbed(grabSource(from), location.pathname + location.hash);
  return item;
}

function titleAt(target: Element): string {
  const named = target.closest('.exportable')?.querySelector('.export-tools')?.getAttribute('aria-label')?.replace(/^Export: /, '') ?? '';
  return (named !== '' ? named : (itemAt(target)?.title ?? document.title)).slice(0, LIMITS.title);
}

function PictureWindow({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { pictures } = usePictures();
  const dialog = useRef<HTMLDialogElement>(null);
  const picture: Picture | undefined = id === null ? undefined : pictures?.find((candidate) => candidate.id === id);
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (picture !== undefined && !element.open) element.showModal();
    if (picture === undefined && element.open) element.close();
  }, [picture?.id]);
  return (
    <dialog class="sheet pin-dialog grab-picture" ref={dialog} aria-labelledby="grab-picture-title" onClose={onClose}>
      {picture !== undefined && (
        <div class="sheet-body">
          <h2 id="grab-picture-title">Picture saved to the workspace</h2>
          <ul class="picture-list">
            <PictureCard picture={picture} />
          </ul>
          <div class="sheet-actions">
            <button data-hint="Opens your workspace in its own window" class="button" type="button" onClick={() => openWorkspaceWindow()}>
              Open workspace
            </button>
            <button data-hint="Closes this picture" class="button button-solid" type="button" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

export function GrabTool({ on, setOn }: { on: boolean; setOn: (on: boolean) => void }) {
  const [status, setStatus] = useState('');
  const [way, setWay] = useState<SaveAs>('words');
  const [kept, setKept] = useState<number | null>(null);

  useEffect(() => {
    if (!on) return;
    setStatus('');
    let over: Element | null = null;
    let busy = false;
    const targetOf = way === 'picture' ? pictureTarget : grabTarget;
    const mark = (target: Element | null): void => {
      if (target === over) return;
      over?.removeAttribute(OVER);
      target?.setAttribute(OVER, '');
      over = target;
    };
    const move = (event: Event): void => mark(targetOf(event.target));
    const saveWords = (target: Element): void => {
      const item = itemAt(target);
      if (item === null) return setStatus('Nothing to save there.');
      setStatus('Saving.');
      void savePin(item).then((saved) => {
        setStatus(saved === null ? 'This was not saved. Try again.' : `Saved: ${item.title}`);
        if (saved !== null) showPinDialog(item.itemKey);
      });
    };
    const saveDrawing = async (target: Element): Promise<void> => {
      if (busy) return;
      busy = true;
      mark(null);
      setStatus('Making the picture.');
      const title = titleAt(target);
      const blob = await pictureOf(target);
      const small = blob === null ? null : await shrinkPicture(blob);
      const picture = small === null ? null : await keepPicture({ title, width: small.width, height: small.height, data: small.data });
      busy = false;
      if (picture === 'full') return setStatus(`You have ${LIMITS.picturesPerAccount} pictures, the most the workspace holds. Remove one first.`);
      if (picture === null) return setStatus('The picture was not saved. Try again.');
      setStatus(`Saved: ${title}`);
      setKept(picture.id);
    };
    const press = (event: MouseEvent): void => {
      const target = targetOf(event.target);
      if (target === null) return;
      event.preventDefault();
      event.stopPropagation();
      if (way === 'picture') void saveDrawing(target);
      else saveWords(target);
    };
    const key = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && document.querySelector('dialog[open]') === null) setOn(false);
    };
    document.documentElement.setAttribute('data-grabbing', '');
    document.addEventListener('pointerover', move, true);
    document.addEventListener('click', press, true);
    document.addEventListener('keydown', key);
    return () => {
      mark(null);
      document.documentElement.removeAttribute('data-grabbing');
      document.removeEventListener('pointerover', move, true);
      document.removeEventListener('click', press, true);
      document.removeEventListener('keydown', key);
    };
  }, [on, way]);

  if (!on) return null;
  return (
    <>
      <div class="grab-bar" role="region" aria-label="Grab">
        <span class="grab-mark" aria-hidden="true" />
        <div class="segmented grab-ways" role="group" aria-label="Save as">
          {WAYS.map(([id, label, hint]) => (
            <button key={id} type="button" class="segment" aria-pressed={way === id} data-hint={hint} onClick={() => setWay(id)}>
              {label}
            </button>
          ))}
        </div>
        <p class="grab-text" role="status">
          {status !== '' ? status : way === 'words' ? 'Choose any row, figure or card to save what it says.' : 'Choose any chart, map, table or card to save a picture of it.'}
        </p>
        <button data-hint="Turns grabbing off. The Escape key does the same" class="button button-small" type="button" onClick={() => setOn(false)}>
          Turn off
        </button>
      </div>
      <PictureWindow id={kept} onClose={() => setKept(null)} />
    </>
  );
}
