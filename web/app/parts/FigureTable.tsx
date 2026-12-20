import type { Figures } from '../market/figures';

export function FigureTable({ figures, wide = false }: { figures: Figures; wide?: boolean }) {
  return (
    <table class={`data-table figure-table${wide ? ' figure-table-wide' : ''}`}>
      <thead>
        <tr>
          {figures.headers.map((header) => (
            <th key={header} scope="col">
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {figures.rows.map((row) => (
          <tr key={row[0]}>
            <th scope="row">{row[0]}</th>
            {row.slice(1).map((cell, index) => (
              <td key={figures.headers[index + 1]} data-label={figures.headers[index + 1]}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
