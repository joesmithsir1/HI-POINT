import logo from '../../shared/hi-pointe-logo.webp';
import type { SessionInfo, VersionInfo } from '../../../src/shared/api';
import { CopyNotices } from '../parts/CopyNotices';
import { HomeLinks } from '../parts/HomeLinks';
import { useAhead } from '../parts/InStLouis';
import { NavIcon } from '../parts/NavIcon';
import { News, useNews } from '../parts/News';
import { Screen, Screens } from '../parts/Screens';
import { SettingsBody } from '../parts/SidePanel';
import { shortDate } from '../house-promotions';
import { Link } from '../router';
import { REFERENCE_SECTIONS } from '../sections';
import { withTrail } from '../trail';
import { openWorkspaceWindow } from '../workspace-window';

const CROSSWORD = withTrail('/hi-pointe', ['crossword']);

function Front({ today, open, onLogo }: { today: string; open: (id: string) => void; onLogo: () => void }) {
  const { games, events } = useAhead(today);
  const { report } = useNews();
  const next = [...games, ...events].sort((a, b) => a.onDate.localeCompare(b.onDate))[0];
  const story = report?.missouri[0] ?? report?.national[0];
  return (
    <div class="front">
      <CopyNotices onOpen={openWorkspaceWindow} />
      <div class="front-crest">
        <span class="arrows-mark" aria-hidden="true" />
        <div onClick={onLogo}>
          <img src={logo} alt="Hi-Pointe Cannabis" width="960" height="484" draggable={false} />
        </div>
        <span class="arrows-mark" aria-hidden="true" />
      </div>
      <p class="front-creed">Independent, St. Louis made</p>
      <section class="front-today" aria-label="Today">
        <Link class="today-tile is-line" href="/hi-pointe">
          <span class="today-tile-title">
            <NavIcon id="hi-pointe" />
            Hi-Pointe
          </span>
          <span class="today-tile-detail">The company, brands and deals</span>
        </Link>
        <Link class="today-tile" href="/st-louis-events">
          <span class="today-tile-title">
            <NavIcon id="st-louis-events" />
            In St. Louis
          </span>
          <span class="today-tile-detail">{next === undefined ? 'Events and home games' : `${shortDate(next.onDate)}: ${next.title}`}</span>
        </Link>
        <button class="today-tile" type="button" onClick={() => open('news')}>
          <span class="today-tile-title">
            <NavIcon id="reference" />
            Industry news
          </span>
          <span class="today-tile-detail">{story?.title ?? ''}</span>
        </button>
      </section>
      <nav class="front-reference" aria-label="Reference">
        {REFERENCE_SECTIONS.filter((section) => section.id !== 'st-louis-events').map((section) => (
          <Link key={section.id} class="front-app" href={section.path}>
            <NavIcon id={section.id} />
            <span>{section.tile ?? section.label}</span>
          </Link>
        ))}
        <Link class="front-app" href={CROSSWORD}>
          <NavIcon id="crossword" />
          <span>Crossword</span>
        </Link>
        <button class="front-app" type="button" onClick={() => open('links')}>
          <NavIcon id="links" />
          <span>Links</span>
        </button>
      </nav>
    </div>
  );
}

export function PhoneHome({ today, session, version, onLogo }: { today: string; session: SessionInfo | null; version: VersionInfo | null; onLogo: () => void }) {
  return (
    <div class="page home">
      <h1 class="visually-hidden">Home</h1>
      <Screens menu={(open) => <Front today={today} open={open} onLogo={onLogo} />}>
        <Screen id="news" title="Industry news">
          <News />
        </Screen>
        <Screen id="links" title="Links">
          <HomeLinks />
        </Screen>
        <Screen id="settings" title="Settings">
          <section class="plate settings-plate">
            <SettingsBody session={session} version={version} />
          </section>
        </Screen>
      </Screens>
    </div>
  );
}
