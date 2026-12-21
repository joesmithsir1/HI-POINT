import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { SessionInfo, VersionInfo } from '../../src/shared/api';
import { playWelcome } from './music/music-store';
import { Margin } from './parts/Margin';
import { MusicPlayer } from './parts/MusicPlayer';
import { NavIcon } from './parts/NavIcon';
import { PinDialog } from './parts/PinDialog';
import { Relief } from './parts/Relief';
import { MastheadClock } from './parts/MastheadClock';
import { SidePanel, type PanelView } from './parts/SidePanel';
import { Wall } from './parts/Wall';
import { Link } from './router';
import { PHONE_BAR_SECTIONS, SECTIONS, type Section } from './sections';

interface ShellProps {
  current: Section | null;
  session: SessionInfo | null;
  version: VersionInfo | null;
  rail?: ComponentChildren;
  banner?: ComponentChildren;
  children: ComponentChildren;
}

const PANEL_KEY = 'hp-panel';
const NAV_KEY = 'hp-nav';

const PANEL_BUTTONS: Array<[PanelView, string, string]> = [
  ['settings', 'Settings', 'Appearance, your account and your password'],
  ['reference', 'Reference', 'St. Louis events, St. Louis cannabis companies, and business and community organizations'],
];

function storedPanel(): PanelView | null {
  try {
    const stored = localStorage.getItem(PANEL_KEY);
    if (!matchMedia('(min-width: 1100px)').matches) return null;
    return stored === 'reference' ? 'reference' : stored === 'settings' || stored === 'open' ? 'settings' : null;
  } catch {
    return null;
  }
}

function storedNarrow(): boolean {
  try {
    return localStorage.getItem(NAV_KEY) === 'narrow';
  } catch {
    return false;
  }
}

export function Shell({ current, session, version, rail, banner, children }: ShellProps) {
  const [panel, setPanelView] = useState(storedPanel);
  const [narrow, setNarrowNav] = useState(storedNarrow);
  const more = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (session?.welcomeDue === true) playWelcome();
  }, [session?.welcomeDue]);

  function setNarrow(next: boolean): void {
    setNarrowNav(next);
    try {
      localStorage.setItem(NAV_KEY, next ? 'narrow' : 'wide');
    } catch {
      return;
    }
  }

  function setPanel(view: PanelView | null): void {
    setPanelView(view);
    try {
      localStorage.setItem(PANEL_KEY, view ?? 'closed');
    } catch {
      return;
    }
  }

  const inPhoneBar = SECTIONS.slice(0, PHONE_BAR_SECTIONS).some((section) => section.id === current?.id);

  const heartFirst = current?.id === 'home' || current?.id === 'competitors';

  return (
    <div class="shell" data-panel={panel === null ? 'closed' : 'open'} data-nav={narrow ? 'narrow' : 'wide'}>
      <a class="skip-link" href="#content">
        Skip to the page content
      </a>
      <header class="masthead">
        <Wall />
        <Link class="neon" href="/" aria-label="Hi-Pointe Cannabis, Home">
          <span class="neon-word" aria-hidden="true">
            HI-POINTE
          </span>
        </Link>
        <MastheadClock />
        <div class="masthead-account">
          {session !== null && (
            <p class="name-frame">
              <span class="visually-hidden">Signed in as </span>
              <span class="name-frame-art" aria-hidden="true" />
              <span class="name-frame-name">{session.displayName}</span>
            </p>
          )}
          <div class="masthead-buttons">
            {PANEL_BUTTONS.map(([view, label, hint]) => (
              <button key={view} class="button" type="button" data-hint={hint} aria-expanded={panel === view} aria-controls="side-panel" onClick={() => setPanel(panel === view ? null : view)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>
      <div class="frame">
        <nav class="tabs" aria-label="Sections">
          <Wall />
          <div class="tab-list">
            <button
              class="tabs-fold"
              type="button"
              aria-expanded={!narrow}
              aria-label={narrow ? 'Show the tab names' : 'Hide the tab names'}
              data-hint={narrow ? 'Widens this panel to show the tab names' : 'Shrinks this panel to icons only'}
              onClick={() => setNarrow(!narrow)}
            >
              <span class="tabs-fold-mark" aria-hidden="true" />
            </button>
            {SECTIONS.map((section) => (
              <Link key={section.id} class="tab" href={section.path} current={section.id === current?.id} hint={narrow ? section.label : undefined}>
                <NavIcon id={section.id} />
                <span class="tab-label">{section.label}</span>
              </Link>
            ))}
          </div>
        </nav>
        <div class="stage">
          {banner !== undefined && <header class="stage-banner">{banner}</header>}
          <main class="content" id="content">
            {children}
          </main>
          <div class="rail">
            {heartFirst && <Relief name="heart" />}
            <Margin />
            {!heartFirst && <Relief name="heart" />}
            {rail}
          </div>
          <div class="stage-foot">
            <Relief name="crest" />
            <div class="tailpiece" aria-hidden="true">
              <span class="tailpiece-pair">
                <span class="tailpiece-mark" />
                <span class="tailpiece-hand" />
              </span>
            </div>
          </div>
        </div>
      </div>
      <nav class="phone-bar" aria-label="Sections">
        {SECTIONS.slice(0, PHONE_BAR_SECTIONS).map((section) => (
          <Link key={section.id} class="phone-tab" href={section.path} current={section.id === current?.id}>
            <NavIcon id={section.id} />
            {section.label}
          </Link>
        ))}
        <button class={`phone-tab${current !== null && !inPhoneBar ? ' is-current' : ''}`} type="button" onClick={() => more.current?.showModal()}>
          <NavIcon id="more" />
          More
        </button>
      </nav>
      <dialog class="sheet more-sheet" ref={more} aria-labelledby="more-title">
        <div class="sheet-body">
          <h2 id="more-title">Sections</h2>
          <ul class="more-list">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <Link class="more-link" href={section.path} current={section.id === current?.id} onNavigate={() => more.current?.close()}>
                  <NavIcon id={section.id} />
                  {section.label}
                </Link>
              </li>
            ))}
          </ul>
          <div class="sheet-actions">
            <button data-hint="Closes this list" class="button" type="button" onClick={() => more.current?.close()}>
              Close
            </button>
          </div>
        </div>
      </dialog>
      <SidePanel view={panel} onClose={() => setPanel(null)} session={session} version={version} />
      <PinDialog />
      <MusicPlayer />
    </div>
  );
}
