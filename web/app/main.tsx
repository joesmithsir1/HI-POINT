import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { SessionInfo, VersionInfo } from '../../src/shared/api';
import { api } from './api';
import { startHints } from './hints';
import { CrosswordEndlessWall, CrosswordWall } from './pages/CrosswordWall';
import { Home } from './pages/Home';
import { LibraryPage } from './pages/LibraryPage';
import { ProjectPage } from './pages/ProjectPage';
import { Crossword } from './parts/Crossword';
import { CultivationStrains } from './parts/CultivationStrains';
import { HomeLinks } from './parts/HomeLinks';
import { PromoSlides } from './parts/PromoSlides';
import { SiteStatus } from './parts/SiteStatus';
import { Wordmark } from './parts/Wordmark';
import { SectionPage } from './pages/SectionPage';
import { DeskPage } from './pages/DeskPage';
import { Link, usePath } from './router';
import { matchRoute, sectionTitle } from './sections';
import { Shell } from './Shell';
import { startSplash } from './splash';
import { loadWorkspace } from './workspace-store';
import { MAIN_WINDOW } from './workspace-window';
import './styles/index.css';

function App() {
  const route = matchRoute(usePath());
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [version, setVersion] = useState<VersionInfo | null>(null);

  useEffect(() => {
    void api<SessionInfo>('GET', '/api/session').then((result) => setSession(result.data));
    void api<VersionInfo>('GET', '/api/version').then((result) => setVersion(result.data));
    void loadWorkspace();
  }, []);

  useEffect(() => {
    if (route.kind !== 'workspace' && route.kind !== 'project' && route.kind !== 'library' && route.kind !== 'board' && route.kind !== 'wall') window.name = MAIN_WINDOW;
    const title =
      route.kind === 'workspace' ? 'Workspace' : route.kind === 'library' ? 'Library' : route.kind === 'project' ? 'Project' : route.kind === 'board' ? 'Project desk' : route.kind === 'wall' ? 'Crossword wall' : route.kind === 'section' ? sectionTitle(route.section) : 'Page not found';
    document.title = `${title} | Hi-Pointe Cannabis`;
  }, [route.kind, route.kind === 'section' ? route.section.id : '']);

  const name = session?.displayName ?? '';
  if (route.kind === 'workspace') return <DeskPage name={name} />;
  if (route.kind === 'library') return <LibraryPage />;
  if (route.kind === 'project') return <ProjectPage key={route.id} id={route.id} />;
  if (route.kind === 'board') return <DeskPage key={route.id} name={name} projectId={route.id} />;
  if (route.kind === 'endless-wall') return <CrosswordEndlessWall />;
  if (route.kind === 'wall') return <CrosswordWall key={route.id} id={route.id} />;

  return (
    <Shell
      current={route.kind === 'section' ? route.section : null}
      session={session}
      version={version}
      rail={
        route.kind !== 'section' ? undefined : route.section.id === 'hi-pointe' ? (
          <CultivationStrains />
        ) : route.section.id === 'home' ? (
          <>
            <PromoSlides />
            <SiteStatus />
            <HomeLinks />
          </>
        ) : undefined
      }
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
        <Home />
      ) : (
        <SectionPage section={route.section} view={route.view} trail={route.trail} />
      )}
    </Shell>
  );
}

startSplash();
startHints();
render(<App />, document.querySelector('#app')!);
