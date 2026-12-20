import { useEffect, useState } from 'preact/hooks';
import { centralDate, centralTime, centralWeekday } from '../../shared/central-time';
import { useWorkspace } from '../workspace-store';
import { openWorkspaceWindow } from '../workspace-window';

function useNow(): number {
  const [now, setNow] = useState(Math.floor(Date.now() / 1000));
  useEffect(() => {
    const timer = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function Home() {
  const now = useNow();
  const { loaded, pins, todos } = useWorkspace();
  const openPins = pins.filter((pin) => pin.doneAt === null).length;
  const openTodos = todos.filter((todo) => todo.doneAt === null).length;

  return (
    <div class="page">
      <h1 class="visually-hidden">Home</h1>
      <div class="home-grid">
        <section class="plate home-clock" aria-label="Date and time">
          <p class="home-time">{centralTime(now)}</p>
          <p class="home-date">
            {centralWeekday(now)}, {centralDate(now)}
          </p>
          <p class="home-zone">Central time</p>
        </section>
        <section class="plate home-workspace">
          <h2>Workspace</h2>
          <dl class="tally">
            <div>
              <dt>Pinned items open</dt>
              <dd>{loaded ? openPins : ''}</dd>
            </div>
            <div>
              <dt>To-dos open</dt>
              <dd>{loaded ? openTodos : ''}</dd>
            </div>
          </dl>
          <button class="button button-solid" type="button" onClick={openWorkspaceWindow}>
            Open workspace
          </button>
        </section>
      </div>
    </div>
  );
}
