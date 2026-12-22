import { useEffect, useState } from 'preact/hooks';
import type { PinInput } from '../../../src/shared/api';
import { grabbed } from '../grab';
import { grabOuter, grabSource, grabTarget } from '../grab-dom';
import { showPinDialog } from '../pin-dialog-store';
import { savePin } from '../workspace-store';

const OVER = 'data-grab-over';

export function GrabTool() {
  const [on, setOn] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!on) return;
    let over: Element | null = null;
    const mark = (target: Element | null): void => {
      if (target === over) return;
      over?.removeAttribute(OVER);
      target?.setAttribute(OVER, '');
      over = target;
    };
    const move = (event: Event): void => mark(grabTarget(event.target));
    const press = (event: MouseEvent): void => {
      const target = grabTarget(event.target);
      if (target === null) return;
      event.preventDefault();
      event.stopPropagation();
      let item: PinInput | null = null;
      for (let from: Element | null = target; from !== null && item === null; from = grabOuter(from)) item = grabbed(grabSource(from), location.pathname + location.hash);
      if (item === null) return setStatus('Nothing to save there.');
      setStatus('Saving.');
      void savePin(item).then((saved) => {
        setStatus(saved === null ? 'This was not saved. Try again.' : `Saved: ${item.title}`);
        if (saved !== null) showPinDialog(item.itemKey);
      });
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
  }, [on]);

  if (!on) {
    return (
      <button
        data-hint="Turns on grabbing: then click any row, figure, card or chart to save it to your workspace or a project desk"
        class="grab-toggle"
        type="button"
        onClick={() => {
          setStatus('');
          setOn(true);
        }}
      >
        <span class="grab-mark" aria-hidden="true" />
        Grab
      </button>
    );
  }
  return (
    <div class="grab-bar" role="region" aria-label="Grab">
      <span class="grab-mark" aria-hidden="true" />
      <p class="grab-text" role="status">
        {status === '' ? 'Grab is on. Click any row, figure, card or chart to save it.' : status}
      </p>
      <button data-hint="Turns grabbing off. The Escape key does the same" class="button button-small" type="button" onClick={() => setOn(false)}>
        Turn off
      </button>
    </div>
  );
}
