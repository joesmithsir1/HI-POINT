import { MENU_LINK } from '../links';

export function MenuButton({ class: className, label }: { class: string; label: string }) {
  return (
    <a class={className} href={MENU_LINK.href} target="_blank" rel="noopener noreferrer" data-hint="Opens the menu on Hi-Pointe’s own website in a new tab">
      {label}
      <svg class="out-mark" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M4.5 2H2v8h8V7.5M7 2h3v3M10 2 5.5 6.5" />
      </svg>
      <span class="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}
