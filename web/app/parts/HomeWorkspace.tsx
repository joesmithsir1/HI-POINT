import { CopyNotices } from './CopyNotices';
import { centralIsoDate } from '../../shared/central-time';
import { longDate } from '../dates';
import { useLists } from '../lists-store';
import { useProjects } from '../projects-store';
import { remindersDue, useWorkspace } from '../workspace-store';
import { openWorkspaceWindow } from '../workspace-window';

const SHOWN = 4;

export function HomeWorkspace({ today }: { today: string }) {
  const { loaded, pins, todos, calendar } = useWorkspace();
  const projects = useProjects();
  const lists = useLists();
  const inUse = (projects ?? []).filter((project) => !project.archived);
  const openTodos = todos.filter((todo) => todo.doneAt === null);
  const due = remindersDue(calendar, today);
  const tally: Array<[string, number | null]> = [
    ['Projects and events in use', projects === null ? null : inUse.length],
    ['To-dos open', loaded ? openTodos.length : null],
    ['Reminders due', loaded ? due.length : null],
    ['Pinned items open', loaded ? pins.filter((pin) => pin.doneAt === null).length : null],
    ['Lists', lists === null ? null : lists.length],
    ['Saved in the library', projects === null ? null : projects.length - inUse.length],
  ];

  return (
    <section class="plate plate-marked home-workspace" aria-labelledby="home-workspace-title">
      <div class="home-workspace-head">
        <h2 id="home-workspace-title">Workspace</h2>
        <button data-hint="Opens your workspace in its own window" class="button button-solid" type="button" onClick={() => openWorkspaceWindow()}>
          Open workspace
        </button>
      </div>
      <CopyNotices onOpen={openWorkspaceWindow} />
      <dl class="tally">
        {tally.map(([label, count]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{count ?? ''}</dd>
          </div>
        ))}
      </dl>
      <div class="home-workspace-lists">
        <div>
          <h3>Projects and events in use</h3>
          {projects !== null && inUse.length === 0 && <p class="empty">None yet. Start one in the workspace.</p>}
          <ul>
            {inUse.slice(0, SHOWN).map((project) => (
              <li key={project.id}>
                <button data-hint="Opens this in the workspace window" class="home-workspace-item" type="button" onClick={() => openWorkspaceWindow(`/workspace/projects/${project.id}`)}>
                  <span>{project.title}</span>
                  <span class="home-workspace-meta">
                    {project.kind === 'event' ? 'Event' : 'Project'}
                    {project.eventDate !== '' && `, ${longDate(project.eventDate)}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {inUse.length > SHOWN && <p class="home-workspace-more">And {inUse.length - SHOWN} more in the workspace.</p>}
        </div>
        <div>
          <h3>To-dos open</h3>
          {loaded && openTodos.length === 0 && <p class="empty">None open.</p>}
          <ul>
            {openTodos.slice(0, SHOWN).map((todo) => (
              <li key={todo.id} class="home-workspace-line">
                {todo.text}
              </li>
            ))}
          </ul>
          {openTodos.length > SHOWN && <p class="home-workspace-more">And {openTodos.length - SHOWN} more in the workspace.</p>}
        </div>
        <div>
          <h3>Reminders due</h3>
          {loaded && due.length === 0 && <p class="empty">None due.</p>}
          <ul>
            {due.slice(0, SHOWN).map((item) => (
              <li key={item.id} class="home-workspace-line">
                {item.title}
                <span class="home-workspace-meta">{item.onDate === centralIsoDate(Math.floor(Date.now() / 1000)) ? 'Today' : longDate(item.onDate)}</span>
              </li>
            ))}
          </ul>
          {due.length > SHOWN && <p class="home-workspace-more">And {due.length - SHOWN} more in the workspace.</p>}
        </div>
      </div>
    </section>
  );
}
