import type { Market } from '../../../src/shared/api';
import { useMenuFit } from '../competitors-store';
import { dollars } from '../customer-groups';
import { marketAnswer } from '../market/answer';
import { verdicts } from '../menu-fit';
import { Link } from '../router';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

const signed = (change: number): string => `${change > 0 ? '+' : ''}${Math.round(change * 100)}%`;
const millions = (value: number): string => `$${value.toFixed(1)} million`;

export function MarketGrowth({ market, path }: { market: Market; path: string }) {
  const fit = useMenuFit();
  const answer = marketAnswer(market, fit === null ? [] : verdicts(fit));
  if (answer === null) return null;
  const most = Math.max(...answer.growth.map((row) => Math.abs(row.change)));
  return (
    <div class="growth">
      <header class="section-plate-head">
        <h2>{answer.text}</h2>
        <PinButton item={{ itemKey: `market:growth:${answer.toYear}`, title: answer.text, detail: answer.growth.map((row) => `${row.category} ${signed(row.change)}`).join(', '), path }} />
      </header>
      <Exportable title={`${answer.district} dispensary sales by category, ${answer.fromYear} to ${answer.toYear}`}>
        <table class="growth-rows">
          <thead>
            <tr>
              <th scope="col">
                {answer.district}, {answer.fromYear} to {answer.toYear}
              </th>
              <th scope="col">Change in sales</th>
              <th scope="col">For Hi-Pointe’s menu</th>
            </tr>
          </thead>
          <tbody>
            {answer.growth.map((row) => (
              <tr key={row.category} class={row.change < 0 ? 'is-down' : undefined}>
                <th scope="row">{row.category}</th>
                <td>
                  <span class="growth-bar" aria-hidden="true">
                    <span style={{ width: `${(Math.abs(row.change) / most) * 100}%` }} />
                  </span>
                  <strong>{signed(row.change)}</strong>
                  <span class="growth-sales">
                    {millions(row.from)} to {millions(row.to)}
                    {answer.dispensaries > 0 && `. ${dollars((row.to * 1_000_000) / answer.dispensaries / 12)} a month for the average dispensary`}
                  </span>
                </td>
                <td>{row.word === '' ? '' : <Link href="/menus">{row.word}</Link>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Exportable>
    </div>
  );
}
