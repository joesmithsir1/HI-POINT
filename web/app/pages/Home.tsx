import { useEffect, useRef, useState } from 'preact/hooks';
import logo from '../../shared/hi-pointe-logo.webp';
import { centralDate, centralIsoDate, centralTime, centralWeekday } from '../../shared/central-time';
import { openPlayer } from '../music/music-store';
import { quickClicks } from '../music/playlist';
import { Alerts } from '../parts/Alerts';
import { Calendar } from '../parts/Calendar';
import { Deals } from '../parts/Deals';
import { HomeWorkspace } from '../parts/HomeWorkspace';
import { News } from '../parts/News';

function useNow(): number {
  const [now, setNow] = useState(Math.floor(Date.now() / 1000));
  useEffect(() => {
    const timer = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function Home({ name }: { name: string }) {
  const now = useNow();
  const logoClicks = useRef(quickClicks(5, 2000));
  const today = centralIsoDate(now);

  return (
    <div class="page home">
      <h1 class="visually-hidden">Home</h1>
      <div class="home-head">
        <p class="letterhead-creed">
          Independent, St. Louis made
          <span>Hi-Pointe neighborhood, at the southwest corner of Forest Park</span>
        </p>
        <section class="plate plate-marked letterhead" aria-label="Signed-in account, date and time">
          <p class="name-frame">
            <span class="name-frame-art" aria-hidden="true" />
            <span class="name-frame-name">{name}</span>
          </p>
          <div
            class="crest letterhead-crest"
            onClick={() => {
              if (logoClicks.current(Date.now())) openPlayer();
            }}
          >
            <img src={logo} alt="Hi-Pointe Cannabis" width="960" height="484" draggable={false} />
          </div>
          <div class="letterhead-clock">
            <p class="letterhead-date">
              {centralWeekday(now)}, {centralDate(now)}
            </p>
            <p class="letterhead-time">{centralTime(now)}</p>
            <p class="letterhead-zone">Central time</p>
          </div>
        </section>
      </div>
      <Alerts />
      <HomeWorkspace today={today} />
      <Calendar key={today} today={today} />
      <News />
      <Deals />
    </div>
  );
}
