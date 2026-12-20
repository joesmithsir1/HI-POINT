import { LINK_GROUPS } from '../links';

export function HomeLinks() {
  return (
    <section class="plate home-links rail-late" aria-labelledby="links-title">
      <h2 id="links-title">Links</h2>
      {LINK_GROUPS.map((group) => (
        <div class="link-group" key={group.title}>
          <h3>{group.title}</h3>
          <ul>
            {group.links.map((link) => (
              <li key={link.href}>
                <a class="out-link" href={link.href} target="_blank" rel="noopener noreferrer">
                  {link.label}
                  <span class="visually-hidden"> (opens in a new tab)</span>
                  <span class="out-mark" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
