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
  menus: (
    <>
      <path d="M6 3.500h20v25H6z" />
      <path d="M10.500 9.500h5M10.500 15.500h5M10.500 21.500h5" />
      <path d="M19 9.500h2.500M19 15.500h2.500" />
      <path class="nav-icon-accent" d="M20.300 19.300l2.300 2.300-2.300 2.300-2.300-2.300z" />
    </>
  ),
  crossword: (
    <>
      <path d="M4 12h24v8H4zM12 4h8v24h-8M12 12v8M20 12v8" />
      <path class="nav-icon-accent" d="M16 13.600l2.400 2.400-2.400 2.400-2.400-2.400z" />
    </>
  ),
  customers: (
    <>
      <circle cx="16" cy="9.500" r="4.500" />
      <path d="M6.500 28v-3.500c0-4.300 4-7 9.500-7s9.500 2.700 9.500 7V28" />
      <path class="nav-icon-accent" d="M16 20.800l2.400 2.400-2.400 2.400-2.400-2.400z" />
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
  'best-targets': (
    <>
      <circle cx="16" cy="16" r="12.500" />
      <circle cx="16" cy="16" r="7" />
      <circle class="nav-icon-accent" cx="16" cy="16" r="2.500" />
    </>
  ),
  map: (
    <>
      <path d="M3 8l8-3.500 10 3.500 8-3.500v19.500l-8 3.500-10-3.500-8 3.500z" />
      <path d="M11 4.500v19.500M21 8v19.500" />
      <path class="nav-icon-accent" d="M16 9.500l3 3-3 5.500-3-5.500z" />
    </>
  ),
  'customer-groups': (
    <>
      <circle cx="10" cy="10.5" r="4" />
      <circle cx="22" cy="10.5" r="4" />
      <path d="M3 26.5v-3.2c0-3.6 3.1-6 7-6 1.6 0 3 .4 4.2 1.100M29 26.500v-3.200c0-3.6-3.1-6-7-6-1.6 0-3 .4-4.2 1.1" />
      <circle class="nav-icon-accent" cx="16" cy="18.5" r="3" />
      <path class="nav-icon-accent" d="M10.5 28.500v-1.400c0-2.6 2.4-4.2 5.5-4.200s5.5 1.6 5.5 4.200v1.4" />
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
  workspace: (
    <>
      <path d="M4 5h10v9H4zM18 5h10v5H18zM18 14h10v13H18zM4 18h10v9H4z" />
      <path class="nav-icon-accent" d="M9 20.6l1.9 1.9L9 24.4l-1.9-1.9z" />
      <path class="nav-icon-accent" d="M21 18.5h4M21 22h4" />
    </>
  ),
  'ai-chat': (
    <>
      <path d="M4 6h24v15H15l-6 6v-6H4z" />
      <path d="M9 11.5h9M9 15.5h6" />
      <path class="nav-icon-accent" d="M22.5 10.5l2.5 2.5-2.5 2.5-2.5-2.5z" />
    </>
  ),
  settings: (
    <>
      <path d="M4 9h13M23 9h5M4 16h5M15 16h13M4 23h11M21 23h7" />
      <path class="nav-icon-accent" d="M20 6l3 3-3 3-3-3zM12 13l3 3-3 3-3-3zM18 20l3 3-3 3-3-3z" />
    </>
  ),
  'st-louis-events': (
    <>
      <path d="M5 7h22v20H5zM5 12h22M10 4v5M22 4v5" />
      <path class="nav-icon-accent" d="M16 15.2l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z" />
    </>
  ),
  'st-louis-cannabis-companies': (
    <>
      <path d="M3 27h26M6 27V13l6-4v18M12 27V6l8 4v17M20 27V15l6 2v10" />
      <path class="nav-icon-accent" d="M15 14h2M15 18h2M15 22h2" />
    </>
  ),
  organizations: (
    <>
      <circle cx="9" cy="10" r="3.2" />
      <circle cx="23" cy="10" r="3.2" />
      <path d="M3 25c0-4.4 2.7-7 6-7 1.6 0 3 .6 4.1 1.7M29 25c0-4.4-2.7-7-6-7-1.6 0-3 .6-4.1 1.7" />
      <path class="nav-icon-accent" d="M16 17.5l3.7 3.7-3.7 3.7-3.7-3.7z" />
    </>
  ),
  'government-offices': (
    <>
      <path d="M3 27h26M5 23h22M16 4l12 7H4zM8 11v12M13 11v12M19 11v12M24 11v12" />
      <path class="nav-icon-accent" d="M16 6.6l1.6 1.6-1.6 1.6-1.6-1.6z" />
    </>
  ),
  links: (
    <>
      <path d="M13.5 18.5l5-5M12 13l-4.6 4.6a5 5 0 007 7L19 20M20 19l4.6-4.6a5 5 0 00-7-7L13 12" />
      <path class="nav-icon-accent" d="M25.5 23.5l2.2 2.2-2.2 2.2-2.2-2.2z" />
    </>
  ),
  reference: (
    <>
      <path d="M5 6h9c1.2 0 2 .8 2 2v18c0-1.2-.8-2-2-2H5zM27 6h-9c-1.2 0-2 .8-2 2v18c0-1.2.8-2 2-2h9z" />
      <path class="nav-icon-accent" d="M8.5 11h4M8.5 15h4M19.5 11h4M19.5 15h4" />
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
