import { useEffect, useState } from 'preact/hooks';
import { LIMITS, type PinInput } from '../../../src/shared/api';
import { grabbed } from '../grab';
import { grabOuter, grabSource, grabTarget, pictureTarget } from '../grab-dom';
import { askWhere } from '../save-store';

const OVER = 'data-grab-over';

function itemAt(target: Element): PinInput | null {
  let item: PinInput | null = null;
  for (let from: Element | null = target; from !== null && item === null; from = grabOuter(from)) item = grabbed(grabSource(from), location.pathname + location.hash);
  return item;
}

function titleAt(target: Element): string {
  const named = target.closest('.exportable')?.querySelector('.export-tools')?.getAttribute('aria-label')?.replace(/^Export: /, '') ?? '';
  return (named !== '' ? named : (itemAt(target)?.title ?? document.title)).slice(0, LIMITS.title);
}

export function GrabTool({ on, setOn }: { on: boolean; setOn: (on: boolean) => void }) {
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!on) return;
    setStatus('');
    let over: Element | null = null;
    const targetOf = (from: EventTarget | null): Element | null => grabTarget(from) ?? pictureTarget(from);
    const mark = (target: Element | null): void => {
      if (target === over) return;
      over?.removeAttribute(OVER);
      target?.setAttribute(OVER, '');
      over = target;
    };
    const move = (event: Event): void => mark(targetOf(event.target));
    const press = (event: MouseEvent): void => {
      const target = targetOf(event.target);
      if (target === null) return;
      event.preventDefault();
      event.stopPropagation();
      const item = itemAt(target);
      const drawing = pictureTarget(event.target);
      if (item === null && drawing === null) return setStatus('Nothing to save there.');
      mark(null);
      askWhere({ title: item?.title ?? titleAt(target), item, drawing });
      setOn(false);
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

  if (!on) return null;
  return (
    <div class="grab-bar" role="region" aria-label="Save from this page">
      <span class="grab-mark" aria-hidden="true" />
      <p class="grab-text" role="status">
        {status !== '' ? status : 'Choose anything on the page to save it.'}
      </p>
      <button data-hint="Stops saving. The Escape key does the same" class="button button-small" type="button" onClick={() => setOn(false)}>
        Cancel
      </button>
    </div>
  );
}
