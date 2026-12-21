import { useEffect, useState } from 'preact/hooks';
import type { Organization, OrganizationInput } from '../../src/shared/api';
import { api } from './api';

let cached: Organization[] | null = null;
let failed = false;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(organizations: Organization[] | null): void {
  if (organizations !== null) cached = organizations;
  failed = organizations === null;
  for (const listener of listeners) listener();
}

async function write(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> {
  const result = await api<Organization[]>(method, path, body);
  if (!result.ok || result.data === null) return false;
  set(result.data);
  return true;
}

export const addOrganization = (input: OrganizationInput): Promise<boolean> => write('POST', '/api/organizations', input);
export const saveOrganization = (id: number, input: OrganizationInput): Promise<boolean> => write('PATCH', `/api/organizations/${id}`, input);
export const removeOrganization = (id: number): Promise<boolean> => write('DELETE', `/api/organizations/${id}`);

export function useOrganizations(): { organizations: Organization[] | null; failed: boolean } {
  const [state, setState] = useState({ organizations: cached, failed });
  useEffect(() => {
    const update = (): void => setState({ organizations: cached, failed });
    listeners.add(update);
    update();
    if (cached === null) {
      pending ??= api<Organization[]>('GET', '/api/organizations').then((result) => {
        pending = null;
        set(result.data);
      });
    }
    return () => {
      listeners.delete(update);
    };
  }, []);
  return state;
}
