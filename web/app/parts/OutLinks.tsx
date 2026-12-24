import type { OutLink } from '../links';

export function OutLinks({ links }: { links: OutLink[] }) {
  return (
    <p class="out-links">
      {links.map((link) => (
        <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer">
          {link.label}
          <span class="visually-hidden"> (opens in a new tab)</span>
        </a>
      ))}
    </p>
  );
}
