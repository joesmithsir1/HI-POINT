const SEEN = 'hp-splash';
const HOLD_MS = 4000;
const STILL_MS = 5000;
const LONGEST_MS = 12000;
const LEAVE_MS = 700;

export function startSplash(): void {
  const splash = document.getElementById('splash');
  if (splash === null) return;
  if (document.documentElement.dataset.splash !== 'play') {
    splash.remove();
    return;
  }
  try {
    sessionStorage.setItem(SEEN, '1');
  } catch {}

  let leaving = false;
  const leave = (): void => {
    if (leaving) return;
    leaving = true;
    removeEventListener('keydown', leave);
    splash.classList.add('is-leaving');
    setTimeout(() => {
      splash.remove();
      document.documentElement.removeAttribute('data-splash');
    }, LEAVE_MS);
  };

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setTimeout(leave, STILL_MS);
  } else {
    splash.querySelector('.splash-row:nth-child(8)')?.addEventListener('animationend', () => setTimeout(leave, HOLD_MS), { once: true });
  }
  setTimeout(leave, LONGEST_MS);
  splash.addEventListener('click', leave);
  addEventListener('keydown', leave);
}
