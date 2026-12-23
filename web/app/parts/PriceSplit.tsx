import { longDate } from '../dates';
import { priceSplitSvg, splitHeight, SPLIT_WIDE } from '../export/price-split-svg';
import { Exportable } from './Exportable';

const PICTURE_COLORS = ['#0a0a0a', '#9a9a9a', '#a3005a'];

interface PriceSplitProps {
  hiPointeLower: number;
  samePrice: number;
  competitorLower: number;
  competitor: string;
  capturedOn: string;
}

export function PriceSplit({ hiPointeLower, samePrice, competitorLower, competitor, capturedOn }: PriceSplitProps) {
  const total = hiPointeLower + samePrice + competitorLower;
  const parts: Array<[string, number, string]> = [
    ['Hi-Pointe lists for less', hiPointeLower, 'is-ours'],
    ['Same list price', samePrice, 'is-same'],
    [`${competitor} lists for less`, competitorLower, 'is-theirs'],
  ];
  const title = `Hi-Pointe Cannabis and ${competitor}: list prices on identical products`;
  const note = `${total} products both stores carry with the same brand, category, form and weight. Single items, list price against list price; within $1 counts as the same. Edibles at the same THC. Menus as of ${longDate(capturedOn)}.`;
  return (
    <Exportable
      title={title}
      note={note}
      table={false}
      picture={() => ({
        title,
        svg: priceSplitSvg(title, note, parts.map(([label, value], index) => ({ label, value, color: PICTURE_COLORS[index]! }))),
        width: SPLIT_WIDE,
        height: splitHeight(title, note),
      })}
    >
      <div class="price-split">
        <div class="price-split-bar" aria-hidden="true">
          {parts
            .filter(([, value]) => value > 0)
            .map(([label, value, kind]) => (
              <span key={label} class={kind} style={{ flexGrow: value }} />
            ))}
        </div>
        <dl class="price-split-key">
          {parts.map(([label, value, kind]) => (
            <div key={label}>
              <dt>
                <span class={`price-split-swatch ${kind}`} aria-hidden="true" />
                {label}
              </dt>
              <dd>
                {value} of {total}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Exportable>
  );
}
