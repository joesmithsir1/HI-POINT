export const QUERIES_PER_REQUEST = 50;

export interface CountedDatabase {
  db: D1Database;
  queries: () => number;
}

export function countQueries(source: D1Database): CountedDatabase {
  let queries = 0;
  const originals = new WeakMap<D1PreparedStatement, D1PreparedStatement>();

  function wrap(statement: D1PreparedStatement): D1PreparedStatement {
    const wrapped = new Proxy(statement, {
      get(target, name) {
        if (name === 'bind') return (...values: unknown[]) => wrap(target.bind(...values));
        const value = Reflect.get(target, name) as unknown;
        if (typeof value !== 'function') return value;
        return (...values: unknown[]) => {
          queries += 1;
          return (value as (...given: unknown[]) => unknown).apply(target, values);
        };
      },
    });
    originals.set(wrapped, statement);
    return wrapped;
  }

  const db = new Proxy(source, {
    get(target, name) {
      if (name === 'prepare') return (text: string) => wrap(target.prepare(text));
      if (name === 'batch') {
        return (statements: D1PreparedStatement[]) => {
          queries += 1;
          return target.batch(statements.map((statement) => originals.get(statement) ?? statement));
        };
      }
      const value = Reflect.get(target, name) as unknown;
      return typeof value === 'function' ? (value as (...given: unknown[]) => unknown).bind(target) : value;
    },
  });
  return { db, queries: () => queries };
}
