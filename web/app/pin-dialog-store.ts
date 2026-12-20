import { useEffect, useState } from 'preact/hooks';

let openItemKey: string | null = null;
const listeners = new Set<() => void>();

export function showPinDialog(itemKey: string | null): void {
  openItemKey = itemKey;
  for (const listener of listeners) listener();
}

export function usePinDialogItem(): string | null {
  const [current, setCurrent] = useState(openItemKey);
  useEffect(() => {
    const update = (): void => setCurrent(openItemKey);
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, []);
  return current;
}
