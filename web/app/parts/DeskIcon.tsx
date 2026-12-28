import type { JSX } from 'preact';

export type DeskTool = 'first' | 'ai' | 'search' | 'pins' | 'ideas' | 'contacts' | 'promotions' | 'scenarios' | 'panels' | 'space' | 'mine' | 'plans' | 'projects' | 'lists' | 'todos' | 'calendar' | 'journal' | 'alerts' | 'send';

const ICONS: Record<DeskTool, JSX.Element> = {
  first: (
    <>
      <path d="M6 21V4" />
      <path d="M6 5h12l-3 4 3 4H6" />
    </>
  ),
  ai: (
    <>
      <path d="M4 5h16v11h-8l-5 4v-4H4z" />
      <path d="M12 7.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5.5 5.5" />
    </>
  ),
  pins: (
    <>
      <path d="M9 3h6l-1 6 3 3H7l3-3z" />
      <path d="M12 12v9" />
    </>
  ),
  ideas: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="1" />
      <path d="M3 10h18M8 6V4M16 6V4M7 14h6" />
    </>
  ),
  space: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2 2M16.7 16.7l2 2M18.7 5.3l-2 2M7.3 16.7l-2 2" />
    </>
  ),
  mine: (
    <>
      <path d="M4 20V9l8-5 8 5v11z" />
      <path d="M9.5 20v-6h5v6" />
    </>
  ),
  contacts: (
    <>
      <circle cx="12" cy="9" r="3.5" />
      <path d="M5 20c1.2-3.6 3.8-5.5 7-5.5s5.8 1.9 7 5.5" />
    </>
  ),
  promotions: (
    <>
      <path d="M3 12l9-9h8v8l-9 9z" />
      <circle cx="16" cy="8" r="1.5" />
    </>
  ),
  scenarios: (
    <>
      <path d="M5 4h10l4 4v12H5z" />
      <path d="M15 4v4h4M8 12h8M8 16h5" />
    </>
  ),
  panels: (
    <>
      <rect x="3" y="3" width="8" height="8" />
      <rect x="13" y="3" width="8" height="5" />
      <rect x="13" y="10" width="8" height="11" />
      <rect x="3" y="13" width="8" height="8" />
    </>
  ),
  projects: (
    <>
      <path d="M3 7h7l2 2h9v11H3z" />
      <path d="M3 7V5h6l2 2" />
    </>
  ),
  plans: (
    <>
      <path d="M3 20h5v-5h5v-5h5V5h3" />
      <path d="M16 3h5v5" />
    </>
  ),
  lists: (
    <>
      <path d="M9 6h12M9 12h12M9 18h12" />
      <path d="M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17" />
    </>
  ),
  todos: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="1" />
      <path d="M8 12l3 3 5-6" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="1" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  journal: (
    <>
      <path d="M6 3h12v18H6z" />
      <path d="M9 3v18M12 8h4M12 12h4" />
    </>
  ),
  alerts: (
    <>
      <path d="M6 17V11a6 6 0 0112 0v6l2 2H4z" />
      <path d="M10 21h4" />
    </>
  ),
  send: (
    <>
      <path d="M3 11l18-8-8 18-2-8z" />
      <path d="M11 13l10-10" />
    </>
  ),
};

export function DeskIcon({ tool }: { tool: DeskTool }) {
  return (
    <svg class="desk-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {ICONS[tool]}
    </svg>
  );
}
