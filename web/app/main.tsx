import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { SessionInfo, VersionInfo } from '../../src/shared/api';
import { api } from './api';
import { startHints } from './hints';
import { CrosswordEndlessWall, CrosswordWall } from './pages/CrosswordWall';
import { Home } from './pages/Home';
import { LibraryPage } from './pages/LibraryPage';
import { PlansPage } from './pages/PlansPage';
import { ProjectPage } from './pages/ProjectPage';
import { StartProjectPage } from './pages/StartProjectPage';
import { Crossword } from './parts/Crossword';
import { CultivationStrains } from './parts/CultivationStrains';
import { PhonePage } from './parts/PhonePage';
import { SaveWindow } from './parts/SaveWindow';
import { Wordmark } from './parts/Wordmark';
import { SectionPage } from './pages/SectionPage';
import { DeskPage } from './pages/DeskPage';
import { MapPage } from './pages/MapPage';
import { usePhone } from './phone';
import { Link, startRouter, usePath } from './router';
import { isStoreView, matchRoute, sectionTitle, storeViews } from './sections';
import { useStores } from './stores-store';
import { Shell } from './Shell';
import { startSplash } from './splash';
import { startTaps } from './taps';
import { loadWorkspace } from './workspace-store';
import { MAIN_WINDOW } from './window-names';
import './styles/index.css';

function App() {
  const route = matchRoute(usePath());
  const phone = usePhone();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [version, setVersion] = useState<VersionInfo | null>(null);

  useEffect(() => {
    void api<SessionInfo>('GET', '/api/session').then((result) => setSession(result.data));
    void api<VersionInfo>('GET', '/api/version').then((result) => setVersion(result.data));
    void loadWorkspace();
  }, []);

  useEffect(() => {
    if (route.kind !== 'workspace' && route.kind !== 'project' && route.kind !== 'library' && route.kind !== 'plans' && route.kind !== 'start' && route.kind !== 'board' && route.kind !== 'wall') window.name = MAIN_WINDOW;
    const title =
      route.kind === 'workspace' ? 'Workspace' : route.kind === 'library' ? 'Library' : route.kind === 'plans' ? 'Plans' : route.kind === 'start' ? 'Start a project' : route.kind === 'project' ? 'Project' : route.kind === 'board' ? 'Project desk' : route.kind === 'wall' ? 'Crossword wall' : route.kind === 'section' ? sectionTitle(route.section) : 'Page not found';
    document.title = `${title} | Hi-Pointe Cannabis`;
  }, [route.kind, route.kind === 'section' ? route.section.id : '']);

  const storeView = route.kind === 'section' && isStoreView(route.view) ? route.view : null;
  const storeName = storeViews(useStores(storeView !== null)).find((candidate) => candidate.id === storeView?.id)?.label;

  const name = session?.displayName ?? '';
  if (route.kind === 'workspace') return <DeskPage name={name} />;
  if (route.kind === 'library' || route.kind === 'plans' || route.kind === 'start' || route.kind === 'project') {
    const page = route.kind === 'library' ? <LibraryPage /> : route.kind === 'plans' ? <PlansPage /> : route.kind === 'start' ? <StartProjectPage /> : <ProjectPage key={route.id} id={route.id} />;
    if (!phone) return (
      <>
        {page}
        <SaveWindow />
      </>
    );
    return (
      <PhonePage tab="workspace" title={route.kind === 'library' ? 'Library' : route.kind === 'plans' ? 'Plans' : route.kind === 'start' ? 'Start a project' : 'Project'} root={false} holdsMain>
        {page}
      </PhonePage>
    );
  }
  if (route.kind === 'board') return <DeskPage key={route.id} name={name} projectId={route.id} />;
  if (route.kind === 'section' && route.section.id === 'map') return <MapPage />;
  if (route.kind === 'endless-wall') return <CrosswordEndlessWall />;
  if (route.kind === 'wall') return <CrosswordWall key={route.id} id={route.id} />;

  return (
    <Shell
      current={route.kind === 'section' ? route.section : null}
      view={route.kind === 'section' && route.view !== null && location.pathname !== route.section.path ? (storeName ?? route.view.label) : undefined}
      session={session}
      version={version}
      rail={route.kind === 'section' && route.section.id === 'hi-pointe' ? <CultivationStrains /> : undefined}
      banner={
        route.kind === 'section' && route.section.id === 'hi-pointe' ? (
          <>
            <h1 class="page-wordmark">
              <Wordmark />
            </h1>
            <span class="skyline" aria-hidden="true" />
            <Crossword />
          </>
        ) : undefined
      }
    >
      {route.kind === 'not-found' ? (
        <div class="page not-found">
          <span class="pointer-art" aria-hidden="true" />
          <div>
            <h1>Page not found</h1>
            <p class="empty">
              This address is not part of the site. <Link href="/">Go to Home</Link>
            </p>
          </div>
        </div>
      ) : route.section.id === 'home' ? (
        <Home session={session} version={version} />
      ) : (
        <SectionPage section={route.section} view={route.view} trail={route.trail} />
      )}
    </Shell>
  );
}

startRouter();
startSplash();
startHints();
startTaps();
render(<App />, document.querySelector('#app')!);
