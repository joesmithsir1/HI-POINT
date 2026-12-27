import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { SessionInfo } from '../../../src/shared/api';
import { aiOn, useAiSettings } from '../ai-store';
import { useTopTitle } from '../bar-store';
import { firstName } from '../greeting';
import { goBack, Link, useTrail } from '../router';
import { scenesOf } from '../scenes';
import { AI_SECTION, MAIN_SECTIONS } from '../sections';
import { withTrail } from '../trail';
import { GrabTool } from './GrabTool';
import { MastheadClock } from './MastheadClock';
import { MenuButton } from './MenuButton';
import { MusicPlayer } from './MusicPlayer';
import { NavIcon } from './NavIcon';
import { PinDialog } from './PinDialog';
import { Relief } from './Relief';
import { Wall } from './Wall';

export type PhoneTab = 'home' | 'hi-pointe' | 'menus' | 'competitors' | 'customers' | 'workspace' | null;

const BAR_SECTIONS = MAIN_SECTIONS.filter((section) => section.id !== 'hi-pointe');

const WORKSPACE_PATH = '/workspace';

function AskAi({ small }: { small?: boolean }) {
  const settings = useAiSettings();
  if (!aiOn(settings)) return null;
  return (
    <Link class="bar-button bar-ai" href={AI_SECTION.path}>
      <NavIcon id={AI_SECTION.id} />
      <span class={small ? 'visually-hidden' : undefined}>Ask AI</span>
    </Link>
  );
}

function HomeBar({ session }: { session: SessionInfo | null }) {
  return (
    <header class="masthead phone-head">
      <Wall />
      <span class="neon" aria-hidden="true">
        <span class="neon-word">HI-POINTE</span>
      </span>
      <div class="phone-head-side">
        <div class="phone-head-buttons">
          <MenuButton class="phone-name phone-menu" label="Menu" />
          <Link class="phone-name" href={withTrail('/', ['settings'])}>
            <NavIcon id="settings" />
            {firstName(session?.displayName ?? '')}
            <span class="visually-hidden">, open settings</span>
          </Link>
        </div>
        <div class="phone-head-buttons">
          <AskAi small />
          <MastheadClock />
        </div>
      </div>
    </header>
  );
}

function TitleBar({ title, back, grabbing, setGrabbing, ai }: { title: string; back: boolean; grabbing: boolean; setGrabbing: (on: boolean) => void; ai: boolean }) {
  return (
    <header class="app-bar">
      {back ? (
        <button class="bar-button bar-back" type="button" aria-label="Back" onClick={goBack}>
          <span class="bar-back-mark" aria-hidden="true" />
        </button>
      ) : (
        <span class="bar-gap" aria-hidden="true" />
      )}
      <p class="app-bar-title">{title}</p>
      {ai && <AskAi small={back} />}
      <button class="bar-button bar-grab" type="button" aria-pressed={grabbing} aria-label="Grab: then tap any row, figure, card or chart to save it" onClick={() => setGrabbing(!grabbing)}>
        <span class="grab-mark" aria-hidden="true" />
      </button>
    </header>
  );
}

interface PhonePageProps {
  tab: PhoneTab;
  title: string;
  root: boolean;
  session?: SessionInfo | null;
  holdsMain?: boolean;
  children: ComponentChildren;
}

export function PhonePage({ tab, title, root, session, holdsMain, children }: PhonePageProps) {
  const [grabbing, setGrabbing] = useState(false);
  const [topScene, footScene] = scenesOf(tab ?? undefined);
  const trail = useTrail();
  const opened = useTopTitle();
  const front = root && trail.length === 0;
  const home = front && tab === 'home' && session !== undefined;
  return (
    <div class="shell phone" data-front={front ? '' : undefined}>
      {!home && <span class="ghost ghost-top" data-scene={topScene} aria-hidden="true" />}
      <a class="skip-link" href="#content">
        Skip to the page content
      </a>
      {home ? <HomeBar session={session} /> : <TitleBar title={opened ?? title} back={!front} grabbing={grabbing} setGrabbing={setGrabbing} ai={title !== AI_SECTION.label} />}
      {holdsMain ? (
        <div class="content phone-content">{children}</div>
      ) : (
        <main class="content phone-content" id="content">
          {children}
        </main>
      )}
      <div class="phone-end" aria-hidden="true">
        <span class="ghost ghost-foot" data-scene={footScene} />
        <Relief name="crest" />
        <div class="tailpiece phone-tail">
          <span class="tailpiece-pair">
            <span class="tailpiece-mark" />
            <span class="tailpiece-hand" />
          </span>
        </div>
      </div>
      <nav class="phone-bar" aria-label="Sections">
        {BAR_SECTIONS.map((section) => (
          <Link key={section.id} class="phone-tab" href={section.path} current={section.id === (tab === 'hi-pointe' ? 'home' : tab)}>
            <NavIcon id={section.id} />
            {section.label}
          </Link>
        ))}
        <Link class="phone-tab" href={WORKSPACE_PATH} current={tab === 'workspace'}>
          <NavIcon id="workspace" />
          Workspace
        </Link>
      </nav>
      {grabbing && <GrabTool on={grabbing} setOn={setGrabbing} />}
      <PinDialog />
      <MusicPlayer />
    </div>
  );
}
