import { useEffect, useRef, useState } from 'preact/hooks';
import type { SessionInfo, VersionInfo } from '../../../src/shared/api';
import logo from '../../shared/hi-pointe-logo.webp';
import { centralIsoDate } from '../../shared/central-time';
import { openPlayer } from '../music/music-store';
import { quickClicks } from '../music/playlist';
import { CopyNotices } from '../parts/CopyNotices';
import { Greeting } from '../parts/Greeting';
import { LeftOff } from '../parts/LeftOff';
import { News, NewsCard } from '../parts/News';
import { TodaysPromotions } from '../parts/TodaysPromotions';
import { WeekAhead } from '../parts/WeekAhead';
import { usePhone } from '../phone';
import { HOME_SCENE } from '../scenes';
import { useNow } from '../use-now';
import { openWorkspaceWindow } from '../workspace-window';
import { PhoneHome } from './PhoneHome';

export function Home({ session, version }: { session: SessionInfo | null; version: VersionInfo | null }) {
  const now = useNow();
  const logoClicks = useRef(quickClicks(5, 2000));
  const today = centralIsoDate(now);
  const phone = usePhone();
  const [reading, setReading] = useState(false);
  const [promos, setPromos] = useState(false);
  const news = useRef<HTMLDivElement>(null);
  const knock = (): void => {
    if (logoClicks.current(Date.now())) openPlayer();
  };

  useEffect(() => {
    if (reading) news.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [reading]);

  if (phone) return <PhoneHome now={now} today={today} session={session} version={version} onLogo={knock} />;

  return (
    <div class="page home">
      <h1 class="visually-hidden">Home</h1>
      <CopyNotices onOpen={openWorkspaceWindow} />
      <div class="home-head">
        <p class="letterhead-creed">
          <span class="letterhead-creed-line">Independent, St. Louis made</span>
          <span class="letterhead-creed-place">Hi-Pointe neighborhood, at the southwest corner of Forest Park</span>
        </p>
        <section class="plate plate-marked letterhead" aria-label="Hi-Pointe Cannabis">
          <span class="ghost letterhead-ghost" data-scene={HOME_SCENE} aria-hidden="true" />
          <span class="arrows-mark letterhead-arrows" aria-hidden="true" />
          <div class="crest letterhead-crest" onClick={knock}>
            <img src={logo} alt="Hi-Pointe Cannabis" width="960" height="484" draggable={false} />
          </div>
          <span class="arrows-mark letterhead-arrows" aria-hidden="true" />
          <Greeting now={now} name={session?.displayName ?? ''} />
          <button class="button letterhead-promos" type="button" aria-expanded={promos} data-hint={promos ? 'Puts the promotions away' : 'Shows every promotion today at Hi-Pointe and each competitor'} onClick={() => setPromos(!promos)}>
            Today’s promotions
          </button>
        </section>
      </div>
      {promos && <TodaysPromotions onClose={() => setPromos(false)} />}
      <WeekAhead today={today} />
      <div class="home-cards">
        <NewsCard today={today} open={reading} onOpen={() => setReading(!reading)} />
        <LeftOff today={today} />
      </div>
      {reading && (
        <div ref={news}>
          <News />
        </div>
      )}
    </div>
  );
}
