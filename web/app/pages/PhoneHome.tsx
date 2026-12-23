import type { ComponentChildren } from 'preact';
import logo from '../../shared/hi-pointe-logo.webp';
import type { SessionInfo, VersionInfo } from '../../../src/shared/api';
import { awayText, stageLabel, upcomingAlerts } from '../alerts';
import { weekdayName } from '../dates';
import { leaders } from '../deals';
import { useMenuChanges } from '../competitors-store';
import { useDeals } from '../deals-store';
import { count } from '../format';
import { Alerts } from '../parts/Alerts';
import { Calendar } from '../parts/Calendar';
import { CopyNotices } from '../parts/CopyNotices';
import { Deals } from '../parts/Deals';
import { DeskIcon, type DeskTool } from '../parts/DeskIcon';
import { HomeLinks } from '../parts/HomeLinks';
import { NavIcon } from '../parts/NavIcon';
import { MenuChanges } from '../parts/MenuChanges';
import { News, useNews } from '../parts/News';
import { Screen, Screens } from '../parts/Screens';
import { SettingsBody } from '../parts/SidePanel';
import { SiteStatus } from '../parts/SiteStatus';
import { useDeadlines, useProjects } from '../projects-store';
import { Link } from '../router';
import { MARKET_GROUP, REFERENCE_SECTIONS } from '../sections';
import { ALL_STORES, changeCount, totalChanges } from '../menu-changes';
import { gamesByDate, gameTitle } from '../teams';
import { useTeams } from '../teams-store';
import { useWorkspace } from '../workspace-store';
import { openWorkspaceWindow } from '../workspace-window';

interface TileProps {
  tool?: DeskTool;
  title: string;
  figure: string;
  detail: string;
  late?: boolean;
  line?: boolean;
  onOpen: () => void;
  children?: ComponentChildren;
}

function Tile({ tool, title, figure, detail, late, line, onOpen }: TileProps) {
  return (
    <button class={`today-tile${late ? ' is-late' : ''}${line ? ' is-line' : ''}`} type="button" onClick={onOpen}>
      <span class="today-tile-title">
        {tool === undefined ? <NavIcon id="reference" /> : <DeskIcon tool={tool} />}
        {title}
      </span>
      {figure !== '' && <span class="today-tile-figure">{figure}</span>}
      <span class="today-tile-detail">{detail}</span>
    </button>
  );
}

function Front({ today, open, onLogo }: { today: string; open: (id: string) => void; onLogo: () => void }) {
  const { loaded, calendar } = useWorkspace();
  const projects = useProjects();
  const deadlines = useDeadlines();
  const deals = useDeals();
  const changes = useMenuChanges();
  const { teams } = useTeams();
  const { report } = useNews();

  const ready = loaded && projects !== null && deadlines !== null;
  const alerts = upcomingAlerts(calendar, projects ?? [], today, deadlines ?? []);
  const next = alerts[0];
  const late = alerts.filter((alert) => alert.days < 0).length;
  const items = calendar.filter((item) => item.onDate === today && item.doneAt === null);
  const game = teams === null ? undefined : gamesByDate(teams).get(today)?.[0];
  const promoted = deals === null ? 0 : deals.stores.reduce((sum, store) => sum + store.productsOnPromotion, 0);
  const lead = deals === null ? undefined : leaders(deals)[0];
  const story = report === null ? undefined : [...report.missouri, ...report.national].sort((a, b) => b.publishedAt - a.publishedAt)[0];
  const scheduled = [...items.map((item) => item.title), ...(game === undefined ? [] : [gameTitle(game.team, game.game)])];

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
        <Tile
          tool="alerts"
          title="Due dates"
          figure={ready ? String(alerts.length) : ''}
          detail={!ready ? '' : next === undefined ? 'Nothing in the next 3 months' : late > 0 ? `${late} late. First: ${next.title}` : `${awayText(next.days) || stageLabel(next.stage)}: ${next.title}`}
          late={late > 0}
          onOpen={() => open('due-dates')}
        />
        <Tile
          tool="calendar"
          title="Calendar"
          figure={String(Number(today.slice(8)))}
          detail={scheduled.length === 0 ? `${weekdayName(today)}. Nothing scheduled` : scheduled.length === 1 ? scheduled[0]! : `${scheduled[0]} and ${scheduled.length - 1} more`}
          onOpen={() => open('calendar')}
        />
        <Tile tool="promotions" title="Promotions" figure={deals === null ? '' : count(promoted)} detail={lead === undefined ? '' : `Most: ${lead.store}, ${lead.figure}`} onOpen={() => open('promotions')} />
        <Tile
          title="Menu changes"
          figure={changes === null || changes.stores.every((store) => store.since === null) ? '' : count(totalChanges(changes, false))}
          detail={changes === null ? '' : changes.stores.every((store) => store.since === null) ? 'After the second daily menu' : `${count(changeCount(changes, 'lower', ALL_STORES, false))} lower list prices at competitors`}
          onOpen={() => open('menu-changes')}
        />
        <Tile line title="News" figure="" detail={story === undefined ? '' : story.title} onOpen={() => open('news')} />
      </section>
      <nav class="front-reference" aria-label="Reference">
        {[...MARKET_GROUP.sections, ...REFERENCE_SECTIONS].map((section) => (
          <Link key={section.id} class="front-app" href={section.path}>
            <NavIcon id={section.id} />
            <span>{section.tile ?? section.label}</span>
          </Link>
        ))}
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
        <Screen id="due-dates" title="Due dates">
          <Alerts />
        </Screen>
        <Screen id="calendar" title="Calendar">
          <Calendar key={today} today={today} />
        </Screen>
        <Screen id="promotions" title="Promotions today">
          <Deals />
        </Screen>
        <Screen id="menu-changes" title="What changed on the menus">
          <MenuChanges />
        </Screen>
        <Screen id="news" title="Industry news">
          <News />
        </Screen>
        <Screen id="links" title="Links and site status">
          <HomeLinks />
          <SiteStatus />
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
