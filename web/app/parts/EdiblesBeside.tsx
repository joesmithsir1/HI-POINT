import { useEdibleValue } from '../competitors-store';
import { longDate } from '../dates';
import { besideAt, describedAt, standingAt, type EdibleBasis } from '../edible-value';
import { count, money } from '../format';
import { Exportable } from './Exportable';

const STANDING = { lower: 'Hi-Pointe is lower', same: 'Same price', higher: 'Competitor is lower' };

export function EdiblesBeside({ competitor, basis, basisLabel, capturedOn }: { competitor: string; basis: EdibleBasis; basisLabel: string; capturedOn: string }) {
  const value = useEdibleValue();
  if (value === null) return <p class="empty">Loading the edibles.</p>;
  const rows = besideAt(value.prices, competitor, basis);
  const leftOut = value.leftOut.filter((row) => row.store === competitor || row.store === 'Hi-Pointe Cannabis').length;
  if (rows.length === 0) return <p class="empty">The two stores have no edible package with the same amount of THC.</p>;
  return (
    <>
      <Exportable
        title={`Edibles with the same THC at Hi-Pointe Cannabis and ${competitor}, ${basisLabel.toLowerCase()}, menus as of ${longDate(capturedOn)}`}
        note="The lowest list price each store has at each amount of THC, any brand, whatever the number of pieces. Prices within $1 count as the same."
      >
        <table class="data-table edible-table">
          <thead>
            <tr>
              <th scope="col">THC in the package</th>
              <th scope="col">Lowest at Hi-Pointe, {basisLabel.toLowerCase()}</th>
              <th scope="col">
                Lowest at {competitor}, {basisLabel.toLowerCase()}
              </th>
              <th scope="col">Standing</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.thcMg}>
                <th scope="row">{row.thcMg.toLocaleString('en-US')} mg</th>
                <td data-label="Lowest at Hi-Pointe">
                  <span>
                    {money(row.hiPointe.paid)}
                    <span class="edible-where">{describedAt(row.hiPointe)}</span>
                  </span>
                </td>
                <td data-label={`Lowest at ${competitor}`}>
                  <span>
                    {money(row.competitor.paid)}
                    <span class="edible-where">{describedAt(row.competitor)}</span>
                  </span>
                </td>
                <td data-label="Standing" data-key="">
                  <span class={`edible-standing${standingAt(row) === 'same' ? '' : ` is-${standingAt(row)}`}`}>{STANDING[standingAt(row)]}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Exportable>
      {leftOut > 0 && (
        <p class="basis">
          {count(leftOut)} {leftOut === 1 ? 'edible is' : 'edibles are'} left out because the THC on the menu is not stated or does not agree with the product’s name or price.
        </p>
      )}
    </>
  );
}
