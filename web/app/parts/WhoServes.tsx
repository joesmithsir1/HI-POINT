import { useState } from 'preact/hooks';
import type { MenuFit, MenuFitStore } from '../../../src/shared/api';
import { homeOf, needOf, needRows, needsAnswer, needText, rivalsOf, storesText, type NeedRow, type Standing } from '../menu-fit';
import { storeNameParts, storeViews, viewPath } from '../sections';
import { Link } from '../router';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

const BAND: Record<Standing, string> = { lead: 'Hi-Pointe leads', behind: 'A competitor leads', open: 'No store leads' };

function does(row: NeedRow, fit: MenuFit): string {
  if (row.standing === 'lead') return 'Put it first on the menu and in every ad.';
  if (row.standing === 'open') return `${row.behind} The first store to do it well has it alone.`;
  const names = rivalsOf(fit).map((store) => store.name);
  return `${storesText(row.leaders.map((store) => store.name), names).replace(/^./, (letter) => letter.toUpperCase())} ${row.leaders.length === 1 ? 'has' : 'have'} the most. ${row.behind}`;
}

export function WhoServes({ fit, path }: { fit: MenuFit; path: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const home = homeOf(fit);
  const rows = needRows(fit);
  if (home === undefined || rows.length === 0) return <p class="empty">This shows after the first menus are read.</p>;
  const numbered = storeViews(fit.stores);
  const shown: MenuFitStore[] = [home, ...rivalsOf(fit)];
  const numberOf = (store: MenuFitStore): number => numbered.findIndex((view) => view.label === store.name) + 1;
  return (
    <section class="plate needs-plate">
      <header class="section-plate-head">
        <h2>{needsAnswer(rows)}</h2>
        <PinButton item={{ itemKey: 'who-serves', title: 'Who serves what consumers want', detail: needsAnswer(rows), path }} />
      </header>
      <Exportable title="Who serves what consumers want: Hi-Pointe Cannabis and the nearby stores">
        <table class="needs">
          <thead>
            <tr>
              <th scope="col">What consumers want</th>
              {shown.map((store) => (
                <th key={store.id} scope="col" class={store.isHiPointe ? 'is-home' : undefined}>
                  {store.isHiPointe ? (
                    <span class="needs-store">Hi-Pointe</span>
                  ) : (
                    <Link class="needs-store" href={viewPath(numbered[numberOf(store) - 1]!)}>
                      <span class="needs-number" aria-hidden="true">
                        {numberOf(store)}
                      </span>
                      <span class="needs-label">
                        {storeNameParts(store.name).name}
                        <span class="visually-hidden"> {storeNameParts(store.name).place}</span>
                      </span>
                    </Link>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          {(['lead', 'behind', 'open'] as const).map((standing) => {
            const mine = rows.filter((row) => row.standing === standing);
            return mine.length === 0 ? null : (
              <tbody key={standing} class={`is-${standing}`}>
                <tr class="needs-band">
                  <th scope="rowgroup" colSpan={shown.length + 1}>
                    {BAND[standing]}
                  </th>
                </tr>
                {mine.flatMap((row) => [
                  <tr key={row.id} class={open === row.id ? 'is-open' : undefined}>
                    <th scope="row">
                      <button type="button" class="needs-name" aria-expanded={open === row.id} onClick={() => setOpen(open === row.id ? null : row.id)}>
                        {row.name}
                      </button>
                    </th>
                    {shown.map((store) => {
                      const value = needOf(store, row.id);
                      const leads = row.standing !== 'open' && row.leaders.includes(store);
                      return (
                        <td key={store.id} class={`${store.isHiPointe ? 'is-home' : ''}${leads ? ' is-most' : ''}`}>
                          <span class="needs-dot" aria-hidden="true" style={{ '--size': String(value === 0 ? 0 : Math.max(0.24, Math.sqrt(value / row.most))) }} />
                          <span class={store.isHiPointe || leads || row.standing === 'open' || open === row.id ? 'needs-value' : 'needs-value visually-hidden'}>{row.id === 'late' ? (value === 0 ? 'No' : `${Math.round(value)} hr`) : needText(row.id, value)}</span>
                        </td>
                      );
                    })}
                  </tr>,
                  open === row.id && (
                    <tr key={`${row.id}-open`} class="needs-open">
                      <td colSpan={shown.length + 1}>
                        <p>{row.who}</p>
                        <p>{does(row, fit)}</p>
                      </td>
                    </tr>
                  ),
                ])}
              </tbody>
            );
          })}
        </table>
      </Exportable>
    </section>
  );
}
