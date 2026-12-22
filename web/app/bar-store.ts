import { useEffect, useLayoutEffect, useState } from 'preact/hooks';

const titles = new Map<number, string>();
const listeners = new Set<() => void>();

function top(): string | null {
  const depth = Math.max(-1, ...titles.keys());
  return titles.get(depth) ?? null;
}

function tell(): void {
  for (const listener of listeners) listener();
}

export function useBarTitle(title: string | null, depth: number): void {
  useLayoutEffect(() => {
    if (title === null) return;
    titles.set(depth, title);
    tell();
    return () => {
      titles.delete(depth);
      tell();
    };
  }, [title, depth]);
}

export function useTopTitle(): string | null {
  const [title, setTitle] = useState(top);
  useEffect(() => {
    const update = (): void => setTitle(top());
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return title;
}
