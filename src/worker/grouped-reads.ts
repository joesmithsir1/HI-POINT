interface Waiting {
  statement: D1PreparedStatement;
  settle: (result: D1Result<Record<string, unknown>>) => void;
  fail: (error: unknown) => void;
}

export function groupedReads(db: D1Database): D1Database {
  let waiting: Waiting[] = [];
  const statements = new WeakMap<object, D1PreparedStatement>();

  async function flush(): Promise<void> {
    const group = waiting;
    waiting = [];
    try {
      const results = await db.batch<Record<string, unknown>>(group.map((entry) => entry.statement));
      group.forEach((entry, index) => entry.settle(results[index]!));
    } catch (error) {
      for (const entry of group) entry.fail(error);
    }
  }

  function read(statement: D1PreparedStatement): Promise<D1Result<Record<string, unknown>>> {
    return new Promise((settle, fail) => {
      waiting.push({ statement, settle, fail });
      if (waiting.length === 1) setTimeout(() => void flush(), 0);
    });
  }

  function wrap(statement: D1PreparedStatement): D1PreparedStatement {
    const wrapped = {
      bind: (...values: unknown[]) => wrap(statement.bind(...values)),
      all: () => read(statement),
      first: async (column?: string) => {
        const row = (await read(statement)).results[0] ?? null;
        return row === null || column === undefined ? row : (row[column] ?? null);
      },
    };
    statements.set(wrapped, statement);
    return wrapped as unknown as D1PreparedStatement;
  }

  return {
    prepare: (text: string) => wrap(db.prepare(text)),
    batch: (list: D1PreparedStatement[]) => Promise.all(list.map((entry) => read(statements.get(entry) ?? entry))),
  } as unknown as D1Database;
}
