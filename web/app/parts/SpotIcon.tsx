import type { JSX } from 'preact';
import type { SpotKind } from '../../../src/shared/api';

const ICONS: Record<SpotKind, JSX.Element> = {
  who: (
    <>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3 19c.8-3.2 3-5 6-5s5.2 1.8 6 5" />
      <path d="M15 5.8a3 3 0 0 1 0 5.4M17 14.5c2.2.6 3.5 2.2 4 4.5" />
    </>
  ),
  where: (
    <>
      <path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  do: (
    <>
      <path d="M13 3L5 14h6l-1 7 9-12h-6z" />
    </>
  ),
  promotion: (
    <>
      <path d="M3 12l9-9h8v8l-9 9z" />
      <circle cx="16" cy="8" r="1.5" />
    </>
  ),
  hear: (
    <>
      <path d="M4 10v4h3l9 5V5l-9 5z" />
      <path d="M19 9.5c1 1.5 1 3.5 0 5" />
    </>
  ),
  cost: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M14.8 9.2c-.6-1-1.6-1.4-2.8-1.4-1.6 0-2.7.8-2.7 2 0 2.8 5.6 1.5 5.6 4.3 0 1.3-1.2 2.1-2.9 2.1-1.4 0-2.5-.6-3-1.7M12 6v12" />
    </>
  ),
  other: (
    <>
      <path d="M12 3.5l2.5 5.6 6 .7-4.5 4.1 1.2 6-5.2-3-5.2 3 1.2-6L3.5 9.8l6-.7z" />
    </>
  ),
};

export function SpotIcon({ kind }: { kind: SpotKind }) {
  return (
    <svg class="spot-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
      {ICONS[kind]}
    </svg>
  );
}
