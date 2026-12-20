import { useEffect, useRef, useState } from 'preact/hooks';
import logo from '../../shared/hi-pointe-logo.webp';
import { centralDate, centralIsoDate, centralTime, centralWeekday } from '../../shared/central-time';
import { LINK_GROUPS } from '../links';
import { openPlayer } from '../music/music-store';
import { quickClicks } from '../music/playlist';
import { Alerts } from '../parts/Alerts';
import { Calendar } from '../parts/Calendar';
import { Deals } from '../parts/Deals';
import { News } from '../parts/News';
import { SiteStatus } from '../parts/SiteStatus';
import { remindersDue, useWorkspace } from '../workspace-store';
import { openWorkspaceWindow } from '../workspace-window';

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
  const { loaded, pins, todos, calendar } = useWorkspace();
  const tally: Array<[string, number]> = [
    ['Pinned items open', pins.filter((pin) => pin.doneAt === null).length],
    ['To-dos open', todos.filter((todo) => todo.doneAt === null).length],
    ['Reminders due', remindersDue(calendar, today).length],
  ];

  return (
    <div class="page home">
      <h1 class="visually-hidden">Home</h1>
      <div class="home-head">
        <p class="letterhead-creed">
          Independent, St. Louis made
          <span>Hi-Pointe neighborhood, at the southwest corner of Forest Park</span>
        </p>
        <section class="plate plate-marked letterhead" aria-label="Signed-in account, date and time">
          <span class="letterhead-leaves" aria-hidden="true" />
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
      <div class="home-top">
        <section class="plate home-workspace" aria-labelledby="home-workspace-title">
          <h2 id="home-workspace-title">Workspace</h2>
          <dl class="tally">
            {tally.map(([label, count]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{loaded ? count : ''}</dd>
              </div>
            ))}
          </dl>
          <button data-hint="Opens your workspace in its own window" class="button button-solid" type="button" onClick={openWorkspaceWindow}>
            Open workspace
          </button>
        </section>
        <SiteStatus />
        <section class="plate home-links" aria-labelledby="links-title">
          <h2 id="links-title">Links</h2>
          {LINK_GROUPS.map((group) => (
            <div class="link-group" key={group.title}>
              <h3>{group.title}</h3>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <a class="out-link" href={link.href} target="_blank" rel="noopener noreferrer">
                      {link.label}
                      <span class="visually-hidden"> (opens in a new tab)</span>
                      <span class="out-mark" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </div>
      <Calendar key={today} today={today} />
      <News />
      <Deals />
    </div>
  );
}
