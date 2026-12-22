import { isPhone } from './phone';

const CONTROLS = 'a, button, input, select, textarea, label, summary, [contenteditable]';
const FOLDED = '.phone .data-table tbody tr, .phone .basis, .phone .company-fact, .phone .timeline-event';

export function startTaps(): void {
  document.addEventListener('click', (event) => {
    if (!isPhone() || !(event.target instanceof Element) || event.target.closest(CONTROLS) !== null) return;
    event.target.closest(FOLDED)?.toggleAttribute('data-open');
  });
}
