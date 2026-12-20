import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { SessionInfo, VersionInfo } from '../../src/shared/api';
import { playWelcome } from './music/music-store';
import { Margin } from './parts/Margin';
import { MusicPlayer } from './parts/MusicPlayer';
import { Crossword, type CrosswordName } from './parts/Crossword';
import { PinDialog } from './parts/PinDialog';
import { SidePanel } from './parts/SidePanel';
import { Link } from './router';
import { PHONE_BAR_SECTIONS, SECTIONS, type Section } from './sections';

interface ShellProps {
  current: Section | null;
  session: SessionInfo | null;
  version: VersionInfo | null;
  rail?: ComponentChildren;
  crossword?: CrosswordName;
  children: ComponentChildren;
}

const PANEL_KEY = 'hp-panel';

function storedPanel(): boolean {
  try {
    return localStorage.getItem(PANEL_KEY) === 'open' && matchMedia('(min-width: 1100px)').matches;
  } catch {
    return false;
  }
}

export function Shell({ current, session, version, rail, crossword, children }: ShellProps) {
  const [panelOpen, setPanelOpen] = useState(storedPanel);
  const more = useRef<HTMLDialogElement>(null);
  const tabs = useRef<HTMLElement>(null);

  useEffect(() => {
    tabs.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [current?.id]);

  useEffect(() => {
    if (session?.welcomeDue === true) playWelcome();
  }, [session?.welcomeDue]);

  function setPanel(open: boolean): void {
    setPanelOpen(open);
    try {
      localStorage.setItem(PANEL_KEY, open ? 'open' : 'closed');
    } catch {
      return;
    }
  }

  const inPhoneBar = SECTIONS.slice(0, PHONE_BAR_SECTIONS).some((section) => section.id === current?.id);

  return (
    <div class="shell" data-panel={panelOpen ? 'open' : 'closed'}>
      <a class="skip-link" href="#content">
        Skip to the page content
      </a>
      <header class="masthead">
        {current?.id !== 'home' && (
          <Link class="neon" href="/" aria-label="Hi-Pointe Cannabis, Home">
            <span class="neon-word" aria-hidden="true">
              HI-POINTE
            </span>
          </Link>
        )}
        <div class="masthead-account">
          <p class="signed-in">
            {session !== null && (
              <>
                <span class="signed-in-label">Signed in as </span>
                {session.displayName}
              </>
            )}
          </p>
          <button class="button" type="button" aria-expanded={panelOpen} aria-controls="side-panel" onClick={() => setPanel(!panelOpen)}>
            Settings and reference
          </button>
        </div>
      </header>
      <nav class="tabs" aria-label="Sections" ref={tabs}>
        {SECTIONS.map((section) => (
          <Link key={section.id} class="tab" href={section.path} current={section.id === current?.id}>
            {section.label}
          </Link>
        ))}
      </nav>
      <div class="stage">
        <main class="content" id="content">
          {children}
          {crossword === undefined ? (
            <div class="tailpiece" aria-hidden="true">
              <span class="tailpiece-mark" />
            </div>
          ) : (
            <div class="tailpiece tailpiece-wide">
              <Crossword name={crossword} />
            </div>
          )}
        </main>
        <div class="rail">
          <Margin />
          {rail}
        </div>
      </div>
      <nav class="phone-bar" aria-label="Sections">
        {SECTIONS.slice(0, PHONE_BAR_SECTIONS).map((section) => (
          <Link key={section.id} class="phone-tab" href={section.path} current={section.id === current?.id}>
            {section.label}
          </Link>
        ))}
        <button class={`phone-tab${current !== null && !inPhoneBar ? ' is-current' : ''}`} type="button" onClick={() => more.current?.showModal()}>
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
                  {section.label}
                </Link>
              </li>
            ))}
          </ul>
          <div class="sheet-actions">
            <button class="button" type="button" onClick={() => more.current?.close()}>
              Close
            </button>
          </div>
        </div>
      </dialog>
      <SidePanel open={panelOpen} onClose={() => setPanel(false)} session={session} version={version} />
      <PinDialog />
      <MusicPlayer />
    </div>
  );
}
