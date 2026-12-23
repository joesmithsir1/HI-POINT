import { useRef } from 'preact/hooks';
import type { SessionInfo, VersionInfo } from '../../../src/shared/api';
import logo from '../../shared/hi-pointe-logo.webp';
import { centralIsoDate } from '../../shared/central-time';
import { openPlayer } from '../music/music-store';
import { quickClicks } from '../music/playlist';
import { Alerts } from '../parts/Alerts';
import { Calendar } from '../parts/Calendar';
import { Deals } from '../parts/Deals';
import { HomeWorkspace } from '../parts/HomeWorkspace';
import { MenuChanges } from '../parts/MenuChanges';
import { News } from '../parts/News';
import { usePhone } from '../phone';
import { useNow } from '../use-now';
import { PhoneHome } from './PhoneHome';

export function Home({ session, version }: { session: SessionInfo | null; version: VersionInfo | null }) {
  const now = useNow();
  const logoClicks = useRef(quickClicks(5, 2000));
  const today = centralIsoDate(now);
  const phone = usePhone();
  const knock = (): void => {
    if (logoClicks.current(Date.now())) openPlayer();
  };

  if (phone) return <PhoneHome today={today} session={session} version={version} onLogo={knock} />;

  return (
    <div class="page home">
      <h1 class="visually-hidden">Home</h1>
      <div class="home-head">
        <p class="letterhead-creed">
          <span class="letterhead-creed-line">Independent, St. Louis made</span>
          <span class="letterhead-creed-place">Hi-Pointe neighborhood, at the southwest corner of Forest Park</span>
        </p>
        <section class="plate plate-marked letterhead" aria-label="Hi-Pointe Cannabis">
          <span class="arrows-mark letterhead-arrows" aria-hidden="true" />
          <div class="crest letterhead-crest" onClick={knock}>
            <img src={logo} alt="Hi-Pointe Cannabis" width="960" height="484" draggable={false} />
          </div>
          <span class="arrows-mark letterhead-arrows" aria-hidden="true" />
        </section>
      </div>
      <Alerts />
      <HomeWorkspace today={today} />
      <MenuChanges />
      <Calendar key={today} today={today} />
      <News />
      <Deals />
    </div>
  );
}
