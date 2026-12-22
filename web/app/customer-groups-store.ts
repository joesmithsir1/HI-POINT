import { useEffect, useState } from 'preact/hooks';
import type { CustomerGroups } from '../../src/shared/api';
import { api } from './api';

let cached: CustomerGroups | null = null;
let pending: Promise<CustomerGroups | null> | null = null;

export function useCustomerGroups(): { groups: CustomerGroups | null; failed: boolean } {
  const [groups, setGroups] = useState(cached);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (cached !== null) return;
    pending ??= api<CustomerGroups>('GET', '/api/customer-groups').then((result) => {
      cached = result.ok ? result.data : null;
      pending = null;
      return cached;
    });
    void pending.then((result) => (result === null ? setFailed(true) : setGroups(result)));
  }, []);
  return { groups, failed };
}
