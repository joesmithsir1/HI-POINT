import type { ComponentChildren } from 'preact';

const ICONS: Record<string, ComponentChildren> = {
  home: (
    <>
      <path d="M5 27C7 3 25 3 27 27" />
      <path d="M9 27C10.5 9 21.5 9 23 27" />
      <path d="M2 27h28" />
      <path class="nav-icon-accent" d="M16 16.5l2.6 2.6-2.6 2.6-2.6-2.6z" />
    </>
  ),
  'hi-pointe': (
    <>
      <path d="M6 26l7.4-7.4M18.6 13.4L26 6M26 26l-7.4-7.4M13.4 13.4L6 6" />
      <path d="M26 6l-5.2.9M26 6l-.9 5.2M6 6l5.2.9M6 6l.9 5.2" />
      <path d="M6 26v-4.2M6 26h4.2M26 26v-4.2M26 26h-4.2" />
      <path d="M16 12.3V3M12.8 6.2L16 3l3.2 3.2M12.8 9.7L16 6.5l3.2 3.2" />
      <path class="nav-icon-accent" d="M16 12.4l3.6 3.6-3.6 3.6-3.6-3.6z" />
    </>
  ),
  competitors: (
    <>
      <circle cx="16" cy="16" r="10" stroke-dasharray="1.5 3" />
      <circle cx="16" cy="6" r="2.2" />
      <circle cx="25.5" cy="12.9" r="2.2" />
      <circle cx="21.9" cy="24.1" r="2.2" />
      <circle cx="10.1" cy="24.1" r="2.2" />
      <circle cx="6.5" cy="12.9" r="2.2" />
      <path class="nav-icon-accent" d="M16 12.6l3.4 3.4-3.4 3.4-3.4-3.4z" />
    </>
  ),
  'local-demographics': (
    <>
      <circle cx="16" cy="16" r="12.5" />
      <circle cx="16" cy="16" r="8" />
      <path d="M16 1.5v3M16 27.5v3M1.5 16h3M27.5 16h3" />
      <path d="M16 16l8.8-8.8" />
      <circle class="nav-icon-accent" cx="16" cy="16" r="3.4" />
    </>
  ),
  'missouri-market-data': (
    <>
      <path d="M3 4.6L9.1 4.7 18.7 4.5 19.9 5.6 19.6 7.5 21.4 10.3 22.6 11.2 22.9 12.8 25 13.5 24.8 14.5 24.1 16.4 25.7 17.6 27.3 19.6 27.7 21.8 28.9 22.5 28.4 24.4 27.3 24.9 26.6 27.4 24 27.4 24.9 24.9 7.5 24.9 7.5 12 6.4 11 5.6 8 4.8 7.5z" />
      <path class="nav-icon-accent" d="M10.5 20.5l3.6-3.8 2.9 2.2 4.6-6.4" />
      <path class="nav-icon-accent" d="M18.6 12.3l3-.2.3 3" />
    </>
  ),
  'missouri-regulations': (
    <>
      <path d="M10 3h12l6 6v14l-6 6H10l-6-6V9z" />
      <path class="nav-icon-accent" d="M19.5 10.3c0-1.9-1.6-3-3.5-3-2.1 0-3.5 1.3-3.5 3 0 2.8 7 3.5 7 6.7 0 1.5-1 2.5-2.4 2.9" />
      <path class="nav-icon-accent" d="M12.5 21.7c0 1.9 1.6 3 3.5 3 2.1 0 3.5-1.3 3.5-3 0-2.8-7-3.5-7-6.7 0-1.5 1-2.5 2.4-2.9" />
    </>
  ),
  more: (
    <>
      <path d="M6 13l3 3-3 3-3-3zM26 13l3 3-3 3-3-3z" />
      <path class="nav-icon-accent" d="M16 12.4l3.6 3.6-3.6 3.6-3.6-3.6z" />
    </>
  ),
};

export function NavIcon({ id }: { id: string }) {
  return (
    <svg class="nav-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {ICONS[id]}
    </svg>
  );
}
