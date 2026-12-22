import { useEffect, useState } from 'preact/hooks';
import type { Contact, ContactInput } from '../../src/shared/api';
import { api } from './api';

let cached: Contact[] | null = null;
let failed = false;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(contacts: Contact[] | null): void {
  if (contacts !== null) cached = contacts;
  failed = contacts === null;
  for (const listener of listeners) listener();
}

async function write(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> {
  const result = await api<Contact[]>(method, path, body);
  if (!result.ok || result.data === null) return false;
  set(result.data);
  return true;
}

export const addContact = (input: ContactInput): Promise<boolean> => write('POST', '/api/contacts', input);
export const saveContact = (id: number, input: Partial<ContactInput>): Promise<boolean> => write('PATCH', `/api/contacts/${id}`, input);
export const removeContact = (id: number): Promise<boolean> => write('DELETE', `/api/contacts/${id}`);
export const linkIdea = (id: number, ideaId: number): Promise<boolean> => write('POST', `/api/contacts/${id}/ideas`, { ideaId });
export const unlinkIdea = (id: number, ideaId: number): Promise<boolean> => write('DELETE', `/api/contacts/${id}/ideas/${ideaId}`);

export async function reloadContacts(): Promise<void> {
  const result = await api<Contact[]>('GET', '/api/contacts');
  if (result.data !== null) set(result.data);
}

export async function sendContact(id: number, accountId: number): Promise<string | null> {
  const result = await api<{ to: string }>('POST', `/api/contacts/${id}/send`, { accountId });
  return result.ok && result.data !== null ? `${result.data.to} received a copy.` : null;
}

export function useContacts(): { contacts: Contact[] | null; failed: boolean } {
  const [state, setState] = useState({ contacts: cached, failed });
  useEffect(() => {
    const update = (): void => setState({ contacts: cached, failed });
    listeners.add(update);
    update();
    if (cached === null) {
      pending ??= api<Contact[]>('GET', '/api/contacts').then((result) => {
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
