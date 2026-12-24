import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { SessionInfo, VersionInfo } from '../../src/shared/api';
import { aiOn, useAiSettings } from './ai-store';
import { playWelcome } from './music/music-store';
import { MusicPlayer } from './parts/MusicPlayer';
import { NavIcon } from './parts/NavIcon';
import { GrabTool } from './parts/GrabTool';
import { PhonePage, type PhoneTab } from './parts/PhonePage';
import { PinDialog } from './parts/PinDialog';
import { Relief } from './parts/Relief';
import { MastheadClock } from './parts/MastheadClock';
import { SidePanel } from './parts/SidePanel';
import { Wall } from './parts/Wall';
import { usePhone } from './phone';
import { Link } from './router';
import { AI_SECTION, MAIN_SECTIONS, MARKET_GROUP, REFERENCE_GROUPS, sectionTitle, type Section } from './sections';
import { openWorkspaceWindow } from './workspace-window';

interface ShellProps {
  current: Section | null;
  view?: string;
  session: SessionInfo | null;
  version: VersionInfo | null;
  rail?: ComponentChildren;
  banner?: ComponentChildren;
  children: ComponentChildren;
}

const PANEL_KEY = 'hp-panel';
const NAV_KEY = 'hp-nav';

const REFERENCE_KEY = 'hp-reference';

function storedPanel(): boolean {
  try {
    const stored = localStorage.getItem(PANEL_KEY);
    return matchMedia('(min-width: 1100px)').matches && (stored === 'settings' || stored === 'open');
  } catch {
    return false;
  }
}

function storedFolded(): boolean {
  try {
    return localStorage.getItem(REFERENCE_KEY) === 'narrow';
  } catch {
    return false;
  }
}

function storedNarrow(): boolean {
  try {
    return localStorage.getItem(NAV_KEY) === 'narrow';
  } catch {
    return false;
  }
}

export function Shell({ current, view, session, version, rail, banner, children }: ShellProps) {
  const [panel, setPanelOpen] = useState(storedPanel);
  const [narrow, setNarrowNav] = useState(storedNarrow);
  const [folded, setFoldedReference] = useState(storedFolded);
  const [grabbing, setGrabbing] = useState(false);
  const phone = usePhone();
  const ai = aiOn(useAiSettings());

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

  function setFolded(next: boolean): void {
    setFoldedReference(next);
    try {
      localStorage.setItem(REFERENCE_KEY, next ? 'narrow' : 'wide');
    } catch {
      return;
    }
  }

  function setPanel(open: boolean): void {
    setPanelOpen(open);
    try {
      localStorage.setItem(PANEL_KEY, open ? 'settings' : 'closed');
    } catch {
      return;
    }
  }

  if (phone) {
    const main = MAIN_SECTIONS.some((section) => section.id === current?.id);
    return (
      <PhonePage tab={main ? (current!.id as PhoneTab) : 'home'} title={current === null ? 'Page not found' : (view ?? sectionTitle(current))} root={main && location.pathname === current!.path} session={session}>
        {children}
      </PhonePage>
    );
  }

  return (
    <div class="shell" data-panel={panel ? 'open' : 'closed'}>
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
          {ai && (
            <Link class="button masthead-ai" href={AI_SECTION.path} current={current?.id === AI_SECTION.id} hint="Opens your AI chats. Turn AI mode off in Settings and this button goes away">
              <NavIcon id={AI_SECTION.id} />
              Ask AI
            </Link>
          )}
          {session !== null && (
            <p class="name-frame">
              <span class="visually-hidden">Signed in as </span>
              <span class="name-frame-art" aria-hidden="true" />
              <span class="name-frame-name">{session.displayName}</span>
            </p>
          )}
        </div>
      </header>
      <div class="frame">
        <nav class="tabs" aria-label="Sections" data-fold={narrow ? 'narrow' : 'wide'}>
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
            {MAIN_SECTIONS.map((section) => (
              <Link key={section.id} class="tab" href={section.path} current={section.id === current?.id} hint={narrow ? section.label : undefined}>
                <NavIcon id={section.id} />
                <span class="tab-label">{section.label}</span>
              </Link>
            ))}
            <button class="tab" type="button" data-hint="Opens your workspace in its own window" onClick={() => openWorkspaceWindow()}>
              <NavIcon id="workspace" />
              <span class="tab-label">Workspace</span>
            </button>
            <div class="market-group" role="group" aria-label={MARKET_GROUP.title}>
              <p class="reference-group-title">{MARKET_GROUP.title}</p>
              {MARKET_GROUP.sections.map((section) => (
                <Link key={section.id} class="tab" href={section.path} current={section.id === current?.id} hint={narrow ? section.label : undefined}>
                  <NavIcon id={section.id} />
                  <span class="tab-label">{section.label}</span>
                </Link>
              ))}
            </div>
            <button class="tab tab-grab" type="button" aria-pressed={grabbing} data-hint="Turns on grabbing: then click anything on the page to save its words or a picture of it to your workspace" onClick={() => setGrabbing(!grabbing)}>
              <span class="grab-mark" aria-hidden="true" />
              <span class="tab-label">Grab</span>
            </button>
            <button class="tab tab-settings" type="button" data-hint="Appearance, AI mode, your account and your password" aria-expanded={panel} aria-controls="side-panel" onClick={() => setPanel(!panel)}>
              <NavIcon id="settings" />
              <span class="tab-label">Settings</span>
            </button>
          </div>
        </nav>
        <div class={`stage${rail === undefined ? ' is-wide' : ''}`}>
          {banner !== undefined && <header class="stage-banner">{banner}</header>}
          <main class="content" id="content">
            {children}
          </main>
          {rail !== undefined && (
            <div class="rail">
              {banner === undefined && <Relief name="heart" />}
              {rail}
            </div>
          )}
          {rail === undefined && (
            <div class="stage-heart">
              <Relief name="heart" />
            </div>
          )}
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
        <nav class="tabs reference" aria-label="Reference" data-fold={folded ? 'narrow' : 'wide'}>
          <div class="tab-list">
            <button
              class="tabs-fold"
              type="button"
              aria-expanded={!folded}
              aria-label={folded ? 'Show the reference names' : 'Hide the reference names'}
              data-hint={folded ? 'Widens this panel to show the names' : 'Shrinks this panel to icons only'}
              onClick={() => setFolded(!folded)}
            >
              <span class="tabs-fold-mark" aria-hidden="true" />
            </button>
            {REFERENCE_GROUPS.map((group) => (
              <div class="reference-group" key={group.title} role="group" aria-label={group.title}>
                <p class="reference-group-title">{group.title}</p>
                {group.sections.map((section) => (
                  <Link key={section.id} class="tab" href={section.path} current={section.id === current?.id} hint={folded ? section.label : undefined}>
                    <NavIcon id={section.id} />
                    <span class="tab-label">{section.label}</span>
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </nav>
      </div>
      <SidePanel open={panel} onClose={() => setPanel(false)} session={session} version={version} />
      <GrabTool on={grabbing} setOn={setGrabbing} />
      <PinDialog />
      <MusicPlayer />
    </div>
  );
}
