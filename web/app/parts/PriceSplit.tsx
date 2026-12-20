interface PriceSplitProps {
  hiPointeLower: number;
  samePrice: number;
  competitorLower: number;
  competitor: string;
}

export function PriceSplit({ hiPointeLower, samePrice, competitorLower, competitor }: PriceSplitProps) {
  const total = hiPointeLower + samePrice + competitorLower;
  const parts: Array<[string, number, string]> = [
    ['Hi-Pointe lists for less', hiPointeLower, 'is-ours'],
    ['Same list price', samePrice, 'is-same'],
    [`${competitor} lists for less`, competitorLower, 'is-theirs'],
  ];
  return (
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
  );
}
