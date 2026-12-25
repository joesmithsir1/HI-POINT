import { useEffect, useState } from 'preact/hooks';
import type { StoreSalesMonth } from '../../src/shared/api';
import { api } from './api';
import { positionOf } from './district-gap';

let sales: StoreSalesMonth[] | null = null;
const listeners = new Set<() => void>();

function keep(result: StoreSalesMonth[] | null): void {
  if (!Array.isArray(result)) return;
  sales = result;
  for (const listener of listeners) listener();
}

export function useStoreSales(): StoreSalesMonth[] | null {
  const [value, setValue] = useState(sales);
  useEffect(() => {
    const update = (): void => setValue(sales);
    listeners.add(update);
    void api<StoreSalesMonth[]>('GET', '/api/store-sales').then((result) => keep(result.data));
    return () => {
      listeners.delete(update);
    };
  }, []);
  return value;
}

export const useMonthlySales = (): number => positionOf(useStoreSales() ?? []).yearly / 12;

export async function changeStoreSales(method: 'POST' | 'DELETE', path: string, body?: { month: string; dollars: number }): Promise<boolean> {
  const result = await api<StoreSalesMonth[]>(method, `/api/store-sales${path}`, body);
  if (result.ok) keep(result.data);
  return result.ok;
}
