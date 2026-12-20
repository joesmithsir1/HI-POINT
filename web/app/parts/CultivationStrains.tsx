import { useEffect, useState } from 'preact/hooks';
import { useCultivationStrains } from '../competitors-store';
import { longDate } from '../dates';
import { money } from '../format';
import { strainGrid } from '../export/rows';
import { Crossword } from './Crossword';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

const WIDE = '(min-width: 1100px)';

function thc(low: number | null, high: number | null): string {
  if (low === null || high === null) return 'THC not stated';
  return low === high ? `${low}% THC` : `${low}% to ${high}% THC`;
}

export function CultivationStrains() {
  const result = useCultivationStrains();
  const [open, setOpen] = useState(() => matchMedia(WIDE).matches);

  useEffect(() => {
    const query = matchMedia(WIDE);
    const update = (): void => setOpen(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  if (result === null || result.strains.length === 0) return null;
  const brand = result.brands.join(' and ');

  return (
    <aside class="plate strain-panel" aria-labelledby="strain-panel-title">
      <span class="strain-panel-ghost" aria-hidden="true" />
      <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>
          <span class="strain-panel-title" id="strain-panel-title">
            Cultivation strains
          </span>
          <span class="strain-panel-count">{result.strains.length}</span>
        </summary>
        <p class="strain-panel-basis">
          {brand} flower on the Hi-Pointe menu{result.capturedOn === null ? '' : `, ${longDate(result.capturedOn)}`}. Open a strain for its lines, THC and 3.5 g list price before tax.
        </p>
        <Exportable
          title={`${brand} strains on the Hi-Pointe menu${result.capturedOn === null ? '' : `, ${longDate(result.capturedOn)}`}`}
          note="One row for each line of each strain. THC and 3.5 g list price before tax are as listed on the menu."
          rows={async () => strainGrid(result.strains)}
        >
          <ul class="strain-list">
            {result.strains.map((strain) => (
              <li key={strain.name}>
                <details class="strain-row">
                  <summary>
                    <span class="strain-name">{strain.name}</span>
                    <span class="strain-type">{strain.strainType}</span>
                  </summary>
                  <ul class="strain-lines">
                    {strain.lines.map((line) => (
                      <li key={line.line}>
                        <span class="strain-line">{line.line}</span>
                        <span>
                          {thc(line.thcLow, line.thcHigh)}
                          {line.eighthListPrice === null ? '' : `, 3.5 g at ${money(line.eighthListPrice)}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </Exportable>
        <div class="strain-panel-foot">
          <PinButton
            item={{
              itemKey: 'cultivation-strains',
              title: `${brand} strains on the Hi-Pointe menu`,
              detail: result.strains.map((strain) => strain.name).join(', ').slice(0, 1000),
              path: '/hi-pointe',
            }}
          />
        </div>
        <div class="strain-panel-art">
          <Crossword name="show-me" />
        </div>
      </details>
    </aside>
  );
}
