import { useEffect, useState } from 'preact/hooks';
import { RULE_PARTS, type Regulations, type RuleText } from '../../src/shared/api';
import { api } from './api';

let regulations: Regulations | null = null;
const listeners = new Set<() => void>();

function keep(next: Regulations): void {
  regulations = next;
  for (const listener of listeners) listener();
}

async function load(): Promise<void> {
  const result = await api<Regulations>('GET', '/api/regulations');
  if (result.ok && result.data !== null) keep(result.data);
}

export function useRegulations(): Regulations | null {
  const [value, setValue] = useState(regulations);
  useEffect(() => {
    const update = (): void => setValue(regulations);
    listeners.add(update);
    void load();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return value;
}

export async function markRegulationDone(id: number, done: boolean): Promise<boolean> {
  const result = await api<Regulations>('PATCH', `/api/regulations/rows/${id}`, { done });
  if (!result.ok || result.data === null) return false;
  keep(result.data);
  return true;
}

export async function fileRegulationRow(id: number, factors: string[]): Promise<boolean> {
  const result = await api<Regulations>('PATCH', `/api/regulations/rows/${id}`, { factors });
  if (!result.ok || result.data === null) return false;
  keep(result.data);
  return true;
}

let ruleText: RuleText | null = null;
let ruleTextPending: Promise<void> | null = null;
const ruleTextListeners = new Set<() => void>();
let focus: number | string | null = null;

export function useRuleText(wanted: boolean): RuleText | null {
  const [value, setValue] = useState(ruleText);
  useEffect(() => {
    if (!wanted) return;
    const update = (): void => setValue(ruleText);
    ruleTextListeners.add(update);
    if (ruleText === null) {
      ruleTextPending ??= Promise.all(RULE_PARTS.map((_, index) => api<RuleText>('GET', `/api/regulations/rules/${index + 1}`))).then((parts) => {
        ruleTextPending = null;
        if (parts.some((part) => !part.ok || part.data === null)) return;
        ruleText = { rules: parts.flatMap((part) => part.data!.rules) };
        for (const listener of ruleTextListeners) listener();
      });
    } else {
      update();
    }
    return () => {
      ruleTextListeners.delete(update);
    };
  }, [wanted]);
  return value;
}

export function focusRuleBlock(id: number | string | null): void {
  focus = id;
}

export function takeRuleBlockFocus(): number | string | null {
  const id = focus;
  focus = null;
  return id;
}
