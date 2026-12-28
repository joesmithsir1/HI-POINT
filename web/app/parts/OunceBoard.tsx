import type { MenuFit } from '../../../src/shared/api';
import { count } from '../format';
import { OUNCE_BANDS, ounceOff, storeOunces } from '../ounces';
import { storeNameParts } from '../sections';
import { money } from '../target-moves';

export function OunceBoard({ fit }: { fit: MenuFit }) {
  const rows = storeOunces(fit);
  const most = Math.max(...rows.map((row) => row.all), 1);
  return (
    <div class="ounce-board">
      <h3>Every ounce of whole flower, by price</h3>
      <ul class="ounce-key">
        {OUNCE_BANDS.map((band) => (
          <li key={band.id}>
            <span class={`ounce-band is-${band.id}`} aria-hidden="true" />
            {band.label}
          </li>
        ))}
      </ul>
      <ul class="ounce-rows">
        {rows.map((row) => {
          const { name, place } = storeNameParts(row.store.name);
          return (
            <li key={row.store.id} class={row.store.isHiPointe ? 'is-home' : undefined}>
              <span class="ounce-store">
                {row.store.isHiPointe ? 'Hi-Pointe' : name}
                {!row.store.isHiPointe && <small>{place}</small>}
              </span>
              <span class="ounce-track">
                {OUNCE_BANDS.map(
                  (band, index) =>
                    row.bands[index]! > 0 && (
                      <span key={band.id} class={`ounce-band is-${band.id}`} style={{ width: `${(row.bands[index]! / most) * 100}%` }} title={`${band.label}: ${count(row.bands[index]!)}`}>
                        {count(row.bands[index]!)}
                        <span class="visually-hidden"> at {band.label}</span>
                      </span>
                    ),
                )}
              </span>
              <span class="ounce-range">
                {money(row.lowest)} to {money(row.highest)}
              </span>
            </li>
          );
        })}
      </ul>
      <p class="basis">Hi-Pointe’s prices are after its {Math.round(ounceOff(fit) * 100)}% off. The rest are menu prices. All before tax.</p>
    </div>
  );
}
