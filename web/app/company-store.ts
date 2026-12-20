import { useEffect, useState } from 'preact/hooks';
import type { CompanyChapter, CompanyItemInput } from '../../src/shared/api';
import { api } from './api';

let cached: CompanyChapter[] | null = null;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(chapters: CompanyChapter[] | null): void {
  cached = chapters;
  for (const listener of listeners) listener();
}

async function write(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> {
  const result = await api<CompanyChapter[]>(method, path, body);
  if (!result.ok || result.data === null) return false;
  set(result.data);
  return true;
}

export const saveCompanyItem = (id: number, input: CompanyItemInput): Promise<boolean> => write('PATCH', `/api/company/items/${id}`, input);
export const addCompanyItem = (slug: string, input: CompanyItemInput): Promise<boolean> => write('POST', `/api/company/chapters/${slug}/items`, input);
export const removeCompanyItem = (id: number): Promise<boolean> => write('DELETE', `/api/company/items/${id}`);
export const saveCompanyPoint = (slug: string, point: string): Promise<boolean> => write('PATCH', `/api/company/chapters/${slug}`, { point });

export function useCompany(): CompanyChapter[] | null {
  const [chapters, setChapters] = useState(cached);
  useEffect(() => {
    const update = (): void => setChapters(cached);
    listeners.add(update);
    update();
    if (cached === null) {
      pending ??= api<CompanyChapter[]>('GET', '/api/company').then((result) => {
        pending = null;
        set(result.data);
      });
    }
    return () => {
      listeners.delete(update);
    };
  }, []);
  return chapters;
}
