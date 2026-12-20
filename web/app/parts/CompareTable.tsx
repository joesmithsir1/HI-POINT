export function CompareTable({ competitor, rows }: { competitor: string; rows: Array<[string, string, string]> }) {
  return (
    <table class="compare-table">
      <thead>
        <tr>
          <th scope="col">Measure</th>
          <th scope="col">Hi-Pointe Cannabis</th>
          <th scope="col">{competitor}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, ours, theirs]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{ours}</td>
            <td>{theirs}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
