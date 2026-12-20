import type { ComponentChildren } from 'preact';
import { PinButton } from './PinButton';

interface SectionPlateProps {
  title: string;
  path: string;
  children?: ComponentChildren;
}

export function SectionPlate({ title, path, children }: SectionPlateProps) {
  return (
    <section class="plate section-plate">
      <header class="section-plate-head">
        <h2>{title}</h2>
        <PinButton item={{ itemKey: `section:${path}:${title}`, title, detail: '', path }} />
      </header>
      {children ?? <p class="empty">No data has been loaded for this section yet.</p>}
    </section>
  );
}
