import { placeHint } from './hint-place';

const DELAY_MS = 320;

export function startHints(): void {
  const tip = document.createElement('div');
  tip.className = 'hint';
  tip.id = 'hint';
  tip.setAttribute('role', 'tooltip');
  const layered = typeof tip.showPopover === 'function';
  if (layered) tip.popover = 'manual';
  else tip.hidden = true;
  document.body.append(tip);
  let owner: HTMLElement | null = null;
  let timer = 0;

  function hide(): void {
    clearTimeout(timer);
    owner?.removeAttribute('aria-describedby');
    owner = null;
    if (!layered) tip.hidden = true;
    else if (tip.matches(':popover-open')) tip.hidePopover();
  }

  function show(element: HTMLElement): void {
    const text = element.dataset.hint ?? '';
    if (text === '' || !element.isConnected) return;
    tip.textContent = text;
    if (layered) tip.showPopover();
    else tip.hidden = false;
    const place = placeHint(element.getBoundingClientRect(), tip.getBoundingClientRect(), document.documentElement.clientWidth);
    tip.style.top = `${place.top}px`;
    tip.style.left = `${place.left}px`;
    element.setAttribute('aria-describedby', tip.id);
  }

  function hinted(event: Event): HTMLElement | null {
    return event.target instanceof Element ? event.target.closest<HTMLElement>('[data-hint]') : null;
  }

  document.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    const element = hinted(event);
    if (element === owner) return;
    hide();
    if (element === null) return;
    owner = element;
    timer = window.setTimeout(() => show(element), DELAY_MS);
  });
  document.addEventListener('focusin', (event) => {
    const element = hinted(event);
    if (element === null || !element.matches(':focus-visible')) return;
    hide();
    owner = element;
    show(element);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hide();
  });
  addEventListener('scroll', hide, { capture: true, passive: true });
}
