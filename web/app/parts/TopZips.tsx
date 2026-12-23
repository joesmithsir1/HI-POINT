import type { ZipArea } from '../../../src/shared/api';
import { TOP_LABEL_TALL, TOP_LABEL_WIDE, type Box } from '../demographics/label-spots';

export interface TopZip {
  zip: ZipArea;
  count: string;
}

export const topClass = (rank: number): string => (rank < 0 ? '' : ` is-top top-${rank + 1}`);

export function TopZipOutlines({ top, pathOf, chosen }: { top: TopZip[]; pathOf: (zip: string) => string; chosen?: string }) {
  return (
    <g class="top-zip-outlines">
      {[...top].reverse().map(({ zip }) => (
        <path key={zip.zip} class={zip.zip === chosen ? 'is-chosen' : ''} d={pathOf(zip.zip)} />
      ))}
    </g>
  );
}

export function TopZipLabels({ top, spots }: { top: TopZip[]; spots: Box[] }) {
  return (
    <g class="top-zip-labels">
      {top.map(({ zip, count }, index) => (
        <g key={zip.zip} transform={`translate(${spots[index]!.at[0].toFixed(1)} ${spots[index]!.at[1].toFixed(1)})`}>
          <g class="top-zip-label">
            <rect x={-TOP_LABEL_WIDE / 2} y={-TOP_LABEL_TALL / 2} width={TOP_LABEL_WIDE} height={TOP_LABEL_TALL} rx="2" />
            <text class="top-zip-name" y="-7" text-anchor="middle" dominant-baseline="central">
              {`${index + 1}. ${zip.zip}`}
            </text>
            <text class="top-zip-count" y="9" text-anchor="middle" dominant-baseline="central">
              {count}
            </text>
          </g>
        </g>
      ))}
    </g>
  );
}

export function TopZipList({ top, words, chosen, onChoose }: { top: TopZip[]; words: string; chosen: string; onChoose: (zip: string) => void }) {
  return (
    <div class="top-zips">
      <h3>The {top.length} zip codes with the most</h3>
      <p class="basis">Highlighted on the map, with the estimated number of {words}.</p>
      <ol>
        {top.map(({ zip, count }, index) => (
          <li key={zip.zip}>
            <button type="button" class="top-zip" aria-pressed={zip.zip === chosen} onClick={() => onChoose(zip.zip)}>
              <span class={`top-zip-rank top-${index + 1}`}>{index + 1}</span>
              <span class="top-zip-code">{zip.zip}</span>
              <span class="top-zip-number">{count}</span>
              <span class="top-zip-miles">{zip.milesFromHiPointe === 0 ? 'The store is here' : `${zip.milesFromHiPointe} miles`}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
