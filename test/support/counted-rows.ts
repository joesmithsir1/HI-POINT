export interface CountedRows {
  db: D1Database;
  read: number;
  written: number;
  statements: string[];
  startAgain: () => void;
}

export function countRows(source: D1Database): CountedRows {
  const originals = new WeakMap<object, { statement: D1PreparedStatement; sql: string }>();
  const note = (sql: string, result: D1Result): void => {
    counted.read += result.meta.rows_read ?? 0;
    counted.written += result.meta.rows_written ?? 0;
    counted.statements.push(sql);
  };
  const wrap = (statement: D1PreparedStatement, sql: string): D1PreparedStatement => {
    const all = async (): Promise<D1Result<Record<string, unknown>>> => {
      const result = await statement.all<Record<string, unknown>>();
      note(sql, result);
      return result;
    };
    const wrapped = {
      bind: (...values: unknown[]) => wrap(statement.bind(...values), sql),
      all,
      run: all,
      first: async (column?: string) => {
        const row = (await all()).results[0] ?? null;
        return row === null || column === undefined ? row : (row[column] ?? null);
      },
    } as unknown as D1PreparedStatement;
    originals.set(wrapped, { statement, sql });
    return wrapped;
  };
  const counted: CountedRows = {
    db: {
      prepare: (sql: string) => wrap(source.prepare(sql), sql),
      batch: async (list: D1PreparedStatement[]) => {
        const entries = list.map((entry) => originals.get(entry)!);
        const results = await source.batch(entries.map((entry) => entry.statement));
        results.forEach((result, index) => note(entries[index]!.sql, result));
        return results;
      },
    } as unknown as D1Database,
    read: 0,
    written: 0,
    statements: [],
    startAgain: () => {
      counted.read = 0;
      counted.written = 0;
      counted.statements = [];
    },
  };
  return counted;
}
