import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { withTransition } from './motion';
import { isPhone } from './phone';
import { parentPath, phonePath, trailOf } from './trail';
import { MAIN_WINDOW } from './window-names';

const CHANGE = 'hp-navigate';

interface Entry {
  step: number;
  y: number;
}

function entry(): Entry {
  const state = history.state as Partial<Entry> | null;
  return { step: state?.step ?? 0, y: state?.y ?? 0 };
}

function moving(way: 'forward' | 'back', update: () => void): void {
  document.documentElement.dataset.move = way;
  void withTransition(update).then(() => document.documentElement.removeAttribute('data-move'));
}

export function navigate(to: string): void {
  const path = isPhone() ? phonePath(to) : to;
  if (isPhone()) (document.activeElement as HTMLElement | null)?.blur();
  moving('forward', () => {
    if (path !== location.pathname + location.search + location.hash) {
      const from = entry();
      history.replaceState({ ...from, y: scrollY }, '');
      history.pushState({ step: from.step + 1, y: 0 }, '', path);
    }
    dispatchEvent(new Event(CHANGE));
    scrollTo(0, 0);
  });
}

export function goBack(): void {
  if (entry().step > 0) return history.back();
  moving('back', () => {
    history.replaceState({ step: 0, y: 0 }, '', parentPath(location.pathname, trailOf(location.search)));
    dispatchEvent(new Event(CHANGE));
    scrollTo(0, 0);
  });
}

export function startRouter(): void {
  const manual = (): void => {
    history.scrollRestoration = isPhone() ? 'manual' : 'auto';
  };
  manual();
  const wanted = location.pathname + location.hash;
  if (isPhone() && location.hash !== '' && phonePath(wanted) !== wanted) history.replaceState(history.state, '', phonePath(wanted));
  addEventListener('resize', manual);
  addEventListener('popstate', (event) => {
    const { y } = entry();
    const update = (): void => {
      dispatchEvent(new Event(CHANGE));
      if (isPhone()) requestAnimationFrame(() => scrollTo(0, y));
    };
    if (!isPhone() || event.hasUAVisualTransition) return update();
    moving('back', update);
  });
  addEventListener('click', (event) => {
    if (!isPhone() || event.defaultPrevented || !(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>(`a[target="${MAIN_WINDOW}"]`);
    if (link === null || link.origin !== location.origin) return;
    event.preventDefault();
    navigate(link.pathname + link.search + link.hash);
  });
}

function useAddress<T extends string>(read: () => T): T {
  const [value, setValue] = useState(read);
  useEffect(() => {
    const update = (): void => setValue(read());
    update();
    addEventListener('hashchange', update);
    addEventListener(CHANGE, update);
    return () => {
      removeEventListener('hashchange', update);
      removeEventListener(CHANGE, update);
    };
  }, []);
  return value;
}

export function usePath(): string {
  return useAddress(() => location.pathname);
}

export function useHash(): string {
  return useAddress(() => location.hash);
}

export function useTrail(): string[] {
  return trailOf(useAddress(() => location.search));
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
