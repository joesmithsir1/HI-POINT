import { createContext, toChildArray, type ComponentChildren, type VNode } from 'preact';
import { useContext, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useBarTitle } from '../bar-store';
import { withTransition } from '../motion';
import { usePhone } from '../phone';
import { navigate, useTrail } from '../router';
import { withTrail } from '../trail';
import { NavIcon } from './NavIcon';

const Depth = createContext(0);

interface ScreenProps {
  id: string;
  title: string;
  detail?: string;
  figure?: string;
  icon?: string;
  href?: string;
  children: ComponentChildren;
}

export function Screen({ children }: ScreenProps) {
  return <>{children}</>;
}

export function openScreen(trail: string[], depth: number, id: string): void {
  navigate(withTrail(location.pathname, [...trail.slice(0, depth), id]));
}

function hideRepeat(body: HTMLElement, title: string): void {
  const heading = body.querySelector('h2, h3');
  if (heading?.textContent?.trim() === title) heading.setAttribute('data-repeat', '');
}

function Open({ title, depth, children }: { title: string; depth: number; children: ComponentChildren }) {
  const body = useRef<HTMLDivElement>(null);
  useBarTitle(title, depth);
  useLayoutEffect(() => {
    const element = body.current;
    if (element === null) return;
    const watcher = new MutationObserver(() => hideRepeat(element, title));
    hideRepeat(element, title);
    watcher.observe(element, { childList: true, subtree: true });
    return () => watcher.disconnect();
  }, [title]);
  return (
    <Depth.Provider value={depth + 1}>
      <div class="screen" ref={body}>
        {children}
      </div>
    </Depth.Provider>
  );
}

export function WhenClosed({ children }: { children: ComponentChildren }) {
  const phone = usePhone();
  const trail = useTrail();
  const depth = useContext(Depth);
  return phone && trail.length > depth ? null : <>{children}</>;
}

interface ScreensProps {
  look?: 'rows' | 'tiles';
  label?: string;
  menu?: (open: (id: string) => void) => ComponentChildren;
  parts?: boolean;
  part?: string | null;
  onPart?: (id: string) => void;
  children: ComponentChildren;
}

function Parts({ label, screens, part, onPart }: { label: string | undefined; screens: VNode<ScreenProps>[]; part: string | null; onPart: (id: string) => void }) {
  const shown = screens.find((screen) => screen.props.id === part) ?? screens[0];
  if (shown === undefined) return null;
  return (
    <>
      <div class="views parts" role="group" aria-label={label}>
        {screens.map(({ props }) => (
          <button key={props.id} type="button" class="view-link" aria-pressed={props.id === shown.props.id} onClick={() => void withTransition(() => onPart(props.id))}>
            {props.title}
          </button>
        ))}
      </div>
      {shown.props.children}
    </>
  );
}

export function Screens({ look = 'rows', label, menu, parts, part, onPart, children }: ScreensProps) {
  const phone = usePhone();
  const trail = useTrail();
  const depth = useContext(Depth);
  const [picked, setPicked] = useState<string | null>(null);
  if (!phone && parts !== true) return <>{children}</>;
  const screens = toChildArray(children).flatMap((child) => (typeof child === 'object' && child.type === Screen ? [child as unknown as VNode<ScreenProps>] : []));
  if (!phone) return <Parts label={label} screens={screens} part={part === undefined ? picked : part} onPart={onPart ?? setPicked} />;
  const shown = screens.find((screen) => screen.props.id === trail[depth]);
  if (shown !== undefined) {
    return (
      <Open key={shown.props.id} title={shown.props.title} depth={depth}>
        {shown.props.children}
      </Open>
    );
  }
  const open = (id: string): void => openScreen(trail, depth, id);
  if (menu !== undefined) return <>{menu(open)}</>;
  return (
    <ul class={`screen-menu is-${look}`} aria-label={label}>
      {screens.map(({ props }) => (
        <li key={props.id}>
          <button class="screen-link" type="button" onClick={() => (props.href === undefined ? open(props.id) : navigate(props.href))}>
            {props.icon !== undefined && <NavIcon id={props.icon} />}
            <span class="screen-link-title">{props.title}</span>
            {props.detail !== undefined && <span class="screen-link-detail">{props.detail}</span>}
            {props.figure !== undefined && <span class="screen-link-figure">{props.figure}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
