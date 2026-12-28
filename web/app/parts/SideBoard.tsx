import { useState } from 'preact/hooks';
import type { MenuFit } from '../../../src/shared/api';
import { count } from '../format';
import type { FitCategory } from '../menu-fit';
import { nonBreaking, priceRange, sideBySide, sideGroups, standingOf, type SideGroup, type SideRow } from '../what-sells';

const TITLES: Record<FitCategory, string> = {
  Flower: 'Flower prices, by form and weight',
  Vape: 'Vape prices, by type, extract and size',
  'Pre-Rolls': 'Pre-roll prices, by type, weight and pack',
  Concentrates: 'Concentrate prices, by type and size',
  Edibles: 'Edible prices, by type and THC in the package',
};

const ALSO: Record<string, string> = {
  'Small buds': 'Popcorn, smalls, budlets, baby buds, mixed buds',
  'Ground / shake': 'Shake, trim, grind, ready-to-roll',
};

const KEY = [
  ['lower', 'Starts lower than nearby'],
  ['higher', 'Starts higher'],
  ['same', 'Same, or only at Hi-Pointe'],
  ['none', 'Hi-Pointe has none'],
] as const;

const SHOWN = 6;

function summary(group: SideGroup): string {
  const here = group.rows.filter((row) => row.own !== null).length;
  if (here === 0) return 'Hi-Pointe has none';
  const lower = group.rows.filter((row) => standingOf(row) === 'lower').length;
  return `Starts lower on ${count(lower)} of ${count(here)}`;
}

function Bar({ who, low, high, most, tone }: { who: string; low: number; high: number; most: number; tone: string }) {
  return (
    <span class="price-line">
      <span class="price-who">{who}</span>
      <span class="price-track" aria-hidden="true">
        <span class={`is-${tone}`} style={{ left: `${(low / most) * 100}%`, width: `${((high - low) / most) * 100}%` }} />
      </span>
      <b>{priceRange(low, high)}</b>
    </span>
  );
}

function PriceRow({ row }: { row: SideRow }) {
  const nearHigh = Math.max(...row.near.map((each) => each.highest), 0);
  const most = Math.max(row.own?.highest ?? 0, nearHigh);
  return (
    <li>
      <span class="price-size">
        {nonBreaking(row.size)}
        {row.detail !== '' && <small>{row.detail}</small>}
      </span>
      <span class="price-lines">
        {row.own === null ? (
          <span class="price-line is-empty">
            <span class="price-who">Hi-Pointe</span>
            None
          </span>
        ) : (
          <Bar who="Hi-Pointe" low={row.own.lowest} high={row.own.highest} most={most} tone={standingOf(row)} />
        )}
        {row.near.length === 0 ? (
          <span class="price-line is-empty">
            <span class="price-who">Nearby</span>
            None
          </span>
        ) : (
          <Bar who="Nearby" low={row.lowest} high={nearHigh} most={most} tone="near" />
        )}
      </span>
    </li>
  );
}

function Group({ group, open, choose, id }: { group: SideGroup; open: boolean; choose: () => void; id: string }) {
  const [all, setAll] = useState(false);
  const most = [...group.rows].sort((a, b) => b.products - a.products).slice(0, SHOWN);
  const rows = all ? group.rows : group.rows.filter((row) => most.includes(row));
  return (
    <li class={open ? 'is-open' : undefined}>
      <button type="button" class="price-group" aria-expanded={open} aria-controls={id} data-hint={open ? 'Closes these prices' : 'Shows the price of each size'} onClick={choose}>
        <span class="price-type">
          {group.type}
          {ALSO[group.type] !== undefined && <small>{ALSO[group.type]}</small>}
        </span>
        <span class="price-squares" aria-hidden="true">
          {group.rows.map((row) => (
            <span key={`${row.detail}${row.size}`} class={`is-${standingOf(row)}`} />
          ))}
        </span>
        <span class="price-standing">{summary(group)}</span>
        <span class="fit-mark" aria-hidden="true" />
      </button>
      {open && (
        <div id={id}>
          <ul class="price-rows">
            {rows.map((row) => (
              <PriceRow key={`${row.detail}${row.size}`} row={row} />
            ))}
          </ul>
          {group.rows.length > SHOWN && (
            <button class="button button-small" type="button" data-hint={all ? 'Shows only the sizes with the most products' : 'Shows every size'} aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : `Show all ${count(group.rows.length)}`}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export function SideBoard({ fit, category }: { fit: MenuFit; category: FitCategory }) {
  const [open, setOpen] = useState('');
  const groups = sideGroups(sideBySide(fit, category));
  if (groups.length === 0) return null;
  const shown = new Set(groups.flatMap((group) => group.rows.map(standingOf)));
  return (
    <div class="price-board">
      <h3>{TITLES[category]}</h3>
      <ul class="price-key">
        {KEY.filter(([tone]) => shown.has(tone)).map(([tone, label]) => (
          <li key={tone}>
            <span class={`is-${tone}`} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
      <ul class="price-groups">
        {groups.map((group, index) => (
          <Group key={group.type} group={group} id={`price-${category.toLowerCase()}-${index}`} open={open === group.type} choose={() => setOpen(open === group.type ? '' : group.type)} />
        ))}
      </ul>
      <p class="fit-note">One square is one size.{category === 'Flower' && ' Hi-Pointe’s whole flower is after its bulk discounts.'} Prices before tax.</p>
    </div>
  );
}
