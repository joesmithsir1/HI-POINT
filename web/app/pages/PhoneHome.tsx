import logo from '../../shared/hi-pointe-logo.webp';
import type { SessionInfo, VersionInfo } from '../../../src/shared/api';
import { CopyNotices } from '../parts/CopyNotices';
import { Greeting } from '../parts/Greeting';
import { useAhead } from '../parts/InStLouis';
import { NavIcon } from '../parts/NavIcon';
import { News, useNews } from '../parts/News';
import { Screen, Screens } from '../parts/Screens';
import { SettingsBody } from '../parts/SidePanel';
import { TodaysPromotions } from '../parts/TodaysPromotions';
import { dayName } from '../greeting';
import { Link } from '../router';
import { HOME_SCENE } from '../scenes';
import { REFERENCE_SECTIONS } from '../sections';
import { withTrail } from '../trail';
import { openWorkspaceWindow } from '../workspace-window';

const CROSSWORD = withTrail('/hi-pointe', ['crossword']);

function Front({ now, today, name, open, onLogo }: { now: number; today: string; name: string; open: (id: string) => void; onLogo: () => void }) {
  const next = useAhead(today)[0];
  const { report } = useNews();
  const story = report?.missouri[0] ?? report?.national[0];
  return (
    <div class="front">
      <CopyNotices onOpen={openWorkspaceWindow} />
      <section class="front-head" aria-label="Hi-Pointe Cannabis">
        <span class="ghost letterhead-ghost" data-scene={HOME_SCENE} aria-hidden="true" />
        <span class="arrows-mark" aria-hidden="true" />
        <img src={logo} alt="Hi-Pointe Cannabis" width="960" height="484" draggable={false} onClick={onLogo} />
        <span class="arrows-mark" aria-hidden="true" />
        <Greeting now={now} name={name} />
      </section>
      <section class="front-today" aria-label="Today">
        <Link class="today-tile" href="/hi-pointe">
          <span class="today-tile-title">
            <NavIcon id="hi-pointe" />
            Hi-Pointe
          </span>
          <span class="today-tile-detail">The company, brands and deals</span>
        </Link>
        <button class="today-tile" type="button" onClick={() => open('promotions')}>
          <span class="today-tile-title">
            <NavIcon id="menus" />
            Promotions
          </span>
          <span class="today-tile-detail">Today, at every store</span>
        </button>
        <Link class="today-tile" href="/st-louis-events">
          <span class="today-tile-title">
            <NavIcon id="st-louis-events" />
            In St. Louis
          </span>
          <span class="today-tile-detail">{next === undefined ? 'Events and home games' : `${dayName(next.onDate, today)}: ${next.title}`}</span>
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
      </nav>
    </div>
  );
}

export function PhoneHome({ now, today, session, version, onLogo }: { now: number; today: string; session: SessionInfo | null; version: VersionInfo | null; onLogo: () => void }) {
  return (
    <div class="page home">
      <h1 class="visually-hidden">Home</h1>
      <Screens menu={(open) => <Front now={now} today={today} name={session?.displayName ?? ''} open={open} onLogo={onLogo} />}>
        <Screen id="promotions" title="Today’s promotions">
          <TodaysPromotions />
        </Screen>
        <Screen id="news" title="Industry news">
          <News />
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
