import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { withTransition } from './motion';

const CHANGE = 'hp-navigate';

export function navigate(path: string): void {
  void withTransition(() => {
    if (path !== location.pathname + location.hash) history.pushState(null, '', path);
    dispatchEvent(new Event(CHANGE));
    scrollTo(0, 0);
  });
}

export function usePath(): string {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = (): void => setPath(location.pathname);
    addEventListener('popstate', update);
    addEventListener(CHANGE, update);
    return () => {
      removeEventListener('popstate', update);
      removeEventListener(CHANGE, update);
    };
  }, []);
  return path;
}

export function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = (): void => setHash(location.hash);
    addEventListener('popstate', update);
    addEventListener('hashchange', update);
    addEventListener(CHANGE, update);
    return () => {
      removeEventListener('popstate', update);
      removeEventListener('hashchange', update);
      removeEventListener(CHANGE, update);
    };
  }, []);
  return hash;
}

interface LinkProps {
  href: string;
  class?: string;
  current?: boolean;
  label?: string;
  hint?: string;
  onNavigate?: () => void;
  children: ComponentChildren;
}

export function Link({ href, class: className, current, label, hint, onNavigate, children }: LinkProps) {
  function follow(event: MouseEvent): void {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(href);
    onNavigate?.();
  }
  return (
    <a href={href} class={className} aria-current={current ? 'page' : undefined} aria-label={label} title={label} data-hint={hint} onClick={follow}>
      {children}
    </a>
  );
}
